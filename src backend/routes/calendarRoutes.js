const express = require('express');
const router = express.Router();
const academicCalendarService = require('../services/academicCalendarService');
const { optionalToken } = require('../middleware/authMiddleware');

router.use(optionalToken);

function toPublicCalendarDto(cal) {
  if (!cal) return null;
  return {
    year: cal.year,
    resolution: cal.resolution || `Calendario Académico Oficial Duoc UC ${cal.year}`,
    sourceFileName: cal.sourceFileName || '',
    tav: cal.tav || {},
    winterRecess: cal.winterRecess || {},
    semesters: Array.isArray(cal.semesters) ? cal.semesters : [],
    sections: Array.isArray(cal.sections) ? cal.sections : [],
    updatedAt: cal.updatedAt || null,
  };
}

/**
 * GET /api/calendar
 * Retorna todos los calendarios académicos oficiales estructurados disponibles año a año.
 */
router.get('/', async (req, res) => {
  try {
    const rawCalendars = await academicCalendarService.getAllCalendars();
    const calendars = rawCalendars.map(toPublicCalendarDto);
    const years = calendars.map((c) => Number(c.year)).filter(Number.isInteger);
    const current = academicCalendarService.resolveAcademicWeekStatus(new Date(), rawCalendars);
    return res.status(200).json({
      success: true,
      years,
      current,
      calendars,
    });
  } catch {
    console.error('[CalendarRoutes] Error listando calendarios académicos.');
    return res.status(500).json({
      success: false,
      message: 'No se pudo consultar el listado de calendarios académicos.',
    });
  }
});

/**
 * GET /api/calendar/current
 * Retorna la semana y semestre académico Duoc UC vigente (calculado dinámicamente).
 */
router.get('/current', async (req, res) => {
  try {
    const rawDate = req.query?.date ? String(req.query.date).trim() : '';
    if (rawDate) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(rawDate)) {
        return res.status(400).json({
          success: false,
          message: 'Formato de fecha inválido. Use YYYY-MM-DD.',
        });
      }
      const [y, m, d] = rawDate.split('-').map(Number);
      const check = new Date(Date.UTC(y, m - 1, d));
      if (
        check.getUTCFullYear() !== y ||
        check.getUTCMonth() + 1 !== m ||
        check.getUTCDate() !== d
      ) {
        return res.status(400).json({
          success: false,
          message: 'Fecha de calendario fuera de rango válido.',
        });
      }
    }

    const calendars = await academicCalendarService.getAllCalendars();
    const refDate = rawDate || new Date();
    const current = academicCalendarService.resolveAcademicWeekStatus(refDate, calendars);
    return res.status(200).json({
      success: true,
      current,
      calendarsCount: calendars.length,
    });
  } catch {
    console.error('[CalendarRoutes] Error obteniendo semana académica actual.');
    return res.status(500).json({
      success: false,
      message: 'No se pudo consultar el calendario académico actual.',
    });
  }
});

/**
 * GET /api/calendar/:year
 * Retorna el calendario académico estructurado para un año específico (ej. 2026 o 2027).
 */
router.get('/:year', async (req, res) => {
  try {
    const rawYear = String(req.params?.year || '').trim();
    if (!/^\d{4}$/.test(rawYear)) {
      return res.status(400).json({
        success: false,
        message: 'Año académico inválido. Use un año de 4 dígitos (ej. 2026).',
      });
    }
    const yearNum = Number.parseInt(rawYear, 10);
    const all = await academicCalendarService.getAllCalendars();
    const availableYears = all.map((c) => Number(c.year)).filter(Number.isInteger);
    const match = all.find((c) => Number(c.year) === yearNum);
    if (!match) {
      return res.status(404).json({
        success: false,
        message: `No existe un calendario académico registrado para el año ${yearNum}.`,
        availableYears,
      });
    }
    return res.status(200).json({
      success: true,
      calendar: toPublicCalendarDto(match),
      availableYears,
    });
  } catch {
    console.error('[CalendarRoutes] Error obteniendo calendario por año.');
    return res.status(500).json({
      success: false,
      message: 'No se pudo consultar el calendario académico solicitado.',
    });
  }
});

module.exports = router;
