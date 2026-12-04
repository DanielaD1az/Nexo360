const zlib = require('zlib');
const mongoose = require('mongoose');
const AcademicCalendar = require('../models/AcademicCalendar');
const seedCalendars = require('../data/academicCalendarsSeed.json');

const CHILE_TIMEZONE = 'America/Santiago';

// Respaldo en memoria inicializado con los calendarios oficiales 2026-2027
const inMemoryCalendars = new Map(
  seedCalendars.map((cal) => [Number(cal.year), structuredClone(cal)])
);

function getChileDateString(date = new Date()) {
  if (typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date.trim())) {
    return date.trim();
  }
  const d = date instanceof Date ? date : new Date(date);
  if (Number.isNaN(d.getTime())) {
    return getChileDateString(new Date());
  }
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: CHILE_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(d);
}

function diffDaysUtc(startYmd, endYmd) {
  const [sy, sm, sd] = String(startYmd).split('-').map(Number);
  const [ey, em, ed] = String(endYmd).split('-').map(Number);
  const sMs = Date.UTC(sy, sm - 1, sd);
  const eMs = Date.UTC(ey, em - 1, ed);
  return Math.floor((eMs - sMs) / 86400000);
}

function addDaysYmd(ymd, deltaDays) {
  const [y, m, d] = String(ymd).split('-').map(Number);
  const next = new Date(Date.UTC(y, m - 1, d + deltaDays));
  const ny = next.getUTCFullYear();
  const nm = String(next.getUTCMonth() + 1).padStart(2, '0');
  const nd = String(next.getUTCDate()).padStart(2, '0');
  return `${ny}-${nm}-${nd}`;
}

const SPANISH_WEEKDAYS_SHORT = Object.freeze(['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb']);

const CANONICAL_CALENDAR_SECTIONS = Object.freeze([
  {
    id: 'matriculas',
    title: 'Matrículas',
    patterns: [/^matriculas?\b/],
  },
  {
    id: 'periodo-academico',
    title: 'Período Académico',
    patterns: [/^periodos?\s+academicos?\b/],
  },
  {
    id: 'inscripcion-asignaturas',
    title: 'Inscripción de Asignaturas',
    patterns: [/^inscripcion\s+de\s+asignaturas?\b/],
  },
  {
    id: 'examinaciones',
    title: 'Examinaciones',
    patterns: [/^examinaciones\b/],
  },
  {
    id: 'reglamentarios',
    title: 'Reglamentarios',
    patterns: [/^reglamentarios\b/],
  },
  {
    id: 'pastoral',
    title: 'Pastoral',
    patterns: [/^pastoral\b/],
  },
  {
    id: 'asuntos-estudiantiles',
    title: 'Asuntos Estudiantiles',
    patterns: [/^asuntos\s+estudiantiles\b/],
  },
  {
    id: 'feriados',
    title: 'Feriados, Vísperas de Feriados e Interferiados',
    patterns: [/^feriados(?:[\s,]+visperas|\s+e\s+interferiados|\b)/],
  },
]);

function formatSpanishShortDate(isoYmd) {
  const m = String(isoYmd || '').trim().match(/^(20\d{2})-(\d{2})-(\d{2})$/);
  if (!m) return null;
  const [, yyyy, mm, dd] = m;
  const dt = new Date(Date.UTC(Number(yyyy), Number(mm) - 1, Number(dd)));
  if (Number.isNaN(dt.getTime())) return null;
  const weekday = SPANISH_WEEKDAYS_SHORT[dt.getUTCDay()] || '';
  return `${weekday} ${dd}-${mm}-${yyyy}`.trim();
}

function emptyPeriodCell() {
  return {
    start: null,
    end: null,
    displayStart: null,
    displayEnd: null,
    singleDate: false,
  };
}

function buildPeriodCell(startIso, endIso = null, singleDate = false) {
  const cleanStart = normalizeIsoDate(startIso);
  if (!cleanStart) return emptyPeriodCell();
  const isSingle = Boolean(singleDate || !endIso || normalizeIsoDate(endIso) === cleanStart);
  const cleanEnd = isSingle ? null : normalizeIsoDate(endIso);
  return {
    start: cleanStart,
    end: cleanEnd,
    displayStart: formatSpanishShortDate(cleanStart),
    displayEnd: cleanEnd ? formatSpanishShortDate(cleanEnd) : null,
    singleDate: isSingle,
  };
}

function computeTotalWeeks(startYmd, endYmd) {
  if (!startYmd || !endYmd) return 18;
  const days = diffDaysUtc(startYmd, endYmd);
  return Math.max(1, Math.floor(Math.max(0, days) / 7) + 1);
}

async function ensureSeedCalendars() {
  for (const cal of seedCalendars) {
    if (!inMemoryCalendars.has(cal.year)) {
      inMemoryCalendars.set(cal.year, structuredClone(cal));
    }
    if (mongoose.connection.readyState === 1) {
      try {
        const existing = await AcademicCalendar.findOne({ year: cal.year });
        if (!existing) {
          await AcademicCalendar.create(cal);
        } else if (existing.updatedBy === 'system' && Array.isArray(existing.semesters)) {
          // Sincronizar duración oficial (18 semanas) y secciones estructuradas en calendarios sembrados automáticamente
          let changed = false;
          for (const seedSem of cal.semesters || []) {
            const match = existing.semesters.find((s) => s.semester === seedSem.semester);
            if (match && match.totalWeeks !== seedSem.totalWeeks) {
              match.totalWeeks = seedSem.totalWeeks;
              changed = true;
            }
          }
          if ((!Array.isArray(existing.sections) || existing.sections.length === 0) && Array.isArray(cal.sections) && cal.sections.length > 0) {
            existing.sections = cal.sections;
            changed = true;
          }
          if (changed) {
            await existing.save();
          }
        }
      } catch (err) {
        console.warn('[AcademicCalendar] Error sembrando año', cal.year, err.message);
      }
    }
  }
}

function enrichSeedSectionsIfEmpty(doc) {
  if (!doc) return doc;
  if (Array.isArray(doc.sections) && doc.sections.length > 0) return doc;
  const seedMatch = inMemoryCalendars.get(Number(doc.year));
  if (seedMatch && Array.isArray(seedMatch.sections) && seedMatch.sections.length > 0) {
    return { ...doc, sections: structuredClone(seedMatch.sections) };
  }
  return doc;
}

async function getAllCalendars() {
  if (mongoose.connection.readyState === 1) {
    try {
      const docs = await AcademicCalendar.find({}).sort({ year: 1 }).lean();
      if (docs.length > 0) return docs.map(enrichSeedSectionsIfEmpty);
      await ensureSeedCalendars();
      const seeded = await AcademicCalendar.find({}).sort({ year: 1 }).lean();
      if (seeded.length > 0) return seeded.map(enrichSeedSectionsIfEmpty);
    } catch (err) {
      console.warn('[AcademicCalendar] Fallback a calendario en memoria:', err.message);
    }
  }
  return Array.from(inMemoryCalendars.values()).sort((a, b) => a.year - b.year);
}

async function getCalendarByYear(year) {
  const numericYear = Number(year);
  if (!Number.isInteger(numericYear)) return null;
  const all = await getAllCalendars();
  return all.find((c) => Number(c.year) === numericYear) || null;
}

function resolveAcademicWeekStatus(referenceDate = new Date(), calendarsList = null) {
  const calendars = Array.isArray(calendarsList) && calendarsList.length > 0
    ? [...calendarsList].sort((a, b) => a.year - b.year)
    : Array.from(inMemoryCalendars.values()).sort((a, b) => a.year - b.year);

  const dateStr = getChileDateString(referenceDate);
  const numericYear = Number.parseInt(dateStr.slice(0, 4), 10);
  const calendar = calendars.find((c) => Number(c.year) === numericYear) || null;

  if (!calendar) {
    return {
      date: dateStr,
      year: numericYear,
      semester: null,
      semesterCode: '',
      weekNumber: null,
      totalWeeks: null,
      phase: 'UNAVAILABLE',
      isWeekZero: false,
      firstYearOnly: false,
      label: 'Calendario Académico no disponible',
      detail: '',
      upperYearNote: '',
    };
  }

  const sem1 = (calendar.semesters || []).find((s) => s.semester === 1);
  const sem2 = (calendar.semesters || []).find((s) => s.semester === 2);

  // 1. Temporada Académica Extraordinaria de Verano (TAV)
  if (calendar.tav?.start && calendar.tav?.end && dateStr >= calendar.tav.start && dateStr <= calendar.tav.end) {
    const weekNumber = Math.floor(diffDaysUtc(calendar.tav.start, dateStr) / 7) + 1;
    const totalWeeks = computeTotalWeeks(calendar.tav.start, calendar.tav.end);
    return {
      date: dateStr,
      year: calendar.year,
      semester: 0,
      semesterCode: `${calendar.year}-TAV`,
      weekNumber,
      totalWeeks,
      phase: 'TAV',
      isWeekZero: false,
      firstYearOnly: false,
      label: `Verano (TAV) • Semana ${weekNumber}`,
      detail: `Temporada Académica de Verano (${calendar.tav.start} al ${calendar.tav.end})`,
      upperYearNote: '',
      calendarResolution: calendar.resolution,
    };
  }

  // 2. Semana 0 — exclusiva de 1° año en 1° Semestre
  if (sem1?.weekZeroStart && sem1?.weekZeroEnd && dateStr >= sem1.weekZeroStart && dateStr <= sem1.weekZeroEnd) {
    return {
      date: dateStr,
      year: calendar.year,
      semester: 1,
      semesterCode: sem1.code || `${calendar.year}-1`,
      weekNumber: 0,
      totalWeeks: sem1.totalWeeks || computeTotalWeeks(sem1.classesStart, sem1.classesEnd),
      phase: 'WEEK_ZERO',
      isWeekZero: true,
      firstYearOnly: true,
      label: 'Semana 0 (1° Año) • 1° Semestre',
      detail: `Inducción exclusiva estudiantes de 1° año (${sem1.weekZeroStart} al ${sem1.weekZeroEnd})`,
      upperYearNote: `Cursos superiores inician clases en Semana 1 (${sem1.classesStart})`,
      milestones: sem1,
      calendarResolution: calendar.resolution,
    };
  }

  // 3. Clases o Exámenes de 1° o 2° Semestre (conteo reinicia en Semana 1 al empezar el 2° Semestre)
  for (const sem of [sem1, sem2].filter(Boolean)) {
    const activeEnd =
      sem.examsEnd && (!sem.classesEnd || sem.examsEnd > sem.classesEnd)
        ? sem.examsEnd
        : sem.classesEnd;
    if (sem.classesStart && activeEnd && dateStr >= sem.classesStart && dateStr <= activeEnd) {
      const totalWeeks = sem.totalWeeks || computeTotalWeeks(sem.classesStart, sem.classesEnd);
      const rawWeek = Math.floor(diffDaysUtc(sem.classesStart, dateStr) / 7) + 1;
      const weekNumber = Math.min(rawWeek, totalWeeks);
      const inExams = Boolean(sem.examsStart && sem.examsEnd && dateStr >= sem.examsStart && dateStr <= sem.examsEnd);
      const inSurvey = Boolean(sem.surveyStart && sem.surveyEnd && dateStr >= sem.surveyStart && dateStr <= sem.surveyEnd);

      return {
        date: dateStr,
        year: calendar.year,
        semester: sem.semester,
        semesterCode: sem.code || `${calendar.year}-${sem.semester}`,
        weekNumber,
        totalWeeks,
        phase: inExams ? 'EXAMS' : 'CLASSES',
        isWeekZero: false,
        firstYearOnly: false,
        inSurvey,
        label: inExams
          ? `Semana ${weekNumber}/${totalWeeks} (Exámenes) • ${sem.semester}° Semestre`
          : `Semana ${weekNumber}/${totalWeeks} • ${sem.semester}° Semestre`,
        detail: inExams
          ? `Período de Exámenes ${sem.code} (${sem.examsStart} al ${sem.examsEnd})`
          : `Semana ${weekNumber} de ${totalWeeks} • Cierre ${sem.closeDate || sem.classesEnd}`,
        upperYearNote: '',
        milestones: sem,
        calendarResolution: calendar.resolution,
      };
    }

    if (sem.closeDate && dateStr === sem.closeDate) {
      return {
        date: dateStr,
        year: calendar.year,
        semester: sem.semester,
        semesterCode: sem.code || `${calendar.year}-${sem.semester}`,
        weekNumber: sem.totalWeeks || 18,
        totalWeeks: sem.totalWeeks || 18,
        phase: 'SEMESTER_CLOSE',
        isWeekZero: false,
        firstYearOnly: false,
        label: `Semestre ${sem.semester} • Cierre Académico`,
        detail: `Cierre académico oficial del semestre ${sem.code} (${sem.closeDate})`,
        upperYearNote: '',
        milestones: sem,
        calendarResolution: calendar.resolution,
      };
    }
  }

  // 4. Receso de Invierno entre 1° y 2° Semestre
  if (
    calendar.winterRecess?.start &&
    calendar.winterRecess?.end &&
    dateStr >= calendar.winterRecess.start &&
    dateStr <= calendar.winterRecess.end
  ) {
    return {
      date: dateStr,
      year: calendar.year,
      semester: 2,
      semesterCode: `${calendar.year}-2`,
      weekNumber: null,
      totalWeeks: sem2?.totalWeeks || 18,
      phase: 'RECESS',
      isWeekZero: false,
      firstYearOnly: false,
      label: 'Receso de Invierno • Pausa Intersemestral',
      detail: `Inicio de clases 2° Semestre: ${sem2?.classesStart || 'por confirmar'}`,
      upperYearNote: '',
      milestones: sem2 || sem1,
      calendarResolution: calendar.resolution,
    };
  }

  // 5. Fuera de ventana lectiva (ej. post-cierre diciembre o pre-Semana 0 febrero)
  return {
    date: dateStr,
    year: calendar.year,
    semester: sem1 && dateStr < sem1.classesStart ? 1 : 2,
    semesterCode: sem1 && dateStr < sem1.classesStart ? `${calendar.year}-1` : `${calendar.year}-2`,
    weekNumber: null,
    totalWeeks: null,
    phase: 'INTERSEMESTER',
    isWeekZero: false,
    firstYearOnly: false,
    label: `Calendario Duoc UC ${calendar.year} • Receso / Matrícula`,
    detail: sem1 && dateStr < sem1.classesStart
      ? `Semana 0 (1° año): ${sem1.weekZeroStart} • Inicio Semestre 1: ${sem1.classesStart}`
      : 'Período sin clases lectivas ordinarias',
    upperYearNote: '',
    milestones: sem1 || sem2,
    calendarResolution: calendar.resolution,
  };
}

function decodePdfLiteralString(raw) {
  return String(raw || '')
    .replace(/\\([nrtbf()\\])/g, (_, ch) => {
      const map = { n: '\n', r: '\r', t: '\t', b: '\b', f: '\f', '(': '(', ')': ')', '\\': '\\' };
      return map[ch] || ch;
    })
    .replace(/\\([0-7]{1,3})/g, (_, oct) => String.fromCharCode(Number.parseInt(oct, 8)));
}

function readPdfLiteralString(content, startIdx) {
  let i = startIdx + 1;
  let depth = 1;
  let raw = '';
  const len = content.length;
  while (i < len && depth > 0) {
    const ch = content[i];
    if (ch === '\\') {
      if (i + 1 < len) {
        raw += ch + content[i + 1];
        i += 2;
        continue;
      }
      break;
    }
    if (ch === '(') {
      depth += 1;
    } else if (ch === ')') {
      depth -= 1;
      if (depth === 0) break;
    }
    raw += ch;
    i += 1;
  }
  return { raw, endIdx: i };
}

function decodePdfHexString(hexRaw) {
  const cleanHex = String(hexRaw || '').replace(/[^0-9a-fA-F]/g, '');
  if (!cleanHex) return '';
  const padded = cleanHex.length % 2 === 1 ? `${cleanHex}0` : cleanHex;
  const buf = Buffer.from(padded, 'hex');
  // Detectar UTF-16BE con BOM (FE FF) o bytes nulos intercalados
  if ((buf.length >= 2 && buf[0] === 0xfe && buf[1] === 0xff) || (buf.length >= 4 && buf[0] === 0x00 && buf[2] === 0x00)) {
    const start = buf[0] === 0xfe && buf[1] === 0xff ? 2 : 0;
    let out = '';
    for (let k = start; k + 1 < buf.length; k += 2) {
      const code = (buf[k] << 8) | buf[k + 1];
      if (code >= 0x20 || code === 0x09 || code === 0x0a) {
        out += String.fromCharCode(code);
      }
    }
    return out;
  }
  return buf.toString('latin1');
}

function readPdfHexString(content, startIdx) {
  const closeIdx = content.indexOf('>', startIdx + 1);
  if (closeIdx === -1) return { raw: '', endIdx: startIdx };
  return { raw: content.slice(startIdx + 1, closeIdx), endIdx: closeIdx };
}

function extractTextTokensFromStreamContent(content) {
  if (!content || (!content.includes('Tj') && !content.includes('TJ'))) return '';
  const lines = [];
  let currentLine = [];
  let lastY = null;
  const len = content.length;
  let i = 0;

  const flushLine = () => {
    if (currentLine.length > 0) {
      const joined = currentLine.join('').replace(/\s+/g, ' ').trim();
      if (joined) lines.push(joined);
      currentLine = [];
    }
  };

  while (i < len) {
    const ch = content[i];
    if (ch === '(') {
      const { raw, endIdx } = readPdfLiteralString(content, i);
      const after = content.slice(endIdx + 1, endIdx + 10);
      if (/^\s*Tj\b/.test(after)) {
        currentLine.push(decodePdfLiteralString(raw));
      }
      i = endIdx + 1;
      continue;
    }
    if (ch === '<' && content[i + 1] !== '<') {
      const { raw, endIdx } = readPdfHexString(content, i);
      const after = content.slice(endIdx + 1, endIdx + 10);
      if (/^\s*Tj\b/.test(after)) {
        currentLine.push(decodePdfHexString(raw));
      }
      i = Math.max(endIdx + 1, i + 1);
      continue;
    }
    if (ch === '[') {
      const closeBracket = content.indexOf(']', i + 1);
      if (closeBracket !== -1 && closeBracket - i < 8192) {
        const after = content.slice(closeBracket + 1, closeBracket + 10);
        if (/^\s*TJ\b/.test(after)) {
          let j = i + 1;
          let arrayText = '';
          while (j < closeBracket) {
            if (content[j] === '(') {
              const { raw, endIdx } = readPdfLiteralString(content, j);
              arrayText += decodePdfLiteralString(raw);
              j = endIdx + 1;
            } else if (content[j] === '<' && content[j + 1] !== '<') {
              const { raw, endIdx } = readPdfHexString(content, j);
              arrayText += decodePdfHexString(raw);
              j = Math.max(endIdx + 1, j + 1);
            } else {
              j += 1;
            }
          }
          if (arrayText) currentLine.push(arrayText);
          i = closeBracket + 1;
          continue;
        }
      }
    }
    // Operadores de nueva línea/bloque en stream PDF (ET, T*, BT)
    if ((ch === 'T' && content[i + 1] === '*') || (ch === 'E' && content[i + 1] === 'T')) {
      const prev = i > 0 ? content[i - 1] : ' ';
      const next = content[i + 2] || ' ';
      if (/\s/.test(prev) && /\s/.test(next)) {
        flushLine();
        i += 2;
        continue;
      }
    }
    // Operadores de posicionamiento (Td, TD, Tm): detectan salto vertical vs movimiento horizontal
    if (ch === 'T' && (content[i + 1] === 'd' || content[i + 1] === 'D' || content[i + 1] === 'm')) {
      const prev = i > 0 ? content[i - 1] : ' ';
      const next = content[i + 2] || ' ';
      if (/\s/.test(prev) && /\s/.test(next)) {
        const lookback = content.slice(Math.max(0, i - 64), i).trim();
        const nums = lookback.match(/-?\d+(?:\.\d+)?/g);
        let shouldBreakLine = content[i + 1] === 'D';
        if (nums && nums.length >= 2) {
          const yCoord = Number.parseFloat(nums[nums.length - 1]);
          if (content[i + 1] === 'm') {
            if (lastY !== null && Math.abs(yCoord - lastY) > 2) {
              shouldBreakLine = true;
            }
            lastY = yCoord;
          } else {
            if (Math.abs(yCoord) > 2) {
              shouldBreakLine = true;
            }
            if (lastY !== null) lastY += yCoord;
          }
        }
        if (shouldBreakLine) {
          flushLine();
        } else if (currentLine.length > 0 && currentLine[currentLine.length - 1] !== ' ') {
          currentLine.push(' ');
        }
        i += 2;
        continue;
      }
    }
    i += 1;
  }

  flushLine();
  return lines.join('\n');
}

function extractTextFromPdfBuffer(buffer) {
  if (!buffer) return '';
  const rawLatin = Buffer.isBuffer(buffer) ? buffer.toString('latin1') : String(buffer);
  const extractedParts = [];
  const maxInflateBytes = 2 * 1024 * 1024;

  const streamRegex = /stream(?:\r\n|\r|\n)([\s\S]*?)endstream/g;
  let sm;
  while ((sm = streamRegex.exec(rawLatin)) !== null) {
    const streamSlice = Buffer.from(sm[1], 'latin1');
    let inflated = null;
    try {
      inflated = zlib.inflateSync(streamSlice, { maxOutputLength: maxInflateBytes });
    } catch {
      try {
        inflated = zlib.inflateRawSync(streamSlice, { maxOutputLength: maxInflateBytes });
      } catch {
        inflated = streamSlice;
      }
    }
    const text = inflated.toString('latin1');
    const tokens = extractTextTokensFromStreamContent(text);
    if (tokens.trim()) extractedParts.push(tokens);
    if (/\d{2}-\d{2}-20\d{2}/.test(text)) extractedParts.push(text);
  }

  // Fallback para PDFs sin compresión o texto plano copiado
  if (extractedParts.length === 0) {
    const directTokens = extractTextTokensFromStreamContent(rawLatin);
    extractedParts.push(directTokens || rawLatin);
  }

  return extractedParts.join('\n');
}

function normalizeIsoDate(rawDateStr) {
  const dmy = String(rawDateStr || '').match(/^(\d{2})[-/](\d{2})[-/](20\d{2})$/);
  if (dmy) return `${dmy[3]}-${dmy[2]}-${dmy[1]}`;
  const ymd = String(rawDateStr || '').match(/^(20\d{2})[-/](\d{2})[-/](\d{2})$/);
  if (ymd) return `${ymd[1]}-${ymd[2]}-${ymd[3]}`;
  return null;
}

function normalizeForMatch(text) {
  return String(text || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

function extractDatePairsFromLine(line) {
  const matches = [...String(line || '').matchAll(/(\d{2}[-/]\d{2}[-/]20\d{2}|20\d{2}[-/]\d{2}[-/]\d{2})/g)];
  return matches.map((m) => normalizeIsoDate(m[1])).filter(Boolean);
}

const MONTH_NAMES_RX =
  /\b(enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|setiembre|octubre|noviembre|diciembre)\b/g;

const RESOLUTION_NOISE_RX =
  /^(?:vistos|considerando|resuelvo|comuniquese|registrese|anotese|archivese|por orden|rector\b|vicerrector|secretario general|firmado electronicamente|distribucion\s*:|pagina\s+\d+\s+de\s+\d+|en uso de las facultades|apruebase el calendario|resolucion\s*(?:exenta\s*)?n[°º]?\s*[\d/]+(?:\s+fija)?|duoc\s*uc\s*-\s*direccion|santiago,\s*\d)/;

const TABLE_HEADER_NOISE_RX =
  /^(?:descripcion|tav|1[°ºo]?\s*semestre|primer\s*semestre|2[°ºo]?\s*semestre|segundo\s*semestre|inicio|termino|inicio\s+termino|tav\s+(?:1[°ºo]?|primer)\s+semestre\s+(?:segundo|2[°ºo]?)\s+semestre)$/;

function trimTrailingPunctuation(value) {
  let out = String(value || '');
  while (
    out.endsWith(':') ||
    out.endsWith('-') ||
    out.endsWith('–') ||
    out.endsWith('—')
  ) {
    out = out.slice(0, -1);
  }
  return out;
}

function stripHtmlTagsLinear(value) {
  const src = String(value || '');
  let result = '';
  let insideTag = false;
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (ch === '<') {
      insideTag = true;
      continue;
    }
    if (ch === '>') {
      if (insideTag) {
        insideTag = false;
        result += ' ';
      } else {
        result += ch;
      }
      continue;
    }
    if (!insideTag) result += ch;
  }
  return result;
}

function detectCanonicalSection(line) {
  const normalized = normalizeForMatch(line)
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\uFE0F]/gu, '');
  const clean = trimTrailingPunctuation(normalized)
    .replace(/\s+/g, ' ')
    .trim();
  if (!clean || extractDatePairsFromLine(clean).length > 0) return null;
  for (const sec of CANONICAL_CALENDAR_SECTIONS) {
    if (sec.patterns.some((rx) => rx.test(clean))) {
      return sec;
    }
  }
  return null;
}

function isMonthlyGridNoiseLine(lowLine) {
  if (/^(?:l\s+m\s+m\s+j\s+v\s+s\s+d|lu\s+ma\s+mi\s+ju\s+vi\s+sa\s+do|lun\s+mar\s+mie\s+jue\s+vie\s+sab\s+dom)(?:\s+(?:l\s+m\s+m\s+j\s+v\s+s\s+d|lu\s+ma\s+mi\s+ju\s+vi\s+sa\s+do|lun\s+mar\s+mie\s+jue\s+vie\s+sab\s+dom))*$/i.test(lowLine)) {
    return true;
  }
  const monthHits = [...lowLine.matchAll(MONTH_NAMES_RX)].length;
  if (monthHits >= 2 && extractDatePairsFromLine(lowLine).length === 0) {
    return true;
  }
  // Filas de números de cuadrícula mensual (ej. "1 2 3 4 5 6 7 8 9 10") sin texto descriptivo real
  const withoutStandaloneNums = lowLine.replace(/\b(?:[1-9]|[12]\d|3[01])\b/g, '').replace(/[^\p{L}]/gu, '');
  const standaloneNums = lowLine.match(/\b(?:[1-9]|[12]\d|3[01])\b/g) || [];
  if (standaloneNums.length >= 5 && withoutStandaloneNums.length === 0) {
    return true;
  }
  return false;
}

function htmlTablesToLines(rawText) {
  const src = String(rawText || '');
  if (!/<tr\b/i.test(src)) return src;
  const withStructure = src
    .replace(/<\/tr>/gi, '\n')
    .replace(/<\/t[dh]>/gi, ' | ')
    .replace(/<br\s*\/?>/gi, ' ');
  return stripHtmlTagsLinear(withStructure);
}

function collapsePipeSpacing(line) {
  return String(line || '')
    .split('|')
    .map((part) => part.replace(/[ \t]+/g, ' ').trim())
    .join(' | ')
    .replace(/^\s*\|\s*$/, '')
    .trim();
}

function cleanAndFilterCalendarText(combinedText) {
  let preCleaned = htmlTablesToLines(combinedText)
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\uFE0F]/gu, ' ')
    .replace(/\u00a0/g, ' ');

  // Reunir fechas partidas en varias líneas o con espacios alrededor de guiones
  preCleaned = preCleaned
    .replace(/\b(dom|lun|mar|mi[eé]|jue|vie|s[aá]b)\.?\s{0,4}\r?\n+\s{0,4}(\d{2}[ \t]{0,3}[-/][ \t]{0,3}\d{2}[ \t]{0,3}[-/][ \t]{0,3}20\d{2})/gi, '$1 $2')
    .replace(/(\d{2}[ \t]{0,3}[-/][ \t]{0,3}\d{2}[ \t]{0,3}[-/])\s{0,4}\r?\n+\s{0,4}(20\d{2})/g, '$1$2')
    .replace(/(\d{2})\s{0,4}\r?\n+\s{0,4}([- /]\d{2}[-/]20\d{2})/g, '$1$2')
    .replace(/(\d{2})[ \t]{0,3}[-/][ \t]{0,3}(\d{2})[ \t]{0,3}[-/][ \t]{0,3}(20\d{2})/g, '$1-$2-$3');

  const rawLines = preCleaned
    .split(/\r?\n/)
    .map((l) => collapsePipeSpacing(l))
    .filter(Boolean);

  const cleanedLines = [];
  const omittedCategories = { resolution: 0, repeatedHeaders: 0, monthlyGrid: 0 };

  for (const line of rawLines) {
    const lineNoPipes = line.replaceAll('|', ' ').replace(/[ \t]+/g, ' ').trim();
    const low = normalizeForMatch(lineNoPipes);
    const hasDates = extractDatePairsFromLine(lineNoPipes).length > 0;

    if (!hasDates && RESOLUTION_NOISE_RX.test(low)) {
      omittedCategories.resolution += 1;
      continue;
    }
    if (!hasDates && (TABLE_HEADER_NOISE_RX.test(low) || /^(?:inicio\s+termino\s*){2,3}$/.test(low))) {
      omittedCategories.repeatedHeaders += 1;
      continue;
    }
    if (!hasDates && isMonthlyGridNoiseLine(low)) {
      omittedCategories.monthlyGrid += 1;
      continue;
    }
    // Omitir bloque de firmas/resolución aunque contenga una fecha suelta en el cierre administrativo
    if (/^(?:santiago,\s*\d|firmado\s+electronicamente|anotese\s+y\s+comuniquese|fecha\s+de\s+resolucion)/.test(low)) {
      omittedCategories.resolution += 1;
      continue;
    }
    cleanedLines.push(line);
  }

  const ignoredLinesCount =
    omittedCategories.resolution + omittedCategories.repeatedHeaders + omittedCategories.monthlyGrid;
  return {
    cleanedLines,
    stats: { ignoredLinesCount, omittedCategories },
  };
}

const DATE_TOKEN_RX = /(?:(?:dom|lun|mar|mi[eé]|jue|vie|s[aá]b)\.?\s+)?(\d{2}[-/]\d{2}[-/]20\d{2}|20\d{2}[-/]\d{2}[-/]\d{2})/gi;
const EMPTY_CELL_TOKEN_RX = /^(?:-|—|–|n\/a|no\s+aplica)$/i;

function splitDescriptionAndCellTokens(rowText) {
  if (rowText.includes('|')) {
    const parts = rowText.split('|').map((p) => p.trim());
    if (parts.length >= 2) {
      const description = parts[0];
      const tokens = [];
      for (const cell of parts.slice(1)) {
        if (!cell || EMPTY_CELL_TOKEN_RX.test(cell)) {
          tokens.push({ type: 'empty' });
          continue;
        }
        const cellDates = extractDatePairsFromLine(cell);
        if (cellDates.length > 0) {
          for (const iso of cellDates) tokens.push({ type: 'date', iso });
        }
      }
      if (description && tokens.some((t) => t.type === 'date')) {
        return { description, tokens, hasExplicitEmpties: tokens.some((t) => t.type === 'empty') };
      }
    }
  }

  const matches = [...String(rowText || '').matchAll(DATE_TOKEN_RX)];
  if (matches.length === 0) return null;

  // Retroceder desde la primera fecha sobre tokens vacíos explícitos (- / — / N/A / No aplica) o conectores ("al")
  let prefixSlice = rowText.slice(0, matches[0].index).trim();
  const leadingTokens = [];
  const prefixWords = prefixSlice ? prefixSlice.split(/\s+/) : [];
  while (prefixWords.length > 0) {
    const last = prefixWords[prefixWords.length - 1];
    const lastTwo = prefixWords.length >= 2 ? `${prefixWords[prefixWords.length - 2]} ${last}` : '';
    if (/^no\s+aplica$/i.test(lastTwo)) {
      leadingTokens.unshift({ type: 'empty' });
      prefixWords.splice(-2, 2);
    } else if (EMPTY_CELL_TOKEN_RX.test(last)) {
      leadingTokens.unshift({ type: 'empty' });
      prefixWords.pop();
    } else {
      break;
    }
  }
  const description = trimTrailingPunctuation(prefixWords.join(' ')).trim();
  if (!description) return null;

  const tailSlice = rowText.slice(matches[0].index).trim();
  const tokens = [...leadingTokens];
  let cursor = 0;
  for (const m of [...tailSlice.matchAll(DATE_TOKEN_RX)]) {
    const between = tailSlice.slice(cursor, m.index).trim();
    if (between) {
      for (const w of between.split(/\s+/)) {
        if (EMPTY_CELL_TOKEN_RX.test(w)) tokens.push({ type: 'empty' });
      }
    }
    const iso = normalizeIsoDate(m[1]);
    if (iso) tokens.push({ type: 'date', iso });
    cursor = m.index + m[0].length;
  }
  const afterTail = tailSlice.slice(cursor).trim();
  if (afterTail) {
    for (const w of afterTail.split(/\s+/)) {
      if (EMPTY_CELL_TOKEN_RX.test(w)) tokens.push({ type: 'empty' });
    }
  }

  return {
    description,
    tokens,
    hasExplicitEmpties: tokens.some((t) => t.type === 'empty'),
  };
}

function assignPeriodByMonthAndContext(isoDate, description, sectionId, detectedYear) {
  const low = normalizeForMatch(description);
  if (low.includes('tav') || low.includes('extraordinaria de verano')) return 'tav';
  if (low.includes('cuidador') && (low.includes('-2') || low.includes('segundo'))) return 'sem2';
  if (low.includes('semana cero') || low.includes('induccion estudiantes de inicio') || low.includes('semestre cero')) {
    return 'sem1';
  }
  const month = Number.parseInt(String(isoDate).slice(5, 7), 10);
  const day = Number.parseInt(String(isoDate).slice(8, 10), 10);
  const year = Number.parseInt(String(isoDate).slice(0, 4), 10);
  if (year < detectedYear) {
    if (low.includes('ordinario de inscripcion') && month === 12 && day >= 28) return 'tav';
    if (low.includes('modificacion de carga') && month === 12 && day >= 30) return 'tav';
    return 'sem1';
  }
  if (sectionId === 'feriados') {
    if (month <= 7) return 'sem1';
    return 'sem2';
  }
  if (month <= 2 && (low.includes('cierre') || low.includes('verano') || low.includes('tav'))) return 'tav';
  if (month >= 8) return 'sem2';
  if (month === 7 && day >= 23 && !low.includes('cierre')) return 'sem2';
  return 'sem1';
}

function mapTokensToPeriods(description, tokens, hasExplicitEmpties, sectionId, detectedYear) {
  const cells = { tav: emptyPeriodCell(), sem1: emptyPeriodCell(), sem2: emptyPeriodCell() };
  const dateOnly = tokens.filter((t) => t.type === 'date').map((t) => t.iso);

  const cellFromTwoTokens = (a, b) => {
    if (!a && !b) return emptyPeriodCell();
    if (a?.type === 'date' && b?.type === 'date') return buildPeriodCell(a.iso, b.iso, false);
    if (a?.type === 'date' && (!b || b.type === 'empty')) return buildPeriodCell(a.iso, null, true);
    if ((!a || a.type === 'empty') && b?.type === 'date') return buildPeriodCell(b.iso, null, true);
    return emptyPeriodCell();
  };

  if (hasExplicitEmpties) {
    if (tokens.length === 6) {
      cells.tav = cellFromTwoTokens(tokens[0], tokens[1]);
      cells.sem1 = cellFromTwoTokens(tokens[2], tokens[3]);
      cells.sem2 = cellFromTwoTokens(tokens[4], tokens[5]);
      return cells;
    }
    if (tokens.length === 3) {
      cells.tav = tokens[0].type === 'date' ? buildPeriodCell(tokens[0].iso, null, true) : emptyPeriodCell();
      cells.sem1 = tokens[1].type === 'date' ? buildPeriodCell(tokens[1].iso, null, true) : emptyPeriodCell();
      cells.sem2 = tokens[2].type === 'date' ? buildPeriodCell(tokens[2].iso, null, true) : emptyPeriodCell();
      return cells;
    }
    // Agrupar tokens en entidades de período cuando hay colspan=2 mezclado con rangos de 2 fechas
    const periodGroups = [];
    let idx = 0;
    while (idx < tokens.length && periodGroups.length < 3) {
      const curr = tokens[idx];
      const next = tokens[idx + 1];
      if (curr.type === 'date' && next?.type === 'date') {
        periodGroups.push(buildPeriodCell(curr.iso, next.iso, false));
        idx += 2;
      } else if (curr.type === 'date') {
        periodGroups.push(buildPeriodCell(curr.iso, null, true));
        idx += 1;
      } else {
        // Dos 'empty' seguidos representan Inicio+Término si quedan suficientes tokens para 3 períodos
        const remainingGroups = 3 - periodGroups.length;
        if (next?.type === 'empty' && tokens.length - idx >= remainingGroups + 1) {
          idx += 2;
        } else {
          idx += 1;
        }
        periodGroups.push(emptyPeriodCell());
      }
    }
    if (periodGroups.length === 3) {
      [cells.tav, cells.sem1, cells.sem2] = periodGroups;
      return cells;
    }
  }

  // Fallback determinista cuando solo vienen fechas sin guiones explícitos
  if (dateOnly.length >= 6) {
    cells.tav = buildPeriodCell(dateOnly[0], dateOnly[1], false);
    cells.sem1 = buildPeriodCell(dateOnly[2], dateOnly[3], false);
    cells.sem2 = buildPeriodCell(dateOnly[4], dateOnly[5], false);
    return cells;
  }
  if (dateOnly.length === 4) {
    const firstPeriod = assignPeriodByMonthAndContext(dateOnly[0], description, sectionId, detectedYear);
    if (firstPeriod === 'tav') {
      cells.tav = buildPeriodCell(dateOnly[0], dateOnly[1], false);
      cells.sem1 = buildPeriodCell(dateOnly[2], dateOnly[3], false);
    } else {
      cells.sem1 = buildPeriodCell(dateOnly[0], dateOnly[1], false);
      cells.sem2 = buildPeriodCell(dateOnly[2], dateOnly[3], false);
    }
    return cells;
  }
  if (dateOnly.length === 3) {
    cells.tav = buildPeriodCell(dateOnly[0], null, true);
    cells.sem1 = buildPeriodCell(dateOnly[1], null, true);
    cells.sem2 = buildPeriodCell(dateOnly[2], null, true);
    return cells;
  }
  if (dateOnly.length === 2) {
    const period = assignPeriodByMonthAndContext(dateOnly[0], description, sectionId, detectedYear);
    const sameRowSingle = normalizeForMatch(description).includes('reprobacion por inasistencia') ||
      normalizeForMatch(description).includes('suspension academica extraordinaria');
    if (sameRowSingle) {
      cells.sem1 = buildPeriodCell(dateOnly[0], null, true);
      cells.sem2 = buildPeriodCell(dateOnly[1], null, true);
    } else {
      cells[period] = buildPeriodCell(dateOnly[0], dateOnly[1], false);
    }
    return cells;
  }
  if (dateOnly.length === 1) {
    const period = assignPeriodByMonthAndContext(dateOnly[0], description, sectionId, detectedYear);
    cells[period] = buildPeriodCell(dateOnly[0], null, true);
  }
  return cells;
}

function mergePeriodCell(existingCell, incomingCell) {
  if (incomingCell?.start) return incomingCell;
  return existingCell || emptyPeriodCell();
}

function extractStructuredSections(cleanedLines, detectedYear) {
  const sectionsById = new Map();
  let activeSection = null;
  let pendingDesc = [];

  const getOrCreateSection = (secMeta) => {
    if (!sectionsById.has(secMeta.id)) {
      sectionsById.set(secMeta.id, {
        id: secMeta.id,
        title: secMeta.title,
        items: [],
        itemKeys: new Map(),
      });
    }
    return sectionsById.get(secMeta.id);
  };

  for (const rawLine of cleanedLines) {
    const secHeader = detectCanonicalSection(rawLine);
    if (secHeader) {
      activeSection = secHeader;
      pendingDesc = [];
      getOrCreateSection(secHeader);
      continue;
    }

    const hasDate = extractDatePairsFromLine(rawLine).length > 0;
    if (!hasDate) {
      if (activeSection && rawLine.length <= 160) {
        const cleanedLine = rawLine.replace(/\|/g, ' ').replace(/\s+/g, ' ').trim();
        if (cleanedLine && !EMPTY_CELL_TOKEN_RX.test(cleanedLine)) {
          pendingDesc.push(cleanedLine);
          if (pendingDesc.length > 3) pendingDesc.shift();
        }
      }
      continue;
    }

    const rowCandidate = pendingDesc.length > 0 ? `${pendingDesc.join(' ')} ${rawLine}` : rawLine;
    pendingDesc = [];
    const parsedRow = splitDescriptionAndCellTokens(rowCandidate);
    if (!parsedRow) continue;

    // Si el PDF no incluyó cabecera explícita antes de la fila, inferir sección básica para no perder hitos
    let targetSectionMeta = activeSection;
    if (!targetSectionMeta) {
      const lowDesc = normalizeForMatch(parsedRow.description);
      if (lowDesc.includes('matricula') || lowDesc.includes('postulacion')) {
        targetSectionMeta = CANONICAL_CALENDAR_SECTIONS[0];
      } else if (lowDesc.includes('feriado') || lowDesc.includes('vispera') || lowDesc.includes('aniversario')) {
        targetSectionMeta = CANONICAL_CALENDAR_SECTIONS[7];
      } else if (lowDesc.includes('examen') || lowDesc.includes('encuesta docente') || lowDesc.includes('diagnostico')) {
        targetSectionMeta = CANONICAL_CALENDAR_SECTIONS[3];
      } else if (lowDesc.includes('inscripcion de asignaturas') || lowDesc.includes('modificacion de carga')) {
        targetSectionMeta = CANONICAL_CALENDAR_SECTIONS[2];
      } else if (lowDesc.includes('retiro') || lowDesc.includes('suspension') || lowDesc.includes('inasistencia') || lowDesc.includes('nota pendiente')) {
        targetSectionMeta = CANONICAL_CALENDAR_SECTIONS[4];
      } else {
        targetSectionMeta = CANONICAL_CALENDAR_SECTIONS[1];
      }
    }

    const mapped = mapTokensToPeriods(
      parsedRow.description,
      parsedRow.tokens,
      parsedRow.hasExplicitEmpties,
      targetSectionMeta.id,
      detectedYear
    );
    const hasAnyDate = mapped.tav.start || mapped.sem1.start || mapped.sem2.start;
    if (!hasAnyDate) continue;

    const bucket = getOrCreateSection(targetSectionMeta);
    const normKey = normalizeForMatch(parsedRow.description).replace(/\s+/g, ' ').trim();
    const existingItem = bucket.itemKeys.get(normKey);
    if (existingItem) {
      existingItem.tav = mergePeriodCell(existingItem.tav, mapped.tav);
      existingItem.sem1 = mergePeriodCell(existingItem.sem1, mapped.sem1);
      existingItem.sem2 = mergePeriodCell(existingItem.sem2, mapped.sem2);
    } else {
      const newItem = {
        description: parsedRow.description,
        tav: mapped.tav,
        sem1: mapped.sem1,
        sem2: mapped.sem2,
      };
      bucket.items.push(newItem);
      bucket.itemKeys.set(normKey, newItem);
    }
  }

  return Array.from(sectionsById.values())
    .filter((s) => s.items.length > 0)
    .map(({ id, title, items }) => ({ id, title, items }));
}

function normalizeSectionItem(item) {
  const description = String(item?.description || '').replace(/\s+/g, ' ').trim();
  if (!description) return null;
  const tav = item?.tav?.start ? buildPeriodCell(item.tav.start, item.tav.end, item.tav.singleDate) : emptyPeriodCell();
  const sem1 = item?.sem1?.start ? buildPeriodCell(item.sem1.start, item.sem1.end, item.sem1.singleDate) : emptyPeriodCell();
  const sem2 = item?.sem2?.start ? buildPeriodCell(item.sem2.start, item.sem2.end, item.sem2.singleDate) : emptyPeriodCell();
  if (!tav.start && !sem1.start && !sem2.start) return null;
  return { description, tav, sem1, sem2 };
}

function normalizeCalendarSections(rawSections) {
  if (!Array.isArray(rawSections)) return [];
  const out = [];
  for (const sec of rawSections) {
    const id = String(sec?.id || '').trim();
    const title = String(sec?.title || '').trim();
    if (!id || !title || !Array.isArray(sec.items)) continue;
    const seen = new Set();
    const items = [];
    for (const rawItem of sec.items) {
      const norm = normalizeSectionItem(rawItem);
      if (!norm) continue;
      const key = normalizeForMatch(norm.description);
      if (seen.has(key)) continue;
      seen.add(key);
      items.push(norm);
    }
    if (items.length > 0) {
      out.push({ id, title, items });
    }
  }
  return out;
}

function parseAcademicCalendarPdf({ buffer = null, textContent = '', fileName = '' } = {}) {
  const combinedText = `${textContent || ''}\n${buffer ? extractTextFromPdfBuffer(buffer) : ''}`.trim();
  const normalizedAll = normalizeForMatch(combinedText);

  const yearMatch =
    normalizedAll.match(/calendario academico\s*(20\d{2})/) ||
    normalizedAll.match(/20(2\d)-[12]/) ||
    String(fileName || '').match(/(20\d{2})/);
  const detectedYear = yearMatch
    ? Number.parseInt(yearMatch[1].length === 4 ? yearMatch[1] : `20${yearMatch[1]}`, 10)
    : new Date().getFullYear();

  const resMatch = combinedText.match(/Resoluci[oó]n\s*(?:Exenta\s*)?N[°º]?\s*[\d/]+/i);
  const resolution = resMatch
    ? `${resMatch[0]} • Calendario Académico ${detectedYear}`
    : `Calendario Académico Oficial Duoc UC ${detectedYear}`;

  const { cleanedLines, stats } = cleanAndFilterCalendarText(combinedText);
  const extractedSections = extractStructuredSections(cleanedLines, detectedYear);
  const warnings = [];
  const detectedFields = extractedSections.map((s) => s.title);

  let currentSection = null; // 'TAV' | 'S1' | 'S2' | 'TABLE'
  const parsed = {
    year: detectedYear,
    resolution,
    sourceFileName: fileName || `calendario-academico-${detectedYear}.pdf`,
    tav: { start: null, end: null, close: null },
    winterRecess: { start: null, end: null },
    semesters: [
      {
        semester: 1,
        code: `${detectedYear}-1`,
        label: `1° Semestre ${detectedYear}`,
        weekZeroStart: null,
        weekZeroEnd: null,
        prepStart: null,
        prepEnd: null,
        classesStart: null,
        classesEnd: null,
        examsStart: null,
        examsEnd: null,
        closeDate: null,
        withdrawalStart: null,
        withdrawalEnd: null,
        surveyStart: null,
        surveyEnd: null,
        riDate: null,
        totalWeeks: 18,
      },
      {
        semester: 2,
        code: `${detectedYear}-2`,
        label: `2° Semestre ${detectedYear}`,
        weekZeroStart: null,
        weekZeroEnd: null,
        prepStart: null,
        prepEnd: null,
        classesStart: null,
        classesEnd: null,
        examsStart: null,
        examsEnd: null,
        closeDate: null,
        withdrawalStart: null,
        withdrawalEnd: null,
        surveyStart: null,
        surveyEnd: null,
        riDate: null,
        totalWeeks: 18,
      },
    ],
    sections: extractedSections,
  };

  const s1 = parsed.semesters[0];
  const s2 = parsed.semesters[1];

  const assignSemesterByMonth = (dates, assignFn) => {
    if (dates.length >= 4) {
      assignFn(s1, dates[0], dates[1]);
      assignFn(s2, dates[2], dates[3]);
      return;
    }
    if (dates.length >= 2) {
      const m = Number.parseInt(dates[0].slice(5, 7), 10);
      if (currentSection === 'S2' || (currentSection !== 'S1' && m >= 7)) {
        assignFn(s2, dates[0], dates[1]);
      } else {
        assignFn(s1, dates[0], dates[1]);
      }
    }
  };

  for (const line of cleanedLines) {
    const low = normalizeForMatch(line);
    if (/(?:1er|1°|primer)\s+semestre/.test(low) || low.includes(`${detectedYear}-1`)) {
      currentSection = 'S1';
    } else if (/(?:2do|2°|segundo)\s+semestre/.test(low) || low.includes(`${detectedYear}-2`)) {
      currentSection = 'S2';
    } else if (/^\s*tav\b/.test(low) || low.includes('temporada academica extraordinaria')) {
      currentSection = 'TAV';
    }

    const dates = extractDatePairsFromLine(line);
    if (dates.length === 0) continue;

    if (low.includes('induccion estudiantes de inicio') || low.includes('semana cero')) {
      s1.weekZeroStart = dates[0];
      s1.weekZeroEnd = dates[1] || dates[0];
      detectedFields.push('Semana 0 (1° Año)');
    } else if (low.includes('preparacion y coordinacion academica')) {
      assignSemesterByMonth(dates, (sem, a, b) => {
        sem.prepStart = a;
        sem.prepEnd = b;
      });
    } else if (low.includes('clases temporada academica extraordinaria')) {
      parsed.tav.start = dates[0];
      parsed.tav.end = dates[1] || dates[0];
      detectedFields.push('Temporada de Verano (TAV)');
    } else if (low.includes('clases temporada academica ordinaria')) {
      assignSemesterByMonth(dates, (sem, a, b) => {
        sem.classesStart = a;
        sem.classesEnd = b;
        sem.totalWeeks = computeTotalWeeks(a, b);
      });
      detectedFields.push('Período de Clases');
    } else if (low.includes('periodo de examenes')) {
      assignSemesterByMonth(dates, (sem, a, b) => {
        sem.examsStart = a;
        sem.examsEnd = b;
      });
      detectedFields.push('Período de Exámenes');
    } else if (low.includes('retiro de asignaturas') && !low.includes('practica')) {
      assignSemesterByMonth(dates, (sem, a, b) => {
        sem.withdrawalStart = a;
        sem.withdrawalEnd = b;
      });
    } else if (low.includes('encuesta docente')) {
      assignSemesterByMonth(dates, (sem, a, b) => {
        sem.surveyStart = a;
        sem.surveyEnd = b;
      });
    } else if (low.includes('reprobacion por inasistencia')) {
      if (dates.length >= 2) {
        s1.riDate = dates[0];
        s2.riDate = dates[1];
      } else {
        const m = Number.parseInt(dates[0].slice(5, 7), 10);
        if (m >= 9) s2.riDate = dates[0];
        else s1.riDate = dates[0];
      }
    } else if (low.includes('cierre academico y termino del semestre')) {
      for (const d of dates) {
        const m = Number.parseInt(d.slice(5, 7), 10);
        if (m <= 3) parsed.tav.close = d;
        else if (m <= 8) s1.closeDate = d;
        else s2.closeDate = d;
      }
      detectedFields.push('Cierre Semestral');
    }
  }

  // Sincronizar fechas faltantes de semestres/TAV desde las secciones estructuradas
  for (const sec of extractedSections) {
    for (const item of sec.items) {
      const low = normalizeForMatch(item.description);
      if ((low.includes('semana cero') || low.includes('induccion estudiantes de inicio')) && !s1.weekZeroStart && item.sem1?.start) {
        s1.weekZeroStart = item.sem1.start;
        s1.weekZeroEnd = item.sem1.end || item.sem1.start;
      } else if (low.includes('clases temporada academica ordinaria')) {
        if (!s1.classesStart && item.sem1?.start) {
          s1.classesStart = item.sem1.start;
          s1.classesEnd = item.sem1.end || item.sem1.start;
          s1.totalWeeks = computeTotalWeeks(s1.classesStart, s1.classesEnd);
        }
        if (!s2.classesStart && item.sem2?.start) {
          s2.classesStart = item.sem2.start;
          s2.classesEnd = item.sem2.end || item.sem2.start;
          s2.totalWeeks = computeTotalWeeks(s2.classesStart, s2.classesEnd);
        }
      } else if (low.includes('clases temporada academica extraordinaria') && !parsed.tav.start && item.tav?.start) {
        parsed.tav.start = item.tav.start;
        parsed.tav.end = item.tav.end || item.tav.start;
      } else if (low.includes('periodo de examenes')) {
        if (!s1.examsStart && item.sem1?.start) {
          s1.examsStart = item.sem1.start;
          s1.examsEnd = item.sem1.end || item.sem1.start;
        }
        if (!s2.examsStart && item.sem2?.start) {
          s2.examsStart = item.sem2.start;
          s2.examsEnd = item.sem2.end || item.sem2.start;
        }
      } else if (low.includes('cierre academico y termino del semestre')) {
        if (!parsed.tav.close && item.tav?.start) parsed.tav.close = item.tav.start;
        if (!s1.closeDate && item.sem1?.start) s1.closeDate = item.sem1.start;
        if (!s2.closeDate && item.sem2?.start) s2.closeDate = item.sem2.start;
      }
    }
  }

  // Fallback parcial contra seed conocido del año si el PDF solo trae actualización mensual o semestre
  const fallbackYearCal = inMemoryCalendars.get(detectedYear);
  if (fallbackYearCal) {
    if (!parsed.tav.start) parsed.tav = { ...fallbackYearCal.tav };
    for (const [idx, sem] of parsed.semesters.entries()) {
      const fbSem = fallbackYearCal.semesters[idx];
      if (!fbSem) continue;
      for (const key of Object.keys(fbSem)) {
        if (sem[key] === null || sem[key] === undefined) {
          sem[key] = fbSem[key];
        }
      }
    }
    if (parsed.sections.length === 0 && Array.isArray(fallbackYearCal.sections) && fallbackYearCal.sections.length > 0) {
      parsed.sections = structuredClone(fallbackYearCal.sections);
      warnings.push('No se detectaron tablas estructuradas nuevas en el archivo; se conservó la referencia base del año.');
    }
  }

  if (s1.classesEnd && s2.classesStart) {
    parsed.winterRecess = {
      start: addDaysYmd(s1.closeDate || s1.classesEnd, 1),
      end: addDaysYmd(s2.classesStart, -1),
    };
  }

  if (!s1.classesStart || !s2.classesStart) {
    warnings.push('No se detectaron todas las fechas de inicio de clases en el archivo; revisa la vista previa antes de confirmar.');
  }

  const totalItems = parsed.sections.reduce((acc, sec) => acc + sec.items.length, 0);

  return {
    calendar: parsed,
    detectedFields: Array.from(new Set(detectedFields)),
    warnings,
    extractedChars: combinedText.length,
    stats: {
      totalSections: parsed.sections.length,
      totalItems,
      ignoredLinesCount: stats.ignoredLinesCount,
      omittedCategories: stats.omittedCategories,
    },
  };
}

async function saveAcademicCalendar(calendarData, updatedBy = 'admin') {
  const year = Number(calendarData?.year);
  if (!Number.isInteger(year) || year < 2024 || year > 2040) {
    throw new Error('El calendario debe especificar un año académico entero válido (2024–2040).');
  }

  const semesters = Array.isArray(calendarData.semesters) ? calendarData.semesters : [];
  if (semesters.length === 0) {
    throw new Error('El calendario debe contener al menos un semestre con fechas lectivas.');
  }
  const isoDateRe = /^\d{4}-\d{2}-\d{2}$/;
  for (const sem of semesters) {
    if (!isoDateRe.test(String(sem?.classesStart || '')) || !isoDateRe.test(String(sem?.classesEnd || ''))) {
      throw new Error(
        `El semestre ${sem?.semester || ''} debe incluir fechas válidas de inicio y término de clases (YYYY-MM-DD).`
      );
    }
  }

  const normalized = {
    year,
    resolution: String(calendarData.resolution || `Calendario Académico Oficial Duoc UC ${year}`).trim(),
    sourceFileName: String(calendarData.sourceFileName || `calendario-${year}.pdf`).trim(),
    tav: calendarData.tav && typeof calendarData.tav === 'object' ? calendarData.tav : {},
    winterRecess:
      calendarData.winterRecess && typeof calendarData.winterRecess === 'object'
        ? calendarData.winterRecess
        : {},
    semesters,
    sections: normalizeCalendarSections(calendarData.sections),
    updatedBy: String(updatedBy || 'admin'),
  };

  if (mongoose.connection.readyState === 1) {
    const doc = await AcademicCalendar.findOneAndUpdate(
      { year },
      { $set: normalized },
      { upsert: true, returnDocument: 'after', runValidators: true }
    ).lean();
    const persisted = doc || normalized;
    inMemoryCalendars.set(year, structuredClone(persisted));
    return persisted;
  }

  inMemoryCalendars.set(year, structuredClone(normalized));
  return normalized;
}

module.exports = {
  CHILE_TIMEZONE,
  CANONICAL_CALENDAR_SECTIONS,
  formatSpanishShortDate,
  getChileDateString,
  ensureSeedCalendars,
  getAllCalendars,
  getCalendarByYear,
  resolveAcademicWeekStatus,
  extractTextFromPdfBuffer,
  cleanAndFilterCalendarText,
  parseAcademicCalendarPdf,
  saveAcademicCalendar,
};
