const { test, describe, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const zlib = require('zlib');
const jwt = require('jsonwebtoken');

const app = require('../server');
const authService = require('../services/authService');
const { request, getTestAuthHeaders, createTestServer } = require('./testHelper');
const academicCalendarService = require('../services/academicCalendarService');
const simulatorSnapshotService = require('../services/simulatorSnapshotService');

let testServer;

function buildSyntheticPdfBuffer(lines) {
  const streamOps = [
    'BT',
    '/F1 12 Tf',
    ...lines.flatMap((line, idx) => [
      `1 0 0 1 40 ${760 - idx * 20} Tm`,
      `(${line.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)')}) Tj`,
      'T*',
    ]),
    'ET',
  ].join('\n');

  const compressed = zlib.deflateSync(Buffer.from(streamOps, 'latin1'));
  return Buffer.concat([
    Buffer.from('%PDF-1.7\n1 0 obj\n<< /Length ' + compressed.length + ' /Filter /FlateDecode >>\nstream\n', 'latin1'),
    compressed,
    Buffer.from('\nendstream\nendobj\n%%EOF', 'latin1'),
  ]);
}

describe('CALENDARIO ACADÉMICO DUOC UC (2026-2027) Y SNAPSHOTS SIMULADOR (03:00 / 15:00)', () => {
  before(async () => {
    testServer = await createTestServer(app);
  });

  after(async () => {
    simulatorSnapshotService.stopSnapshotScheduler();
    if (testServer) {
      await testServer.close();
    }
  });

  beforeEach(() => {
    simulatorSnapshotService.resetInMemorySnapshots();
  });

  const { adminHeaders, coordinatorHeaders, studentHeaders } = getTestAuthHeaders(authService);

  test('1. Regla oficial Duoc UC 2026-2027: Semana 0 exclusiva 1° año, Semana 1..N y reinicio en Semestre 2', () => {
    // TAV Enero 2026
    const tav2026 = academicCalendarService.resolveAcademicWeekStatus('2026-01-10');
    assert.equal(tav2026.year, 2026);
    assert.equal(tav2026.phase, 'TAV');
    assert.equal(tav2026.weekNumber, 1);

    // Semana 0 exclusiva 1° año (2026 y 2027)
    const w0_2026 = academicCalendarService.resolveAcademicWeekStatus('2026-03-04');
    assert.equal(w0_2026.phase, 'WEEK_ZERO');
    assert.equal(w0_2026.weekNumber, 0);
    assert.equal(w0_2026.totalWeeks, 18);
    assert.equal(w0_2026.isWeekZero, true);
    assert.equal(w0_2026.firstYearOnly, true);
    assert.equal(w0_2026.label, 'Semana 0 (1° Año) • 1° Semestre');
    assert.ok(w0_2026.upperYearNote.includes('2026-03-09'));

    const w0_2027 = academicCalendarService.resolveAcademicWeekStatus('2027-03-03');
    assert.equal(w0_2027.year, 2027);
    assert.equal(w0_2027.phase, 'WEEK_ZERO');
    assert.equal(w0_2027.totalWeeks, 18);
    assert.equal(w0_2027.isWeekZero, true);
    assert.equal(w0_2027.firstYearOnly, true);
    assert.equal(w0_2027.label, 'Semana 0 (1° Año) • 1° Semestre');
    assert.ok(w0_2027.upperYearNote.includes('2027-03-08'));

    // Semana 1 Semestre 1 (2026-03-09)
    const s1w1 = academicCalendarService.resolveAcademicWeekStatus('2026-03-09');
    assert.equal(s1w1.semester, 1);
    assert.equal(s1w1.weekNumber, 1);
    assert.equal(s1w1.totalWeeks, 18);
    assert.equal(s1w1.phase, 'CLASSES');
    assert.equal(s1w1.isWeekZero, false);
    assert.equal(s1w1.label, 'Semana 1/18 • 1° Semestre');

    // Exámenes Semestre 1 (2026-07-08 y semana tardía 2026-07-20 clamped a 18/18)
    const s1Exams = academicCalendarService.resolveAcademicWeekStatus('2026-07-08');
    assert.equal(s1Exams.semester, 1);
    assert.equal(s1Exams.phase, 'EXAMS');
    assert.equal(s1Exams.weekNumber, 18);
    assert.equal(s1Exams.totalWeeks, 18);
    assert.equal(s1Exams.label, 'Semana 18/18 (Exámenes) • 1° Semestre');

    const s1ExamsLate = academicCalendarService.resolveAcademicWeekStatus('2026-07-20');
    assert.equal(s1ExamsLate.phase, 'EXAMS');
    assert.equal(s1ExamsLate.weekNumber, 18);
    assert.equal(s1ExamsLate.totalWeeks, 18);
    assert.equal(s1ExamsLate.label, 'Semana 18/18 (Exámenes) • 1° Semestre');

    // Receso de Invierno (2026-07-28)
    const recess = academicCalendarService.resolveAcademicWeekStatus('2026-07-28');
    assert.equal(recess.phase, 'RECESS');
    assert.equal(recess.weekNumber, null);
    assert.equal(recess.totalWeeks, 18);

    // Reinicio a Semana 1 en Semestre 2 (2026-08-10 y 2027-08-09)
    const s2w1_2026 = academicCalendarService.resolveAcademicWeekStatus('2026-08-10');
    assert.equal(s2w1_2026.semester, 2);
    assert.equal(s2w1_2026.weekNumber, 1);
    assert.equal(s2w1_2026.totalWeeks, 18);
    assert.equal(s2w1_2026.phase, 'CLASSES');
    assert.equal(s2w1_2026.label, 'Semana 1/18 • 2° Semestre');

    const s2w1_2027 = academicCalendarService.resolveAcademicWeekStatus('2027-08-09');
    assert.equal(s2w1_2027.year, 2027);
    assert.equal(s2w1_2027.semester, 2);
    assert.equal(s2w1_2027.weekNumber, 1);
    assert.equal(s2w1_2027.totalWeeks, 18);
    assert.equal(s2w1_2027.label, 'Semana 1/18 • 2° Semestre');

    // Fecha actual de referencia 2026-11-24 -> Semana 16/18 • 2° Semestre
    const nov24 = academicCalendarService.resolveAcademicWeekStatus('2026-11-24');
    assert.equal(nov24.semester, 2);
    assert.equal(nov24.weekNumber, 16);
    assert.equal(nov24.totalWeeks, 18);
    assert.equal(nov24.label, 'Semana 16/18 • 2° Semestre');
  });

  test('2. Parser PDF Calendario Académico descomprime FlateDecode y extrae fechas de nuevos años', () => {
    const pdfBuffer = buildSyntheticPdfBuffer([
      'RESOLUCION N° 9/2028 FIJA CALENDARIO ACADEMICO 2028',
      '1er Semestre 2028-1',
      'Induccion Estudiantes de Inicio (Semana Cero) 06-03-2028 al 11-03-2028',
      'Clases Temporada Academica Ordinaria 13-03-2028 al 22-07-2028',
      'Periodo de Examenes 03-07-2028 al 22-07-2028',
      'Cierre Academico y Termino del Semestre 24-07-2028',
      '2do Semestre 2028-2',
      'Clases Temporada Academica Ordinaria 07-08-2028 al 19-12-2028',
      'Periodo de Examenes 04-12-2028 al 19-12-2028',
      'Cierre Academico y Termino del Semestre 20-12-2028',
    ]);

    const parsed = academicCalendarService.parseAcademicCalendarPdf({
      buffer: pdfBuffer,
      fileName: 'calendario-2028.pdf',
    });

    assert.equal(parsed.calendar.year, 2028);
    assert.equal(parsed.calendar.semesters[0].weekZeroStart, '2028-03-06');
    assert.equal(parsed.calendar.semesters[0].weekZeroEnd, '2028-03-11');
    assert.equal(parsed.calendar.semesters[0].classesStart, '2028-03-13');
    assert.equal(parsed.calendar.semesters[0].examsStart, '2028-07-03');
    assert.equal(parsed.calendar.semesters[0].closeDate, '2028-07-24');
    assert.equal(parsed.calendar.semesters[1].classesStart, '2028-08-07');
    assert.equal(parsed.calendar.semesters[1].closeDate, '2028-12-20');
    assert.equal(parsed.calendar.winterRecess.start, '2028-07-25');
    assert.equal(parsed.calendar.winterRecess.end, '2028-08-06');
    assert.ok(parsed.detectedFields.includes('Semana 0 (1° Año)'));
    assert.ok(parsed.detectedFields.includes('Período de Clases'));
    assert.equal(parsed.warnings.length, 0);
  });

  test('3. Snapshots programados del simulador: cortes 03:00 / 15:00, deduplicación y lectura sin recálculo', async () => {
    // getNextScheduledCut antes de las 03:00, entre 03:00 y 15:00, y después de las 15:00 Chile (-03:00 en noviembre)
    const before03 = new Date('2026-11-24T05:30:00Z'); // 02:30 Chile
    assert.equal(simulatorSnapshotService.getNextScheduledCut(before03), '2026-11-24 03:00 (America/Santiago)');

    const midDay = new Date('2026-11-24T13:00:00Z'); // 10:00 Chile
    assert.equal(simulatorSnapshotService.getNextScheduledCut(midDay), '2026-11-24 15:00 (America/Santiago)');

    const evening = new Date('2026-11-24T22:00:00Z'); // 19:00 Chile
    assert.equal(simulatorSnapshotService.getNextScheduledCut(evening), '2026-11-25 03:00 (America/Santiago)');

    // runScheduledTick fuera de ventana (10:00) no crea snapshot
    const ignored = await simulatorSnapshotService.runScheduledTick(midDay);
    assert.equal(ignored, null);

    // runScheduledTick a las 03:01 Chile (06:01Z en noviembre) crea snapshot '03:00' y deduplica si se reintenta
    const at03 = new Date('2026-11-24T06:01:00Z');
    const cut03 = await simulatorSnapshotService.runScheduledTick(at03);
    assert.ok(cut03);
    assert.equal(cut03.slot, '03:00');
    assert.equal(cut03.slotDateKey, '2026-11-24_03:00');

    const duplicate03 = await simulatorSnapshotService.runScheduledTick(at03);
    assert.equal(duplicate03, null);

    // runScheduledTick a las 15:02 Chile (18:02Z en noviembre) crea snapshot '15:00'
    const at15 = new Date('2026-11-24T18:02:00Z');
    const cut15 = await simulatorSnapshotService.runScheduledTick(at15);
    assert.ok(cut15);
    assert.equal(cut15.slot, '15:00');
    assert.equal(cut15.slotDateKey, '2026-11-24_15:00');

    const latest = await simulatorSnapshotService.getLatestSnapshot();
    assert.equal(latest.slotDateKey, '2026-11-24_15:00');
    assert.ok(Array.isArray(latest.careerBreakdown));
    assert.ok(Array.isArray(latest.topDemandedSections));

    const history = await simulatorSnapshotService.listSnapshots(10);
    assert.equal(history.length, 2);
  });

  test('4. Endpoints HTTP: /api/calendar/current, /api/admin/simulator-snapshots y /api/admin/academic-calendar/import', async () => {
    const publicCal = await request('/api/calendar/current?date=2026-11-24', { headers: studentHeaders });
    assert.equal(publicCal.status, 200);
    assert.equal(publicCal.body.success, true);
    assert.equal(publicCal.body.current.semester, 2);
    assert.equal(publicCal.body.current.weekNumber, 16);
    assert.equal(publicCal.body.current.totalWeeks, 18);
    assert.equal(publicCal.body.current.label, 'Semana 16/18 • 2° Semestre');

    // Lunes de inicio Semestre 2 (no debe retroceder al domingo por parseo UTC)
    const boundaryMonday = await request('/api/calendar/current?date=2026-08-10', { headers: studentHeaders });
    assert.equal(boundaryMonday.status, 200);
    assert.equal(boundaryMonday.body.current.phase, 'CLASSES');
    assert.equal(boundaryMonday.body.current.semester, 2);
    assert.equal(boundaryMonday.body.current.weekNumber, 1);
    assert.equal(boundaryMonday.body.current.totalWeeks, 18);
    assert.equal(boundaryMonday.body.current.label, 'Semana 1/18 • 2° Semestre');

    const badDate = await request('/api/calendar/current?date=no-valida', { headers: studentHeaders });
    assert.equal(badDate.status, 400);

    const snapsStudent = await request('/api/admin/simulator-snapshots', { headers: studentHeaders });
    assert.equal(snapsStudent.status, 403);

    const snapsAdmin = await request('/api/admin/simulator-snapshots?limit=5', { headers: adminHeaders });
    assert.equal(snapsAdmin.status, 200);
    assert.equal(snapsAdmin.body.success, true);
    assert.ok(snapsAdmin.body.latest);
    assert.deepEqual(snapsAdmin.body.schedule.slots, ['03:00', '15:00']);

    // Coordinador PAEDIS puede consultar calendario admin pero NO importar PDF (solo Admin)
    const coordCal = await request('/api/admin/academic-calendar', { headers: coordinatorHeaders });
    assert.equal(coordCal.status, 200);
    assert.ok(Array.isArray(coordCal.body.calendars));

    const pdfBuf = buildSyntheticPdfBuffer([
      'Calendario Academico 2029',
      '1er Semestre 2029-1',
      'Induccion Estudiantes de Inicio 05-03-2029 al 10-03-2029',
      'Clases Temporada Academica Ordinaria 12-03-2029 al 21-07-2029',
      '2do Semestre 2029-2',
      'Clases Temporada Academica Ordinaria 06-08-2029 al 18-12-2029',
    ]);
    const fileBase64 = pdfBuf.toString('base64');

    const coordImport = await request('/api/admin/academic-calendar/import?dryRun=true', {
      method: 'POST',
      headers: coordinatorHeaders,
      body: { fileBase64, fileName: 'calendario-2029.pdf' },
    });
    assert.equal(coordImport.status, 403);

    const dryRunRes = await request('/api/admin/academic-calendar/import?dryRun=true', {
      method: 'POST',
      headers: adminHeaders,
      body: { fileBase64, fileName: 'calendario-2029.pdf' },
    });
    assert.equal(dryRunRes.status, 200);
    assert.equal(dryRunRes.body.dryRun, true);
    assert.equal(dryRunRes.body.preview.calendar.year, 2029);
    assert.equal(dryRunRes.body.preview.calendar.semesters[0].weekZeroStart, '2029-03-05');
  });

  test('5. Extracción selectiva omite resolución/firmas/grilla mensual y guarda secciones limpias año a año', async () => {
    const realistic2030Buffer = buildSyntheticPdfBuffer([
      'RESOLUCION N° 22/2029 FIJA CALENDARIO ACADEMICO 2030',
      'VISTOS: Lo dispuesto en el Reglamento Academico Vigente',
      'CONSIDERANDO: Que corresponde fijar el cronograma institucional',
      'RESUELVO: APRUEBASE EL CALENDARIO ACADEMICO 2030',
      'MATRICULAS',
      'Descripcion TAV 1° Semestre Segundo Semestre',
      'Inicio Termino Inicio Termino Inicio Termino',
      'Periodo Ordinario de Matricula para Estudiantes de Continuidad - - lun 02-12-2029 lun 13-01-2030 mie 01-07-2030 lun 26-07-2030',
      'PERIODO ACADEMICO',
      'Periodo Induccion Estudiantes de Inicio (Semana cero) - - lun 04-03-2030 sab 09-03-2030 - -',
      'Periodo de Clases Temporada Academica Ordinaria - - lun',
      '11-03-2030 mar 23-07-2030 lun 12-08-2030 mar 24-12-2030',
      'Periodo de Clases Temporada Academica Extraordinaria de Verano lun 07-01-2030 vie 08-02-2030 - - - -',
      'Cierre Academico y Termino del Semestre lun 11-02-2030 mie 24-07-2030 mie 25-12-2030',
      'INSCRIPCION DE ASIGNATURAS',
      'Periodo Ordinario de Inscripcion de Asignaturas lun 30-12-2029 mar 31-12-2029 mar 14-01-2030 jue 16-01-2030 lun 29-07-2030 jue 01-08-2030',
      'EXAMINACIONES',
      'Periodo de Examenes - - lun 08-07-2030 mar 23-07-2030 lun 09-12-2030 mar 24-12-2030',
      'REGLAMENTARIOS',
      'Periodo para Retiro de Asignaturas - - lun 11-03-2030 sab 13-04-2030 lun 12-08-2030 sab 14-09-2030',
      'PASTORAL',
      'Misiones Solidarias - - vie 04-01-2030 vie 11-01-2030 jue 25-07-2030 mie 31-07-2030',
      'ASUNTOS ESTUDIANTILES',
      'Feria de Vida Estudiantil - - lun 18-03-2030 vie 22-03-2030 - -',
      'FERIADOS, VISPERAS DE FERIADOS E INTERFERIADOS',
      'Feriado Dia del Trabajador - jue 01-05-2030 -',
      'ENERO FEBRERO MARZO',
      'L M M J V S D L M M J V S D',
      '1 2 3 4 5 6 7 8 9 10 11 12 13 14',
      'FIRMADO ELECTRONICAMENTE POR SECRETARIO GENERAL',
      'COMUNIQUESE, REGISTRESE Y ARCHIVESE',
    ]);

    const parsed = academicCalendarService.parseAcademicCalendarPdf({
      buffer: realistic2030Buffer,
      fileName: 'calendario-academico-2030.pdf',
    });

    assert.equal(parsed.calendar.year, 2030);
    assert.ok(parsed.stats.ignoredLinesCount >= 6, 'Debe omitir líneas de resolución, encabezados y grilla mensual');
    assert.equal(parsed.calendar.sections.length, 8);

    const allDescriptions = parsed.calendar.sections.flatMap((s) => s.items.map((i) => i.description)).join(' | ');
    assert.ok(!/VISTOS|RESUELVO|ARCHIVESE|ENERO FEBRERO/i.test(allDescriptions));

    const periodoSec = parsed.calendar.sections.find((s) => s.id === 'periodo-academico');
    const clasesItem = periodoSec.items.find((i) => i.description.includes('Temporada Academica Ordinaria'));
    assert.equal(clasesItem.sem1.start, '2030-03-11');
    assert.equal(clasesItem.sem1.displayStart, 'lun 11-03-2030');
    assert.equal(clasesItem.sem2.end, '2030-12-24');
    assert.equal(clasesItem.tav.start, null);

    // Guardar y actualizar 2030 sin afectar 2026 ni duplicar año
    await academicCalendarService.saveAcademicCalendar(parsed.calendar, 'admin-test@duoc.cl');
    const updated2030 = await academicCalendarService.saveAcademicCalendar(
      { ...parsed.calendar, resolution: 'Resolución N° 22/2029 Actualizada' },
      'admin-test@duoc.cl'
    );
    assert.equal(updated2030.year, 2030);

    const allAfter = await academicCalendarService.getAllCalendars();
    const count2030 = allAfter.filter((c) => Number(c.year) === 2030).length;
    assert.equal(count2030, 1);
    const cal2026 = allAfter.find((c) => Number(c.year) === 2026);
    assert.ok(cal2026 && cal2026.sections.length >= 6);
  });

  test('6. Endpoints públicos GET /api/calendar y GET /api/calendar/:year exponen años y validaciones', async () => {
    const listRes = await request('/api/calendar', { headers: studentHeaders });
    assert.equal(listRes.status, 200);
    assert.equal(listRes.body.success, true);
    assert.ok(listRes.body.years.includes(2026));
    assert.ok(listRes.body.years.includes(2027));

    const res2026 = await request('/api/calendar/2026', { headers: studentHeaders });
    assert.equal(res2026.status, 200);
    assert.equal(res2026.body.calendar.year, 2026);
    assert.ok(Array.isArray(res2026.body.calendar.sections) && res2026.body.calendar.sections.length >= 6);

    const res2027 = await request('/api/calendar/2027', { headers: studentHeaders });
    assert.equal(res2027.status, 200);
    assert.equal(res2027.body.calendar.year, 2027);
    assert.ok(Array.isArray(res2027.body.calendar.sections) && res2027.body.calendar.sections.length >= 4);

    const badYear = await request('/api/calendar/abc', { headers: studentHeaders });
    assert.equal(badYear.status, 400);

    const missingYear = await request('/api/calendar/2099', { headers: studentHeaders });
    assert.equal(missingYear.status, 404);
  });
});
