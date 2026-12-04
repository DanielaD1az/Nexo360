import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import {
  AlertTriangle,
  AlertOctagon,
  CheckCircle2,
  RefreshCw,
  HeartHandshake,
  X,
  Search,
  ChevronRight,
  FileSignature,
  Clock,
  Users,
  Sliders,
  Plus,
  Minus,
  RotateCcw,
  FileText,
  Calendar,
  TrendingUp,
  Check,
  Info,
  MessageSquare,
  BookOpen,
  Mail,
} from 'lucide-react';
import { api } from '@services/api';
import { useAccessibility } from '@context/AccessibilityContext';
import { useAuth } from '@context/AuthContext';
import { StudentDetailModal } from '@components/admin/StudentDetailModal';
import {
  evaluateAttendanceStatus,
  getSatRiskBadgeMeta,
  extractCourseAttendanceRate,
} from '@utils/satUtils';
import { DEFAULT_CAMPUS, matchesRutQuery } from '@utils/studentUtils';
import { ADMIN_THEME } from '@components/admin/adminTheme';
import { Button } from '@components/ui/Button';
import { Modal } from '@components/ui/Modal';

const SAT_RISK_BADGE_MAP = {
  LEVEL_2_CRITICAL: 'critico',
  LEVEL_1_PREVENTIVE: 'preventivo',
  NONE: 'normal',
};

function resolveStudentSatBadgeClass(riskLevel) {
  if (riskLevel === 'PAEDIS_JUSTIFIED') {
    return 'bg-purple-100 text-purple-900 border border-purple-300';
  }
  const meta = getSatRiskBadgeMeta(SAT_RISK_BADGE_MAP[riskLevel] || 'normal');
  return meta.badgeClass + ' border';
}

const SAT_LIFECYCLE_STATES = [
  { id: 'PENDING', label: 'Pendiente', stepNumber: 1, description: 'Alerta generada, contacto pendiente', badgeClass: 'bg-rose-100 text-rose-950 border border-rose-300', activeClass: 'bg-rose-50 text-rose-950 border-rose-400 ring-2 ring-rose-400' },
  { id: 'IN_PROGRESS', label: 'En gestión / Contactado', stepNumber: 2, description: 'Estudiante contactado y en seguimiento activo', badgeClass: 'bg-amber-100 text-amber-950 border border-amber-300', activeClass: 'bg-amber-50 text-amber-950 border-amber-400 ring-2 ring-amber-400' },
  { id: 'AGREEMENT', label: 'Acuerdo o Derivación', stepNumber: 3, description: 'Compromiso académico o derivación asistencial firmada', badgeClass: 'bg-blue-100 text-blue-950 border border-blue-300', activeClass: 'bg-blue-50 text-blue-950 border-blue-400 ring-2 ring-blue-400' },
  { id: 'RESOLVED', label: 'Resuelta', stepNumber: 4, description: 'Caso resuelto o justificación curricular aprobada', badgeClass: 'bg-emerald-100 text-emerald-950 border border-emerald-300', activeClass: 'bg-emerald-50 text-emerald-950 border-emerald-400 ring-2 ring-emerald-400' },
];

function getSatLifecycleMeta(status) {
  const norm = String(status || '').toUpperCase();
  return SAT_LIFECYCLE_STATES.find((s) => s.id === norm) || SAT_LIFECYCLE_STATES[0];
}

function getSatTriggerFactor(student) {
  const sat = student.satEvaluation || {};
  const courses = sat.coursesDetails || student.courseAttendance || [];

  if (sat.riskLevel === 'LEVEL_2_CRITICAL') {
    const criticalCourse = courses.find((c) => {
      const pct = extractCourseAttendanceRate(c);
      const abs = Number(c.consecutiveAbsences || 0);
      const minReq = Number(c.minAttendanceRequired ?? 70);
      return !c.paedisJustified && ((pct !== null && pct < minReq) || abs >= 3 || c.missedKeySession);
    }) || courses[0];

    const rawPct = criticalCourse ? extractCourseAttendanceRate(criticalCourse) : null;
    const pct = rawPct !== null ? Math.round(rawPct * 10) / 10 : null;
    const abs = criticalCourse ? Number(criticalCourse.consecutiveAbsences || 0) : 0;
    const minReq = Number(criticalCourse?.minAttendanceRequired ?? 70);

    let triggerReason =
      (criticalCourse?.courseCode || 'Asignatura') +
      ' (' +
      (criticalCourse?.courseName || 'Ramo') +
      '): ' +
      (pct !== null ? `${pct}% de asistencia (bajo el ${minReq}% exigido).` : 'sin registros de asistencia suficientes.');
    if (abs >= 3) triggerReason += ' Acumula ' + abs + ' inasistencias consecutivas.';
    if (criticalCourse?.missedKeySession) triggerReason += ' Falta a evaluación o certamen clave institucional.';

    return {
      severity: 'CRITICAL',
      title: 'Motivo de alerta: Asistencia bajo el mínimo (riesgo de RI)',
      courseCode: criticalCourse?.courseCode || '',
      courseName: criticalCourse?.courseName || '',
      attendancePct: pct,
      description: triggerReason,
      boxClass: 'bg-rose-50 border-rose-300 text-rose-950',
      badgeClass: 'bg-rose-700 text-white',
      icon: AlertOctagon,
      iconClass: 'text-rose-700',
    };
  }

  if (sat.riskLevel === 'LEVEL_1_PREVENTIVE') {
    const prevCourse = courses.find((c) => {
      const pct = extractCourseAttendanceRate(c);
      const abs = Number(c.consecutiveAbsences || 0);
      return !c.paedisJustified && ((pct !== null && pct >= 70 && pct <= 74.9) || abs === 2);
    }) || courses[0];

    const rawPct = prevCourse ? extractCourseAttendanceRate(prevCourse) : null;
    const pct = rawPct !== null ? Math.round(rawPct * 10) / 10 : null;
    const desc =
      (prevCourse?.courseCode || 'Asignatura') +
      ' (' +
      (prevCourse?.courseName || 'Ramo') +
      '): ' +
      (pct !== null ? `${pct}% de asistencia (entre 70% y 74,9%). Conviene revisar a tiempo.` : 'inasistencias reiteradas sin porcentaje verificado.');
    return {
      severity: 'PREVENTIVE',
      title: 'Motivo de alerta: Alerta preventiva (cerca del 70%)',
      courseCode: prevCourse?.courseCode || '',
      courseName: prevCourse?.courseName || '',
      attendancePct: pct,
      description: desc,
      boxClass: 'bg-amber-50 border-amber-300 text-amber-950',
      badgeClass: 'bg-amber-500 text-slate-950',
      icon: AlertTriangle,
      iconClass: 'text-amber-700',
    };
  }

  if (sat.riskLevel === 'PAEDIS_JUSTIFIED') {
    return {
      severity: 'JUSTIFIED',
      title: 'Motivo de alerta: Respaldo PAEDIS vigente',
      courseCode: '',
      courseName: '',
      attendancePct: null,
      description: 'Inasistencias respaldadas por expediente confidencial de ajustes razonables (Ley N° 21.719).',
      boxClass: 'bg-purple-50 border-purple-300 text-purple-950',
      badgeClass: 'bg-purple-700 text-white',
      icon: HeartHandshake,
      iconClass: 'text-purple-700',
    };
  }

  const hasVerifiedCourses = courses.some((c) => extractCourseAttendanceRate(c) !== null);
  return {
    severity: 'REGULAR',
    title: hasVerifiedCourses ? 'Sin alertas activas' : 'Sin registros suficientes',
    courseCode: '',
    courseName: '',
    attendancePct: null,
    description: hasVerifiedCourses
      ? 'Todas sus asignaturas con registro tienen asistencia normal (75% o más).'
      : 'No existen sesiones de asistencia verificadas para evaluar el umbral institucional.',
    boxClass: hasVerifiedCourses
      ? 'bg-emerald-50 border-emerald-300 text-emerald-950'
      : 'bg-slate-50 border-slate-300 text-slate-800',
    badgeClass: hasVerifiedCourses ? 'bg-emerald-700 text-white' : 'bg-slate-600 text-white',
    icon: hasVerifiedCourses ? CheckCircle2 : Info,
    iconClass: hasVerifiedCourses ? 'text-emerald-700' : 'text-slate-600',
  };
}

function resolvePrimaryAlertCourse(student) {
  const sat = student.satEvaluation || {};
  const courses = sat.coursesDetails || student.courseAttendance || [];
  if (courses.length === 0) return null;
  const sorted = [...courses].sort((a, b) => {
    const pA = extractCourseAttendanceRate(a);
    const pB = extractCourseAttendanceRate(b);
    if (pA === null && pB === null) return 0;
    if (pA === null) return 1;
    if (pB === null) return -1;
    return pA - pB;
  });
  return sorted[0];
}

function getStudentInitials(fullName = '') {
  const parts = String(fullName).trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'ES';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

function clampRisk(val) {
  return Math.max(4, Math.min(95, Math.round(val)));
}

function deriveInactivityDays(student) {
  const explicitDays =
    student?.inactivityDays ??
    student?.daysWithoutActivity ??
    student?.diasSinActividad ??
    student?.satEvaluation?.inactivityDays;
  if (explicitDays !== undefined && explicitDays !== null && explicitDays !== '') {
    const parsedDays = Number(explicitDays);
    if (Number.isFinite(parsedDays) && parsedDays >= 0) {
      return Math.round(parsedDays);
    }
  }
  const lastAt = student?.lastActivityAt || student?.lastLoginAt;
  if (lastAt) {
    const parsed = Date.parse(lastAt);
    if (Number.isFinite(parsed)) {
      const diff = Math.max(0, Math.floor((Date.now() - parsed) / (1000 * 60 * 60 * 24)));
      if (diff <= 180) return diff;
    }
  }
  return null;
}

function deriveAverageGrade(student) {
  const explicitGrade =
    student?.averageGrade ??
    student?.gpa ??
    student?.promedio ??
    student?.satEvaluation?.averageGrade;
  if (explicitGrade === undefined || explicitGrade === null || explicitGrade === '') {
    return null;
  }
  const parsed = Number(explicitGrade);
  if (Number.isFinite(parsed) && parsed > 0) {
    return Number(parsed.toFixed(1));
  }
  return null;
}

function buildSignalDrivers({ pct, minRequired, streak, averageGrade, inactivityDays, paedisBacked }) {
  const drivers = [];
  if (pct !== null) {
    if (pct < minRequired) {
      drivers.push(`Tiene ${pct}% de asistencia, por debajo del ${minRequired}% mínimo para no reprobar por RI.`);
    } else if (pct < minRequired + 5) {
      drivers.push(`Tiene ${pct}% de asistencia, muy cerca del mínimo de ${minRequired}%.`);
    } else {
      drivers.push(`Tiene ${pct}% de asistencia, sobre el mínimo exigido.`);
    }
  }
  if (streak >= 3) {
    drivers.push(`Lleva ${streak} faltas seguidas.`);
  } else if (streak === 2) {
    drivers.push('Lleva 2 faltas seguidas.');
  }
  if (averageGrade !== null) {
    if (averageGrade < 4.0) {
      drivers.push(`Su promedio actual es ${averageGrade.toFixed(1)}, bajo la nota de aprobación.`);
    } else if (averageGrade < 4.7) {
      drivers.push(`Su promedio actual es ${averageGrade.toFixed(1)}; conviene reforzar contenidos.`);
    } else {
      drivers.push(`Mantiene un promedio estable (${averageGrade.toFixed(1)}).`);
    }
  }
  if (inactivityDays !== null) {
    if (inactivityDays >= 14) {
      drivers.push(`Lleva ${inactivityDays} días sin actividad registrada.`);
    } else if (inactivityDays >= 7) {
      drivers.push(`Lleva ${inactivityDays} días con baja actividad.`);
    }
  }
  if (paedisBacked) {
    drivers.push('Cuenta con respaldo PAEDIS vigente.');
  }
  return drivers;
}

function resolveSupportTierMeta({
  hasSignals,
  riskScore,
  pct,
  minRequired,
  streak,
  averageGrade,
  inactivityDays,
  paedisBacked,
}) {
  if (!hasSignals || riskScore === null) {
    return {
      tier: 'NO_DATA',
      tierNumber: 0,
      badge: 'Sin datos suficientes',
      headline: 'Aún faltan registros para evaluar',
      badgeClass: 'bg-slate-100 text-slate-800 border-slate-300',
      dotClass: 'bg-slate-500',
      stroke: '#64748B',
    };
  }
  const unbackedCritical = !paedisBacked && ((pct !== null && pct < minRequired) || streak >= 3);
  const multiFactorCritical =
    (averageGrade !== null && averageGrade < 4.0 && (pct === null || pct < minRequired + 5)) ||
    (inactivityDays !== null && inactivityDays >= 14);
  if (riskScore >= 60 || unbackedCritical || multiFactorCritical) {
    return {
      tier: 'LEVEL_3_PRIORITY',
      tierNumber: 3,
      badge: 'Nivel 3 · Prioritario',
      headline: 'Conviene contactar pronto al estudiante',
      badgeClass: 'bg-rose-50 text-rose-900 border-rose-300',
      dotClass: 'bg-rose-600',
      stroke: '#DC2626',
    };
  }
  const earlyWarning =
    (!paedisBacked && ((pct !== null && pct < minRequired + 5) || streak === 2)) ||
    (averageGrade !== null && averageGrade < 4.2) ||
    (inactivityDays !== null && inactivityDays >= 7);
  if (riskScore >= 35 || earlyWarning) {
    return {
      tier: 'LEVEL_2_EARLY_INTERVENTION',
      tierNumber: 2,
      badge: 'Nivel 2 · Seguimiento cercano',
      headline: 'Conviene conversar y definir un plan de apoyo',
      badgeClass: 'bg-amber-50 text-amber-950 border-amber-300',
      dotClass: 'bg-amber-600',
      stroke: '#D97706',
    };
  }
  if (riskScore >= 20 || streak === 1 || paedisBacked || (averageGrade !== null && averageGrade < 4.7)) {
    return {
      tier: 'LEVEL_1_PREVENTIVE',
      tierNumber: 1,
      badge: 'Nivel 1 · Preventivo',
      headline: paedisBacked ? 'Mantener acompañamiento PAEDIS' : 'Conviene hacer un seguimiento preventivo',
      badgeClass: 'bg-sky-50 text-[#002B49] border-sky-300',
      dotClass: 'bg-sky-600',
      stroke: '#0284C7',
    };
  }
  return {
    tier: 'NONE',
    tierNumber: 0,
    badge: 'Estable',
    headline: 'Asistencia y actividad dentro de lo esperado',
    badgeClass: 'bg-emerald-50 text-emerald-900 border-emerald-300',
    dotClass: 'bg-emerald-600',
    stroke: '#059669',
  };
}

function computeDropoutRiskModel({ student, course, extraAttended, extraMissed, interventions }) {
  const sat = student?.satEvaluation || {};
  const riskLevel = sat.riskLevel || 'NONE';
  const minRequired = Number(course?.minAttendanceRequired ?? 70);
  const rawTotal = course?.completedSessions ?? course?.totalSessions ?? 0;
  const baseTotal = Math.max(0, Number(rawTotal) || 0);
  const rawPct = course ? extractCourseAttendanceRate(course) : null;
  const basePct = rawPct !== null ? Math.round(rawPct * 10) / 10 : null;
  const hasExplicitAttended =
    course?.attendedSessions !== undefined &&
    course?.attendedSessions !== null &&
    course?.attendedSessions !== '' &&
    Number.isFinite(Number(course.attendedSessions));
  const baseAttended =
    baseTotal > 0 && hasExplicitAttended
      ? Math.max(0, Math.min(baseTotal, Number(course.attendedSessions)))
      : baseTotal > 0 && basePct !== null
        ? Math.round((basePct / 100) * baseTotal)
        : null;
  const consecutiveAbsences = Math.max(0, Number(course?.consecutiveAbsences ?? 0));
  const inactivityDays = deriveInactivityDays(student);
  const averageGrade = deriveAverageGrade(student);
  const isPaedisBacked = Boolean(
    course?.paedisJustified || riskLevel === 'PAEDIS_JUSTIFIED' || student?.isPaedis
  );
  const hasVerifiedAttendance = basePct !== null;
  const hasSufficientSignals =
    hasVerifiedAttendance || averageGrade !== null || inactivityDays !== null || consecutiveAbsences > 0;

  // Modelo fundamentado en Tinto (integración académica/social), Bean (factores psicosociales) y alertas en 3 niveles
  const scoreFromSignals = (pct, streak, days, grade, paedis) => {
    let score = 0;
    if (pct !== null) {
      if (pct < minRequired) {
        score += 34 + Math.min(24, (minRequired - pct) * 1.8);
      } else if (pct < minRequired + 5) {
        score += 22 + (minRequired + 5 - pct) * 2.2;
      } else {
        score += Math.max(6, 20 - (pct - (minRequired + 5)) * 0.5);
      }
    }

    if (streak >= 3) score += 12;
    else if (streak === 2) score += 7;
    else if (streak === 1) score += 3;

    if (days !== null) {
      score += Math.min(14, Math.round(days * 0.9));
    }

    if (grade !== null) {
      if (grade < 4.0) score += 11;
      else if (grade < 4.5) score += 5;
    }

    if (paedis) score -= 10;
    return clampRisk(score);
  };

  const baselineRisk = hasSufficientSignals
    ? scoreFromSignals(
        basePct,
        consecutiveAbsences,
        inactivityDays,
        averageGrade,
        Boolean(course?.paedisJustified || riskLevel === 'PAEDIS_JUSTIFIED')
      )
    : null;

  // Proyección hipotética con participación futura simulada e intervenciones institucionales
  const hasProjectedActivity = extraAttended > 0 || extraMissed > 0;
  const hasBaseSessionCounts = baseTotal > 0 && baseAttended !== null;
  const projTotal = hasBaseSessionCounts
    ? baseTotal + extraAttended + extraMissed
    : hasProjectedActivity
      ? extraAttended + extraMissed
      : 0;
  const projAttended = hasBaseSessionCounts
    ? baseAttended + extraAttended
    : hasProjectedActivity
      ? extraAttended
      : 0;
  const projectedAttendancePct = !hasProjectedActivity
    ? basePct
    : projTotal > 0 && (hasBaseSessionCounts || !hasVerifiedAttendance)
      ? Math.round((projAttended / projTotal) * 1000) / 10
      : basePct;

  const projectedStreak =
    extraMissed > 0
      ? consecutiveAbsences + extraMissed
      : Math.max(0, consecutiveAbsences - extraAttended);

  const hasInactivityAdjustment =
    extraAttended > 0 || extraMissed > 0 || Boolean(interventions.contact);
  const projectedInactivity =
    inactivityDays !== null
      ? hasInactivityAdjustment
        ? Math.max(0, inactivityDays - (interventions.contact ? 7 : 0) - extraAttended * 2 + extraMissed * 2)
        : inactivityDays
      : null;

  const activeInterventionCount =
    (interventions.contact ? 1 : 0) +
    (interventions.tutoring ? 1 : 0) +
    (interventions.paedisSupport ? 1 : 0);

  const canComputeProjection = hasSufficientSignals || hasProjectedActivity;
  const isHypotheticalWithoutBaseline = !hasVerifiedAttendance && hasProjectedActivity;

  let projectedRisk = null;
  if (canComputeProjection) {
    let projectedScore = scoreFromSignals(
      projectedAttendancePct,
      projectedStreak,
      projectedInactivity,
      averageGrade,
      Boolean(course?.paedisJustified || riskLevel === 'PAEDIS_JUSTIFIED')
    );

    if (interventions.contact) projectedScore -= 10;
    if (interventions.tutoring) projectedScore -= 12;
    if (interventions.paedisSupport) projectedScore -= 11;
    if (activeInterventionCount >= 2) projectedScore -= 3;
    projectedRisk = clampRisk(projectedScore);
  }

  const deltaPts = baselineRisk !== null && projectedRisk !== null ? projectedRisk - baselineRisk : null;

  const baselineMeta = resolveSupportTierMeta({
    hasSignals: hasSufficientSignals,
    riskScore: baselineRisk,
    pct: basePct,
    minRequired,
    streak: consecutiveAbsences,
    averageGrade,
    inactivityDays,
    paedisBacked: Boolean(course?.paedisJustified || riskLevel === 'PAEDIS_JUSTIFIED'),
  });

  const projectedMeta = resolveSupportTierMeta({
    hasSignals: canComputeProjection,
    riskScore: projectedRisk,
    pct: projectedAttendancePct,
    minRequired,
    streak: projectedStreak,
    averageGrade,
    inactivityDays: projectedInactivity,
    paedisBacked: Boolean(course?.paedisJustified || riskLevel === 'PAEDIS_JUSTIFIED' || interventions.paedisSupport),
  });

  const baselineDrivers = buildSignalDrivers({
    pct: basePct,
    minRequired,
    streak: consecutiveAbsences,
    averageGrade,
    inactivityDays,
    paedisBacked: Boolean(course?.paedisJustified || riskLevel === 'PAEDIS_JUSTIFIED'),
  });

  const projectedReasons = [];
  if (extraAttended > 0 && projectedAttendancePct !== null) {
    projectedReasons.push(
      basePct !== null
        ? `Sumar ${extraAttended} ${extraAttended === 1 ? 'clase asistida' : 'clases asistidas'} sube la asistencia de ${basePct}% a ${projectedAttendancePct}%.`
        : `Con ${extraAttended} ${extraAttended === 1 ? 'clase simulada' : 'clases simuladas'}, la asistencia proyectada llega a ${projectedAttendancePct}%.`
    );
  }
  if (extraMissed > 0 && projectedAttendancePct !== null) {
    projectedReasons.push(
      basePct !== null
        ? `Sumar ${extraMissed} ${extraMissed === 1 ? 'falta' : 'faltas'} baja la asistencia a ${projectedAttendancePct}% y alarga las ausencias seguidas.`
        : `Sumar ${extraMissed} ${extraMissed === 1 ? 'falta' : 'faltas'} aumenta las ausencias seguidas.`
    );
  }
  if (interventions.contact) {
    projectedReasons.push('Conversar con el estudiante ayuda a detectar a tiempo qué le está dificultando asistir.');
  }
  if (interventions.tutoring) {
    projectedReasons.push('La tutoría ayuda a reforzar contenidos y retomar el ritmo en la asignatura.');
  }
  if (interventions.paedisSupport) {
    projectedReasons.push('PAEDIS y Bienestar permiten activar orientación o ajustes razonables.');
  }
  if (projectedReasons.length === 0 && hasSufficientSignals) {
    projectedReasons.push('Todavía no hay cambios aplicados. Suma clases o activa un apoyo en el paso 2 para ver cómo cambia el resultado.');
  }

  const projectedDiagnostic =
    projectedRisk === null
      ? {
          title: 'Faltan datos para proyectar',
          body: 'Este estudiante aún no tiene registros de asistencia, promedio ni actividad. Suma clases en el paso 2 para simular un escenario.',
          boxClass: 'bg-slate-50 border-slate-300 text-slate-900',
          iconClass: 'text-slate-700',
        }
      : isHypotheticalWithoutBaseline
        ? {
            title: 'Prueba sin registros previos',
            body: 'No había asistencia registrada antes; este cálculo refleja solo los valores ingresados en el paso 2.',
            boxClass: 'bg-sky-50 border-sky-300 text-sky-950',
            iconClass: 'text-sky-800',
          }
        : projectedMeta.tierNumber >= 3
          ? {
              title: 'Sigue en nivel prioritario',
              body: 'Con estos valores el riesgo se mantiene alto. Conviene agendar un contacto directo hoy y sumar apoyo.',
              boxClass: 'bg-rose-50 border-rose-300 text-rose-950',
              iconClass: 'text-rose-800',
            }
          : projectedMeta.tierNumber >= 2
            ? {
                title: 'Baja a seguimiento cercano',
                body:
                  projectedAttendancePct !== null && projectedAttendancePct < minRequired
                    ? `Las medidas ayudan, aunque la asistencia proyectada (${projectedAttendancePct}%) todavía queda bajo el ${minRequired}% mínimo.`
                    : 'El riesgo baja a un nivel manejable. Conviene confirmar acuerdos con el estudiante esta semana.',
                boxClass: 'bg-amber-50 border-amber-300 text-amber-950',
                iconClass: 'text-amber-800',
              }
            : {
                title: 'El escenario mejora la continuidad',
                body: 'La asistencia proyectada y los apoyos reducen las alertas. Guarda una observación o agenda seguimiento para dejar registro.',
                boxClass: 'bg-emerald-50 border-emerald-300 text-emerald-950',
                iconClass: 'text-emerald-800',
              };

  const firstName = String(student?.fullName || student?.nombre || 'el estudiante').trim().split(/\s+/)[0];
  let suggestedNextStep = `Revisa los antecedentes de ${firstName} antes de definir una acción.`;
  if (projectedMeta.tierNumber >= 3 && !interventions.contact) {
    suggestedNextStep = `Conviene contactar pronto a ${firstName} y agendar una entrevista para acordar un plan de apoyo.`;
  } else if (projectedMeta.tierNumber >= 3 && interventions.contact) {
    suggestedNextStep = `Agenda seguimiento dentro de 24 a 48 h con ${firstName} y activa tutoría o apoyo PAEDIS y Bienestar.`;
  } else if (projectedMeta.tierNumber === 2) {
    suggestedNextStep = `Acuerda con ${firstName} una meta sobre el ${minRequired}% de asistencia y deja el seguimiento agendado.`;
  } else if (projectedRisk !== null) {
    suggestedNextStep = `Registra una observación con los acuerdos de ${firstName} para mantener seguimiento preventivo.`;
  }

  return {
    baseTotal,
    baseAttended,
    basePct,
    minRequired,
    consecutiveAbsences,
    inactivityDays,
    averageGrade,
    isPaedisBacked,
    hasVerifiedAttendance,
    hasSufficientSignals,
    isHypotheticalWithoutBaseline,
    baselineRisk,
    projectedRisk,
    deltaPts,
    projectedAttendancePct,
    projAttended,
    projTotal,
    activeInterventionCount,
    baselineMeta,
    projectedMeta,
    baselineDrivers,
    projectedReasons,
    projectedDiagnostic,
    suggestedNextStep,
  };
}

function SatDropoutRiskSimulator({
  student,
  course,
  students = [],
  selectedUserId,
  selectedCourseCode,
  onSelectStudent,
  onSelectCourse,
  onRegisterObservation,
  onScheduleFollowup,
  getVoiceProps,
  announce,
}) {
  const [mobileStep, setMobileStep] = useState(1);
  const [extraAttended, setExtraAttended] = useState(0);
  const [extraMissed, setExtraMissed] = useState(0);
  const [interventions, setInterventions] = useState({
    contact: false,
    tutoring: false,
    paedisSupport: false,
  });

  useEffect(() => {
    setMobileStep(1);
    setExtraAttended(0);
    setExtraMissed(0);
    setInterventions({ contact: false, tutoring: false, paedisSupport: false });
  }, [selectedUserId, selectedCourseCode]);

  const model = useMemo(
    () =>
      computeDropoutRiskModel({
        student,
        course,
        extraAttended,
        extraMissed,
        interventions,
      }),
    [student, course, extraAttended, extraMissed, interventions]
  );

  const studentName = student?.fullName || student?.nombre || 'Sin estudiante seleccionado';
  const studentCareer = student?.career || 'Carrera sin asignar';
  const studentCourses = student?.courseAttendance || [];
  const hasScenarioChanges =
    extraAttended > 0 ||
    extraMissed > 0 ||
    interventions.contact ||
    interventions.tutoring ||
    interventions.paedisSupport;

  const handleResetScenario = () => {
    setExtraAttended(0);
    setExtraMissed(0);
    setInterventions({ contact: false, tutoring: false, paedisSupport: false });
    announce('Escenario de simulación restablecido.', 'polite');
  };

  const toggleIntervention = (key, label) => {
    setInterventions((prev) => {
      const nextVal = !prev[key];
      announce(`${label} ${nextVal ? 'activada' : 'desactivada'} en simulación.`, 'polite');
      return { ...prev, [key]: nextVal };
    });
  };

  const baseLabel = model.baselineRisk !== null ? `${model.baselineRisk}/100` : 'S/D';
  const projLabel = model.projectedRisk !== null ? `${model.projectedRisk}/100` : 'S/D';
  const deltaLabel =
    model.deltaPts === null
      ? 'sin variación comparable'
      : model.deltaPts > 0
        ? `+${model.deltaPts} pts`
        : `${model.deltaPts} pts`;

  const scenarioSummaryNote = [
    `[ESCENARIO SIMULADO ORIENTATIVO] Seguimiento SAT (${course?.courseCode || 'SAT'}):`,
    `Nivel actual ${model.baselineMeta.badge} (${baseLabel}) -> Proyectado ${model.projectedMeta.badge} (${projLabel}, ${deltaLabel}).`,
    `Participación simulada: +${extraAttended} asistencias, +${extraMissed} faltas.`,
    `Apoyos considerados: ${
      [
        interventions.contact && 'Contacto y entrevista',
        interventions.tutoring && 'Tutoría académica',
        interventions.paedisSupport && 'Apoyo PAEDIS y Bienestar',
      ]
        .filter(Boolean)
        .join(', ') || 'Ninguno seleccionado'
    }.`,
  ].join(' ');

  const radius = 46;
  const circumference = 2 * Math.PI * radius;
  const dashOffset =
    model.baselineRisk !== null ? circumference * (1 - model.baselineRisk / 100) : circumference;

  const interventionOptions = [
    {
      key: 'contact',
      title: 'Contacto y entrevista',
      desc: 'Conversar con el estudiante para conocer qué dificultades tiene y acordar próximos pasos.',
      Icon: MessageSquare,
    },
    {
      key: 'tutoring',
      title: 'Tutoría académica',
      desc: 'Reforzar contenidos y estudio en las asignaturas más complejas.',
      Icon: BookOpen,
    },
    {
      key: 'paedisSupport',
      title: 'Apoyo PAEDIS y Bienestar',
      desc: 'Orientación psicosocial o activación de ajustes razonables.',
      Icon: HeartHandshake,
    },
  ];

  const projectedProgressPct =
    model.projectedAttendancePct !== null
      ? Math.min(100, Math.max(0, model.projectedAttendancePct))
      : 0;
  const projectedBarColor =
    model.projectedAttendancePct === null
      ? 'bg-slate-400'
      : model.projectedAttendancePct < model.minRequired
        ? 'bg-rose-600'
        : model.projectedAttendancePct < model.minRequired + 5
          ? 'bg-amber-500'
          : 'bg-emerald-600';

  return (
    <section
      id="sat-simulator-section"
      aria-labelledby="sat-simulator-title"
      className="bg-white rounded-2xl border-2 border-[#BFD5EA] shadow-sm overflow-hidden"
    >
      {/* 1. Encabezado superior del simulador */}
      <div className="p-5 sm:p-6 bg-gradient-to-r from-[#F8FBFF] via-white to-[#F8FBFF] border-b border-slate-300">
        <div className="space-y-1.5 min-w-0">
          <span className="inline-flex items-center gap-1.5 text-xs font-bold tracking-wide text-[#002B49]">
            <TrendingUp className="w-4 h-4 text-[#002B49] shrink-0" aria-hidden="true" />
            <span>Sistema de Alerta Temprana (SAT)</span>
          </span>
          <h3 id="sat-simulator-title" className="text-xl sm:text-2xl font-extrabold tracking-tight text-[#001B2E]">
            Planificador de acompañamiento estudiantil
          </h3>
          <p className="text-xs sm:text-sm text-slate-700 max-w-3xl leading-relaxed">
            Revisa la situación actual del estudiante, prueba apoyos posibles y agenda seguimiento con aviso por correo. Los cambios aquí no modifican notas ni asistencia oficial.
          </p>
        </div>
      </div>

      {/* 2. Selector limpio de estudiante y asignatura */}
      <div className="px-4 sm:px-6 py-4 bg-[#F4F8FC] border-b-2 border-slate-300 flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div className="flex flex-col sm:flex-row sm:items-center gap-4 sm:gap-6 min-w-0">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className="w-11 h-11 rounded-full bg-[#002B49] text-[#FFB800] font-extrabold text-sm flex items-center justify-center shrink-0"
              aria-hidden="true"
            >
              {getStudentInitials(studentName)}
            </div>
            <div className="min-w-0">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-700 block">
                Estudiante seleccionado
              </span>
              <span className="font-bold text-sm sm:text-base text-[#001B2E] block truncate">{studentName}</span>
              <span className="text-xs text-slate-700 block truncate">{studentCareer}</span>
            </div>
          </div>

          <div className="sm:border-l sm:border-slate-300 sm:pl-6 min-w-0">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-700 block">
              Asignatura analizada
            </span>
            <span className="font-bold text-sm text-[#001B2E] block truncate">
              {course?.courseName || 'Asistencia general'}
            </span>
            <span className="text-xs text-slate-700 block truncate">
              {course
                ? `${course.courseCode}${course.section ? ` · Sec. ${course.section}` : ''} · ${
                    model.basePct !== null ? `${model.basePct}% asistencia` : 'sin registros'
                  }`
                : 'Sin asignaturas inscritas'}
            </span>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2.5 shrink-0 w-full xl:w-auto">
          <label htmlFor="sat-dropout-student-select" className="sr-only">
            Cambiar estudiante en simulación
          </label>
          <select
            id="sat-dropout-student-select"
            value={selectedUserId || ''}
            onChange={(e) => onSelectStudent && onSelectStudent(e.target.value)}
            {...getVoiceProps('Cambiar estudiante en el simulador de riesgo')}
            className="w-full sm:w-auto min-h-[44px] px-3.5 py-2 bg-white border border-slate-400 rounded-xl text-xs sm:text-sm font-semibold text-[#001B2E] cursor-pointer focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand-gold"
          >
            <option value="" disabled>
              Elegir estudiante
            </option>
            {students.map((stu) => (
              <option key={stu.id || stu._id} value={stu.id || stu._id}>
                {stu.fullName || stu.nombre}
              </option>
            ))}
          </select>

          {studentCourses.length > 1 && (
            <>
              <label htmlFor="sat-dropout-course-select" className="sr-only">
                Cambiar asignatura del estudiante
              </label>
              <select
                id="sat-dropout-course-select"
                value={selectedCourseCode || ''}
                onChange={(e) => onSelectCourse && onSelectCourse(e.target.value)}
                {...getVoiceProps('Cambiar asignatura analizada en el simulador')}
                className="w-full sm:w-auto sm:max-w-[220px] min-h-[44px] px-3.5 py-2 bg-white border border-slate-400 rounded-xl text-xs sm:text-sm font-semibold text-[#001B2E] cursor-pointer focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand-gold"
              >
                {studentCourses.map((c) => {
                  const rate = extractCourseAttendanceRate(c);
                  return (
                    <option key={c.courseCode} value={c.courseCode}>
                      {c.courseCode} ({rate !== null ? `${rate}%` : 'Sin datos'})
                    </option>
                  );
                })}
              </select>
            </>
          )}
        </div>
      </div>

      {/* Navegación por pasos desplegables solo en móvil (< lg) */}
      <div className="lg:hidden px-4 py-3 bg-white border-b-2 border-slate-300">
        <div role="tablist" aria-label="Pasos del planificador SAT" className="grid grid-cols-3 gap-2">
          {[
            { step: 1, label: '1. Actual', voice: 'Ver paso 1: situación actual' },
            { step: 2, label: '2. Simular', voice: 'Ver paso 2: simular acompañamiento' },
            { step: 3, label: '3. Resultado', voice: 'Ver paso 3: resultado proyectado y acciones' },
          ].map(({ step, label, voice }) => {
            const isActiveStep = mobileStep === step;
            return (
              <button
                key={step}
                id={`sat-step-tab-${step}`}
                type="button"
                role="tab"
                aria-selected={isActiveStep}
                aria-controls={`sat-step-panel-${step}`}
                onClick={() => {
                  setMobileStep(step);
                  announce(`Paso ${label} seleccionado.`, 'polite');
                }}
                {...getVoiceProps(voice)}
                className={`min-h-[44px] px-2.5 py-2 rounded-xl border text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors motion-reduce:transition-none cursor-pointer focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand-gold ${
                  isActiveStep
                    ? 'bg-[#002B49] text-white border-[#002B49] shadow-xs'
                    : 'bg-slate-50 text-[#001B2E] border-slate-300 hover:bg-slate-100'
                }`}
              >
                <span className="truncate">{label}</span>
                {step === 2 && hasScenarioChanges && (
                  <span
                    className={`w-2 h-2 rounded-full shrink-0 ${isActiveStep ? 'bg-[#FFB800]' : 'bg-[#002B49]'}`}
                    aria-hidden="true"
                  />
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* 3. Flujo guiado en 3 pasos claros */}
      <div className="p-4 sm:p-5 bg-[#EEF3F8] grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* PASO 1: Situación actual (solo lectura) */}
        <div
          id="sat-step-panel-1"
          aria-labelledby="sat-step-tab-1"
          className={`lg:col-span-4 bg-white rounded-2xl border-2 border-slate-300 shadow-xs p-5 sm:p-6 flex-col justify-between gap-5 min-w-0 ${
            mobileStep === 1 ? 'flex' : 'hidden lg:flex'
          }`}
        >
          <div className="space-y-4">
            <div className="flex items-start gap-3">
              <span
                className="w-7 h-7 rounded-full bg-[#002B49] text-white text-xs font-extrabold flex items-center justify-center shrink-0 mt-0.5"
                aria-hidden="true"
              >
                1
              </span>
              <div className="min-w-0">
                <h4 className="text-base sm:text-lg font-extrabold text-[#001B2E]">
                  1. Situación actual
                </h4>
                <p className="text-xs text-slate-700 mt-0.5">
                  Según registros actuales de asistencia y actividad
                </p>
              </div>
            </div>

            <div className="p-4 rounded-xl border border-slate-300 bg-slate-50 flex flex-wrap sm:flex-nowrap items-center gap-4">
              <div className="relative w-24 h-24 shrink-0">
                <svg viewBox="0 0 120 120" className="w-full h-full -rotate-90" aria-hidden="true">
                  <circle cx="60" cy="60" r={radius} fill="none" stroke="#CBD5E1" strokeWidth="10" />
                  <circle
                    cx="60"
                    cy="60"
                    r={radius}
                    fill="none"
                    stroke={model.baselineMeta.stroke}
                    strokeWidth="10"
                    strokeLinecap="round"
                    strokeDasharray={circumference}
                    strokeDashoffset={dashOffset}
                    className="transition-all duration-300 motion-reduce:transition-none"
                  />
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                  <span className="text-xl font-extrabold text-[#001B2E] tabular-nums leading-none">
                    {model.baselineRisk !== null ? model.baselineRisk : 'S/D'}
                  </span>
                  <span className="text-[11px] font-semibold text-slate-700 mt-1">
                    {model.baselineRisk !== null ? 'de 100' : 'sin datos'}
                  </span>
                </div>
              </div>

              <div className="space-y-1.5 min-w-0 flex-1">
                <span
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold border ${model.baselineMeta.badgeClass}`}
                >
                  <span className={`w-2 h-2 rounded-full shrink-0 ${model.baselineMeta.dotClass}`} aria-hidden="true" />
                  <span>{model.baselineMeta.badge}</span>
                </span>
                <p className="text-sm font-bold text-[#001B2E] leading-snug">
                  {model.baselineMeta.headline}
                </p>
              </div>
            </div>

            {/* Señales clave en lenguaje simple */}
            <div className="grid grid-cols-2 gap-2.5">
              <div className="p-3 rounded-xl border border-slate-300 bg-white space-y-0.5 min-w-0">
                <span className="text-xs font-semibold text-slate-700 block">Asistencia</span>
                <span className="text-base sm:text-lg font-extrabold text-[#001B2E] tabular-nums block">
                  {model.basePct !== null ? `${model.basePct}%` : 'Sin datos'}
                </span>
                <span className="text-xs text-slate-700 block truncate">
                  {model.baseTotal > 0 && model.baseAttended !== null ? `${model.baseAttended} de ${model.baseTotal} clases` : 'Sin clases registradas'}
                </span>
              </div>

              <div className="p-3 rounded-xl border border-slate-300 bg-white space-y-0.5 min-w-0">
                <span className="text-xs font-semibold text-slate-700 block">Faltas seguidas</span>
                <span className="text-base sm:text-lg font-extrabold text-[#001B2E] tabular-nums block">
                  {model.consecutiveAbsences}
                </span>
                <span className="text-xs text-slate-700 block truncate">
                  {model.consecutiveAbsences >= 3 ? 'Varias seguidas' : model.consecutiveAbsences === 2 ? 'Dos seguidas' : 'Sin faltas seguidas'}
                </span>
              </div>

              <div className="p-3 rounded-xl border border-slate-300 bg-white space-y-0.5 min-w-0">
                <span className="text-xs font-semibold text-slate-700 block">Promedio</span>
                <span className="text-base sm:text-lg font-extrabold text-[#001B2E] tabular-nums block">
                  {model.averageGrade !== null ? model.averageGrade.toFixed(1) : 'No informado'}
                </span>
                <span className="text-xs text-slate-700 block truncate">
                  {model.averageGrade !== null ? 'Rendimiento actual' : 'Sin nota registrada'}
                </span>
              </div>

              <div className="p-3 rounded-xl border border-slate-300 bg-white space-y-0.5 min-w-0">
                <span className="text-xs font-semibold text-slate-700 block">Actividad / PAEDIS</span>
                <span className="text-base sm:text-lg font-extrabold text-[#001B2E] tabular-nums block truncate">
                  {model.inactivityDays !== null ? `${model.inactivityDays} días` : model.isPaedisBacked ? 'PAEDIS activo' : 'Sin alertas'}
                </span>
                <span className="text-xs text-slate-700 block truncate">
                  {model.isPaedisBacked ? 'Con respaldo vigente' : model.inactivityDays !== null ? 'Sin actividad reciente' : 'Al día'}
                </span>
              </div>
            </div>

            {model.baselineDrivers.length > 0 && (
              <div className="pt-3 border-t border-slate-200 space-y-1.5">
                <span className="text-xs font-bold text-[#001B2E] block">Por qué está en este nivel</span>
                {model.baselineDrivers.length === 1 ? (
                  <p className="text-xs text-slate-800 leading-relaxed">{model.baselineDrivers[0]}</p>
                ) : (
                  <ul className="space-y-1 text-xs text-slate-800 list-disc pl-4">
                    {model.baselineDrivers.slice(0, 3).map((driver) => (
                      <li key={driver}>{driver}</li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </div>

          <div className="space-y-3">
            <p className="pt-3 border-t border-slate-200 text-xs text-slate-700 leading-relaxed">
              Esta vista es solo informativa: las pruebas no cambian las notas ni la asistencia real.
            </p>

            <button
              type="button"
              onClick={() => {
                setMobileStep(2);
                announce('Paso 2: Simular acompañamiento.', 'polite');
              }}
              {...getVoiceProps('Continuar al paso 2 para simular acompañamiento')}
              className="lg:hidden w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-[#002B49] hover:bg-[#001B2E] text-white font-bold text-sm inline-flex items-center justify-center gap-2 transition-colors motion-reduce:transition-none cursor-pointer focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand-gold"
            >
              <span>Continuar a 2. Simular</span>
              <ChevronRight className="w-4 h-4 shrink-0" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* PASO 2: Simular acompañamiento */}
        <div
          id="sat-step-panel-2"
          aria-labelledby="sat-step-tab-2"
          className={`lg:col-span-4 bg-white rounded-2xl border-2 border-slate-300 shadow-xs p-5 sm:p-6 flex-col justify-between gap-5 min-w-0 ${
            mobileStep === 2 ? 'flex' : 'hidden lg:flex'
          }`}
        >
          <div className="space-y-4">
            <div className="flex items-start gap-3">
              <span
                className="w-7 h-7 rounded-full bg-[#002B49] text-white text-xs font-extrabold flex items-center justify-center shrink-0 mt-0.5"
                aria-hidden="true"
              >
                2
              </span>
              <div className="min-w-0">
                <h4 className="text-base sm:text-lg font-extrabold text-[#001B2E]">
                  2. Simular acompañamiento
                </h4>
                <p className="text-xs text-slate-700 mt-0.5">
                  Prueba asistencias futuras y apoyos disponibles
                </p>
              </div>
            </div>

            <div className="space-y-2.5">
              <div>
                <span className="text-xs sm:text-sm font-bold text-[#001B2E] block">
                  ¿Cómo evolucionaría su asistencia?
                </span>
                <span className="text-xs text-slate-700 block">
                  Ajusta cuántas clases futuras asiste o falta para ver si supera el {model.minRequired}% exigido.
                </span>
              </div>

              <div className="flex items-center justify-between gap-2 p-2 rounded-xl border border-slate-300 bg-white">
                <button
                  type="button"
                  onClick={() => setExtraAttended((prev) => Math.max(0, prev - 1))}
                  disabled={extraAttended <= 0}
                  aria-label="Disminuir clases a las que asiste"
                  className="min-w-[44px] min-h-[44px] rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 text-[#001B2E] inline-flex items-center justify-center shrink-0 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand-gold"
                >
                  <Minus className="w-4 h-4 shrink-0" aria-hidden="true" />
                </button>
                <div className="flex-1 min-w-0 px-2 flex items-center justify-between gap-2">
                  <span className="text-xs sm:text-sm font-semibold text-[#001B2E] inline-flex items-center gap-1.5 min-w-0 truncate">
                    <Check className="w-4 h-4 text-emerald-700 shrink-0" aria-hidden="true" />
                    <span className="truncate">Clases a las que asiste</span>
                  </span>
                  <span className="font-mono font-extrabold text-base text-[#001B2E] tabular-nums shrink-0">
                    +{extraAttended}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setExtraAttended((prev) => Math.min(20, prev + 1))}
                  aria-label="Aumentar clases a las que asiste"
                  className="min-w-[44px] min-h-[44px] rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 text-[#001B2E] inline-flex items-center justify-center shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand-gold"
                >
                  <Plus className="w-4 h-4 shrink-0" aria-hidden="true" />
                </button>
              </div>

              <div className="flex items-center justify-between gap-2 p-2 rounded-xl border border-slate-300 bg-white">
                <button
                  type="button"
                  onClick={() => setExtraMissed((prev) => Math.max(0, prev - 1))}
                  disabled={extraMissed <= 0}
                  aria-label="Disminuir clases a las que falta"
                  className="min-w-[44px] min-h-[44px] rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 text-[#001B2E] inline-flex items-center justify-center shrink-0 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand-gold"
                >
                  <Minus className="w-4 h-4 shrink-0" aria-hidden="true" />
                </button>
                <div className="flex-1 min-w-0 px-2 flex items-center justify-between gap-2">
                  <span className="text-xs sm:text-sm font-semibold text-[#001B2E] inline-flex items-center gap-1.5 min-w-0 truncate">
                    <X className="w-4 h-4 text-rose-700 shrink-0" aria-hidden="true" />
                    <span className="truncate">Clases a las que falta</span>
                  </span>
                  <span className="font-mono font-extrabold text-base text-[#001B2E] tabular-nums shrink-0">
                    +{extraMissed}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setExtraMissed((prev) => Math.min(20, prev + 1))}
                  aria-label="Aumentar clases a las que falta"
                  className="min-w-[44px] min-h-[44px] rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 text-[#001B2E] inline-flex items-center justify-center shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand-gold"
                >
                  <Plus className="w-4 h-4 shrink-0" aria-hidden="true" />
                </button>
              </div>
            </div>

            <div className="space-y-2.5 pt-1">
              <span className="text-xs sm:text-sm font-bold text-[#001B2E] block">
                ¿Qué apoyos institucionales activaremos?
              </span>
              {interventionOptions.map(({ key, title, desc, Icon }) => {
                const isActive = interventions[key];
                return (
                  <button
                    key={key}
                    type="button"
                    aria-pressed={isActive}
                    onClick={() => toggleIntervention(key, title)}
                    {...getVoiceProps(`${title}. ${desc}`)}
                    className={`w-full min-h-[56px] px-3.5 py-2.5 rounded-xl border text-left flex items-center justify-between gap-3 transition-colors motion-reduce:transition-none cursor-pointer focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand-gold ${
                      isActive
                        ? 'bg-[#EAF2FA] border-[#002B49] ring-1 ring-[#002B49]'
                        : 'bg-white border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                          isActive
                            ? 'bg-[#002B49] text-[#FFB800]'
                            : 'bg-slate-100 text-[#002B49]'
                        }`}
                        aria-hidden="true"
                      >
                        <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                      </div>
                      <div className="min-w-0">
                        <span className="text-xs sm:text-sm font-bold text-[#001B2E] block truncate">{title}</span>
                        <span className="text-xs text-slate-700 block leading-snug">{desc}</span>
                      </div>
                    </div>
                    <span
                      className={`w-6 h-6 rounded-full border flex items-center justify-center shrink-0 ${
                        isActive
                          ? 'bg-[#002B49] border-[#002B49] text-white'
                          : 'bg-white border-slate-400 text-transparent'
                      }`}
                      aria-hidden="true"
                    >
                      <Check className="w-3.5 h-3.5 shrink-0" />
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-2.5">
            <button
              type="button"
              onClick={handleResetScenario}
              disabled={!hasScenarioChanges}
              {...getVoiceProps('Restablecer escenario de simulación')}
              className="w-full min-h-[44px] px-3 py-2 text-xs sm:text-sm font-bold text-[#002B49] border border-slate-300 bg-slate-50 hover:bg-slate-100 inline-flex items-center justify-center gap-1.5 rounded-xl cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand-gold"
            >
              <RotateCcw className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Restablecer escenario</span>
            </button>

            <div className="lg:hidden grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  setMobileStep(1);
                  announce('Volviendo al paso 1: situación actual.', 'polite');
                }}
                {...getVoiceProps('Volver al paso 1: situación actual')}
                className="min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-[#001B2E] font-bold text-xs inline-flex items-center justify-center transition-colors motion-reduce:transition-none cursor-pointer focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand-gold"
              >
                <span>1. Actual</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileStep(3);
                  announce('Paso 3: Resultado proyectado y acciones.', 'polite');
                }}
                {...getVoiceProps('Continuar al paso 3: resultado proyectado y acciones')}
                className="min-h-[44px] px-3 py-2 rounded-xl bg-[#002B49] hover:bg-[#001B2E] text-white font-bold text-xs inline-flex items-center justify-center gap-1 transition-colors motion-reduce:transition-none cursor-pointer focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand-gold"
              >
                <span>3. Resultado</span>
                <ChevronRight className="w-4 h-4 shrink-0" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>

        {/* PASO 3: Resultado proyectado y acciones */}
        <div
          id="sat-step-panel-3"
          aria-labelledby="sat-step-tab-3"
          className={`lg:col-span-4 bg-white rounded-2xl border-2 border-[#94B3D1] shadow-xs p-5 sm:p-6 flex-col justify-between gap-5 min-w-0 ${
            mobileStep === 3 ? 'flex' : 'hidden lg:flex'
          }`}
        >
          <div className="space-y-4">
            <div className="flex items-start gap-3">
              <span
                className="w-7 h-7 rounded-full bg-[#002B49] text-white text-xs font-extrabold flex items-center justify-center shrink-0 mt-0.5"
                aria-hidden="true"
              >
                3
              </span>
              <div className="min-w-0">
                <h4 className="text-base sm:text-lg font-extrabold text-[#001B2E]">
                  3. Resultado proyectado y acciones
                </h4>
                <p className="text-xs text-slate-700 mt-0.5">
                  Estimación según los cambios del paso 2
                </p>
              </div>
            </div>

            <div className="p-4 rounded-xl border border-slate-300 bg-slate-50 space-y-3">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span
                  className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold border ${model.projectedMeta.badgeClass}`}
                >
                  <span className={`w-2 h-2 rounded-full shrink-0 ${model.projectedMeta.dotClass}`} aria-hidden="true" />
                  <span>{model.projectedMeta.badge}</span>
                </span>
                {model.deltaPts !== null && model.deltaPts !== 0 && (
                  <span
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold tabular-nums border ${
                      model.deltaPts < 0
                        ? 'bg-emerald-50 text-emerald-900 border-emerald-300'
                        : 'bg-rose-50 text-rose-900 border-rose-300'
                    }`}
                  >
                    {model.deltaPts < 0
                      ? `Baja ${Math.abs(model.deltaPts)} pts`
                      : `Sube ${model.deltaPts} pts`}
                  </span>
                )}
              </div>

              <div className="flex items-baseline gap-2">
                <span className="text-3xl sm:text-4xl font-extrabold text-[#001B2E] tabular-nums leading-none">
                  {model.projectedRisk !== null ? model.projectedRisk : 'S/D'}
                </span>
                {model.projectedRisk !== null && (
                  <span className="text-xs sm:text-sm font-bold text-slate-700">
                    de 100 (referencia)
                  </span>
                )}
              </div>

              {/* Barra de asistencia proyectada vs mínimo RI */}
              <div className="space-y-1.5 pt-1">
                <div className="flex items-center justify-between text-xs font-semibold text-slate-700">
                  <span>Asistencia proyectada</span>
                  <span className="font-mono font-bold text-[#001B2E]">
                    {model.projectedAttendancePct !== null ? `${model.projectedAttendancePct}%` : 'Sin datos'} (mín. {model.minRequired}%)
                  </span>
                </div>
                <div className="relative w-full h-2.5 bg-slate-200 rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-300 motion-reduce:transition-none ${projectedBarColor}`}
                    style={{ width: `${projectedProgressPct}%` }}
                  />
                  <div
                    className="absolute top-0 bottom-0 w-0.5 bg-[#001B2E]"
                    style={{ left: `${model.minRequired}%` }}
                    aria-hidden="true"
                  />
                </div>
              </div>
            </div>

            <div className={`p-3.5 rounded-xl border flex items-start gap-2.5 ${model.projectedDiagnostic.boxClass}`}>
              <AlertTriangle className={`w-4 h-4 shrink-0 mt-0.5 ${model.projectedDiagnostic.iconClass}`} aria-hidden="true" />
              <div className="space-y-1 min-w-0">
                <span className="text-xs sm:text-sm font-bold block">
                  {model.projectedDiagnostic.title}
                </span>
                <p className="text-xs leading-relaxed">
                  {model.projectedDiagnostic.body}
                </p>
              </div>
            </div>

            <div className="pt-3 border-t border-slate-200 space-y-1.5">
              <span className="text-xs font-bold text-[#001B2E] block">
                Por qué sube o baja el riesgo
              </span>
              {model.projectedReasons.length === 1 ? (
                <p className="text-xs text-slate-800 leading-relaxed">{model.projectedReasons[0]}</p>
              ) : (
                <ul className="space-y-1 text-xs text-slate-800 list-disc pl-4">
                  {model.projectedReasons.map((reason) => (
                    <li key={reason}>{reason}</li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          <div className="space-y-3">
            <p className="pt-3 border-t border-slate-200 text-xs text-slate-700 leading-relaxed">
              Esta proyección es una referencia para el equipo; la decisión siempre queda en manos de quien acompaña al estudiante.
            </p>

            <button
              type="button"
              onClick={() => {
                setMobileStep(2);
                announce('Volviendo al paso 2: simular acompañamiento.', 'polite');
              }}
              {...getVoiceProps('Volver al paso 2 para ajustar la simulación')}
              className="lg:hidden w-full min-h-[44px] px-4 py-2 rounded-xl border border-slate-300 bg-slate-50 hover:bg-slate-100 text-[#001B2E] font-bold text-xs inline-flex items-center justify-center transition-colors motion-reduce:transition-none cursor-pointer focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand-gold"
            >
              <span>Volver a 2. Simular</span>
            </button>
          </div>
        </div>
      </div>

      {/* 4. Barra inferior de siguiente paso y acciones con envío de correo */}
      <div className="px-4 sm:px-6 py-4 bg-white border-t-2 border-[#BFD5EA] flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start gap-3 min-w-0">
          <div
            className="w-10 h-10 rounded-xl bg-amber-100 border border-amber-300 text-amber-900 flex items-center justify-center shrink-0"
            aria-hidden="true"
          >
            <AlertTriangle className="w-5 h-5 shrink-0" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <span className="text-xs sm:text-sm font-bold text-[#001B2E] block">Siguiente paso sugerido</span>
            <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">{model.suggestedNextStep}</p>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 shrink-0 w-full lg:w-auto">
          <Button
            variant="outline"
            size="sm"
            disabled={!student}
            onClick={() =>
              onRegisterObservation &&
              onRegisterObservation(student, {
                actionType: 'OBSERVATION',
                status: 'IN_PROGRESS',
                slaDays: '2',
                courseCode: course?.courseCode || '',
                riskTierLabel: model.projectedMeta.badge,
                notes: scenarioSummaryNote,
              })
            }
            {...getVoiceProps('Registrar observación en la Ficha 360 del estudiante')}
            className="w-full sm:w-auto justify-center min-h-[44px] px-4 py-2 text-xs sm:text-sm font-semibold rounded-xl bg-white border-slate-400 text-[#001B2E] hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand-gold"
          >
            <FileText className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Registrar observación</span>
          </Button>
          <Button
            variant="primary"
            size="sm"
            disabled={!student}
            onClick={() =>
              onScheduleFollowup &&
              onScheduleFollowup(student, {
                actionType: 'FOLLOWUP',
                status: model.activeInterventionCount >= 2 ? 'AGREEMENT' : 'IN_PROGRESS',
                slaDays: model.projectedMeta.tierNumber >= 3 ? '1' : '2',
                courseCode: course?.courseCode || '',
                riskTierLabel: model.projectedMeta.badge,
                notes: `${model.suggestedNextStep} ${scenarioSummaryNote}`,
              })
            }
            {...getVoiceProps('Agendar seguimiento y notificar por correo')}
            className="w-full sm:w-auto justify-center min-h-[44px] px-4 py-2 text-xs sm:text-sm font-bold rounded-xl bg-[#001B2E] hover:bg-[#002B49] text-white focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand-gold"
          >
            <Calendar className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Agendar seguimiento</span>
          </Button>
        </div>
      </div>
    </section>
  );
}

const FILTER_LEVEL_TABS = [
  { id: 'ALL', label: 'Todos' },
  { id: 'LEVEL_2_CRITICAL', label: 'Crítico' },
  { id: 'LEVEL_1_PREVENTIVE', label: 'Preventivo' },
  { id: 'PAEDIS_JUSTIFIED', label: 'PAEDIS' },
  { id: 'NONE', label: 'Sin riesgo' },
];

function getDefaultFollowupLocalDatetime() {
  const next = new Date(Date.now() + 24 * 3600 * 1000);
  next.setHours(10, 0, 0, 0);
  const pad = (n) => String(n).padStart(2, '0');
  return `${next.getFullYear()}-${pad(next.getMonth() + 1)}-${pad(next.getDate())}T${pad(next.getHours())}:${pad(next.getMinutes())}`;
}

export function SatMonitoring({ announce: announceProp, isCoordinator: propCoordinator, isAdmin: propAdmin } = {}) {
  const { announce: contextAnnounce, getVoiceProps } = useAccessibility();
  const announce = announceProp || contextAnnounce;
  const { user } = useAuth();
  const userRole = (user?.role || '').toLowerCase();
  const isCoordinator = propCoordinator ?? (userRole === 'coordinador_paedis');
  const isAdmin = propAdmin ?? (userRole === 'admin' || userRole === 'administrador');

  const [loading, setLoading] = useState(true);
  const [satData, setSatData] = useState({ metrics: {}, students: [] });
  const [filterLevel, setFilterLevel] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedStudentForDetail, setSelectedStudentForDetail] = useState(null);
  const [selectedStudentForIntervention, setSelectedStudentForIntervention] = useState(null);
  const [statusFeedback, setStatusFeedback] = useState(null);
  const [isSavingIntervention, setIsSavingIntervention] = useState(false);

  const [interventionForm, setInterventionForm] = useState({
    actionType: 'FOLLOWUP',
    assignedTo: 'Coordinación PAEDIS Duoc UC',
    status: 'IN_PROGRESS',
    notes: '',
    slaDays: '2',
    scheduledAt: '',
    sendEmail: true,
    notifyStudent: true,
    notifyCoordinator: false,
    courseCode: '',
    riskTierLabel: '',
  });
  const [simulationTarget, setSimulationTarget] = useState({ userId: '', courseCode: '' });

  const isMountedRef = useRef(true);

  useEffect(() => {
    isMountedRef.current = true;
    return () => { isMountedRef.current = false; };
  }, []);

  const loadSatAlerts = useCallback(async () => {
    try {
      setLoading(true);
      const res = await api.getSatAlerts();
      if (!isMountedRef.current) return;
      if (res?.success) {
        const loadedStudents = res.students || [];
        setSatData({ metrics: res.metrics || {}, students: loadedStudents });
        const priorityRank = { LEVEL_2_CRITICAL: 1, LEVEL_1_PREVENTIVE: 2, PAEDIS_JUSTIFIED: 3, NONE: 4 };
        const prioritized = [...loadedStudents]
          .filter((s) => s.courseAttendance && s.courseAttendance.length > 0)
          .sort((a, b) => (priorityRank[a.satEvaluation?.riskLevel] || 5) - (priorityRank[b.satEvaluation?.riskLevel] || 5));
        const defaultStu = prioritized[0] || loadedStudents[0];
        if (defaultStu) {
          const defaultCourse = resolvePrimaryAlertCourse(defaultStu) || defaultStu.courseAttendance?.[0];
          setSimulationTarget((prev) =>
            prev.userId
              ? prev
              : {
                  userId: defaultStu.id || defaultStu._id,
                  courseCode: defaultCourse?.courseCode || '',
                }
          );
        }
      }
    } catch (err) {
      console.error('[EarlyWarningSAT] Error al cargar alertas SAT:', err);
      if (isMountedRef.current) setStatusFeedback({ type: 'error', text: 'No fue posible cargar las alertas del SAT. Intente nuevamente.' });
    } finally {
      if (isMountedRef.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSatAlerts().catch((err) => {
      console.error('[EarlyWarningSAT] Fallo al inicializar alertas SAT:', err);
    });
  }, [loadSatAlerts]);

  const filteredStudents = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    const hasDigitQuery = /\d/.test(searchQuery);
    const riskRank = { LEVEL_2_CRITICAL: 1, LEVEL_1_PREVENTIVE: 2, PAEDIS_JUSTIFIED: 3, NONE: 4 };
    const list = (satData.students || []).filter((s) => {
      const sat = s.satEvaluation || {};
      const matchesLevel = filterLevel === 'ALL' || sat.riskLevel === filterLevel;
      const name = (s.fullName || s.nombre || '').toLowerCase();
      const email = (s.email || '').toLowerCase();
      const courses = sat.coursesDetails || s.courseAttendance || [];
      const matchesCourse = courses.some(
        (c) =>
          (c.courseCode || '').toLowerCase().includes(q) ||
          (c.courseName || '').toLowerCase().includes(q)
      );
      const matchesSearch =
        !q ||
        name.includes(q) ||
        email.includes(q) ||
        matchesCourse ||
        (hasDigitQuery && matchesRutQuery(s.rut, searchQuery));
      return matchesLevel && matchesSearch;
    });
    return list.sort((a, b) => {
      const rA = riskRank[a.satEvaluation?.riskLevel] || 5;
      const rB = riskRank[b.satEvaluation?.riskLevel] || 5;
      if (rA !== rB) return rA - rB;
      const getMinAttendance = (student) => {
        const courses = Array.isArray(student.courseAttendance) ? student.courseAttendance : [];
        const verifiedRates = courses
          .map((c) => extractCourseAttendanceRate(c))
          .filter((rate) => rate !== null);
        if (verifiedRates.length === 0) return Infinity;
        return Math.min(...verifiedRates);
      };
      const minA = getMinAttendance(a);
      const minB = getMinAttendance(b);
      if (minA !== minB) return minA - minB;
      const nameA = (a.fullName || a.nombre || a.email || '').trim();
      const nameB = (b.fullName || b.nombre || b.email || '').trim();
      return nameA.localeCompare(nameB, 'es', { sensitivity: 'base' });
    });
  }, [satData.students, filterLevel, searchQuery]);

  const currentSimStudent = useMemo(() => {
    if (!simulationTarget.userId) return null;
    return (satData.students || []).find((s) => String(s.id || s._id) === String(simulationTarget.userId));
  }, [satData.students, simulationTarget.userId]);

  const selectedSimCourse = useMemo(() => {
    const courses = currentSimStudent?.courseAttendance || [];
    if (!courses.length) return null;
    return (
      courses.find((c) => c.courseCode === simulationTarget.courseCode) ||
      resolvePrimaryAlertCourse(currentSimStudent) ||
      courses[0] ||
      null
    );
  }, [currentSimStudent, simulationTarget.courseCode]);

  const handleOpenInterventionModal = (student, prefill = null) => {
    if (!student) return;
    setSelectedStudentForIntervention(student);
    const existing = student.satIntervention || {};
    const existingNotes = existing.notes ? `${existing.notes}\n` : '';
    const actionType = prefill?.actionType === 'OBSERVATION' ? 'OBSERVATION' : 'FOLLOWUP';
    setInterventionForm({
      actionType,
      assignedTo: existing.assignedTo || user?.fullName || 'Coordinación PAEDIS Duoc UC',
      status: prefill?.status || existing.status || 'IN_PROGRESS',
      notes: prefill?.notes ? `${existingNotes}${prefill.notes}`.trim() : existing.notes || '',
      slaDays: prefill?.slaDays || '2',
      scheduledAt: actionType === 'FOLLOWUP' ? prefill?.scheduledAt || getDefaultFollowupLocalDatetime() : '',
      sendEmail: true,
      notifyStudent: true,
      notifyCoordinator: false,
      courseCode: prefill?.courseCode || '',
      riskTierLabel: prefill?.riskTierLabel || '',
    });
  };

  const handleSaveIntervention = useCallback(async (e) => {
    e.preventDefault();
    if (!selectedStudentForIntervention || isSavingIntervention) return;
    setIsSavingIntervention(true);
    try {
      const days = Number.parseInt(interventionForm.slaDays || 2, 10);
      const slaDeadline = new Date(Date.now() + days * 24 * 3600 * 1000);
      const scheduledIso =
        interventionForm.actionType === 'FOLLOWUP' && interventionForm.scheduledAt
          ? new Date(interventionForm.scheduledAt).toISOString()
          : null;
      const shouldSendEmail =
        Boolean(interventionForm.sendEmail) &&
        (Boolean(interventionForm.notifyStudent) || Boolean(interventionForm.notifyCoordinator));

      const res = await api.saveSatIntervention(
        selectedStudentForIntervention.id || selectedStudentForIntervention._id,
        {
          actionType: interventionForm.actionType,
          assignedTo: interventionForm.assignedTo,
          status: interventionForm.status,
          notes: interventionForm.notes,
          slaDeadline,
          scheduledAt: scheduledIso,
          sendEmail: shouldSendEmail,
          notifyStudent: Boolean(interventionForm.notifyStudent),
          notifyCoordinator: Boolean(interventionForm.notifyCoordinator),
          coordinatorEmail: user?.email || '',
          courseCode: interventionForm.courseCode || '',
          riskTierLabel: interventionForm.riskTierLabel || '',
        }
      );
      if (!isMountedRef.current) return;
      if (res?.success) {
        const studentLabel = selectedStudentForIntervention.fullName || 'el estudiante';
        const lifecycleLabel = getSatLifecycleMeta(interventionForm.status).label;
        const emailMsg = res.emailNotification?.statusMessage
          ? ` ${res.emailNotification.statusMessage}`
          : '';
        setStatusFeedback({
          type: 'success',
          text: `${
            interventionForm.actionType === 'FOLLOWUP'
              ? 'Seguimiento agendado'
              : 'Observación registrada'
          } para ${studentLabel} (${lifecycleLabel}).${emailMsg}`,
        });
        announce('Seguimiento y notificación procesados exitosamente.', 'polite');
        setSelectedStudentForIntervention(null);
        await loadSatAlerts();
      } else {
        setStatusFeedback({ type: 'error', text: res?.message || 'Error al guardar la intervención.' });
      }
    } catch (err) {
      console.error('[EarlyWarningSAT] Error guardando intervención:', err);
      if (isMountedRef.current) setStatusFeedback({ type: 'error', text: 'Error de comunicación al actualizar la Ficha 360.' });
    } finally {
      if (isMountedRef.current) setIsSavingIntervention(false);
    }
  }, [selectedStudentForIntervention, isSavingIntervention, interventionForm, user?.email, announce, loadSatAlerts]);

  const filterCounts = useMemo(() => {
    const counts = {
      ALL: (satData.students || []).length,
      LEVEL_2_CRITICAL: 0,
      LEVEL_1_PREVENTIVE: 0,
      PAEDIS_JUSTIFIED: 0,
      NONE: 0,
    };
    (satData.students || []).forEach((s) => {
      const level = s.satEvaluation?.riskLevel || 'NONE';
      if (Object.hasOwn(counts, level)) {
        counts[level]++;
      }
    });
    return counts;
  }, [satData.students]);

  const kpiCards = [
    {
      id: 'kpi-critical',
      label: 'Atención inmediata',
      value: satData.metrics?.criticalCount ?? 0,
      accentBorder: 'border-l-rose-600',
      iconBox: 'bg-rose-50 text-rose-700',
      Icon: AlertTriangle,
      subtitle: 'Estudiantes críticos (<70% o 3 faltas)',
    },
    {
      id: 'kpi-preventive',
      label: 'Alerta preventiva',
      value: satData.metrics?.preventiveCount ?? 0,
      accentBorder: 'border-l-amber-500',
      iconBox: 'bg-amber-50 text-amber-700',
      Icon: Clock,
      subtitle: 'Entre 70% y 74,9% por revisar',
    },
    {
      id: 'kpi-justified',
      label: 'Con respaldo PAEDIS',
      value: satData.metrics?.paedisJustifiedCount ?? 0,
      accentBorder: 'border-l-emerald-600',
      iconBox: 'bg-emerald-50 text-emerald-700',
      Icon: CheckCircle2,
      subtitle: 'Licencia o ajuste curricular registrado',
    },
    {
      id: 'kpi-monitored',
      label: 'Estudiantes en seguimiento',
      value: satData.metrics?.totalMonitored ?? 0,
      accentBorder: 'border-l-[#002B49]',
      iconBox: 'bg-slate-100 text-[#002B49]',
      Icon: Users,
      subtitle: 'Con asignaturas inscritas este semestre',
    },
  ];

  const handleLoadCourseIntoSimulator = (student, course) => {
    setSimulationTarget({ userId: student.id || student._id, courseCode: course.courseCode });
    announce('Asignatura ' + course.courseCode + ' cargada en el Simulador SAT', 'polite');
    const simEl = document.getElementById('sat-simulator-title');
    if (simEl) simEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  return (
    <div className="space-y-6 w-full max-w-full overflow-x-clip">
      {/* Cabecera de módulo con kicker y botones de acción */}
      <section aria-labelledby="sat-header-title" className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="space-y-1">
          <span className={ADMIN_THEME.pageKicker}>
            Sistema de Alerta Temprana — {DEFAULT_CAMPUS}
          </span>
          <h2 id="sat-header-title" className={ADMIN_THEME.moduleTitle}>
            Seguimiento SAT
          </h2>
          <p className={`${ADMIN_THEME.moduleSubtitle} max-w-3xl`}>
            Prioriza estudiantes en riesgo y registra acciones de acompañamiento. Cada ramo exige al menos <strong>70% de asistencia</strong> para evitar reprobación por inasistencia (RI).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 self-start md:self-auto shrink-0">
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              loadSatAlerts().catch((err) => {
                console.error('[EarlyWarningSAT] Error actualizando alertas SAT:', err);
              });
            }}
            disabled={loading}
            {...getVoiceProps('Actualizar datos del Sistema de Alerta Temprana')}
            className="min-h-[44px] px-4 py-2 font-semibold text-xs rounded-lg bg-white border-slate-200 text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin motion-reduce:animate-none' : ''}`} aria-hidden="true" />
            <span>Actualizar</span>
          </Button>
          <Button
            variant="primary"
            size="sm"
            onClick={() => {
              const simEl = document.getElementById('sat-simulator-title');
              if (simEl) simEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }}
            {...getVoiceProps('Ir al planificador de acompañamiento SAT')}
            className="min-h-[44px] px-4 py-2 font-bold text-xs rounded-lg bg-[#001B2E] hover:bg-[#002B49] text-white"
          >
            <Sliders className="w-4 h-4" aria-hidden="true" />
            <span>Planificador SAT</span>
          </Button>
        </div>
      </section>

      {statusFeedback && (
        <div
          role="status"
          aria-live="polite"
          {...getVoiceProps(statusFeedback.text)}
          className={`p-4 rounded-xl border flex items-center justify-between gap-3 text-xs sm:text-sm font-semibold transition-all ${statusFeedback.type === 'success' ? 'bg-emerald-50 border-emerald-200 text-emerald-950' : 'bg-rose-50 border-rose-200 text-rose-950'}`}
        >
          <div className="flex items-center gap-2.5">
            {statusFeedback.type === 'success' ? (
              <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0" aria-hidden="true" />
            ) : (
              <AlertTriangle className="w-5 h-5 text-rose-700 shrink-0" aria-hidden="true" />
            )}
            <span>{statusFeedback.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setStatusFeedback(null)}
            {...getVoiceProps('Cerrar notificación')}
            className="text-neutral-500 hover:text-neutral-900 p-2 rounded-lg focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand-gold min-h-[44px] min-w-[44px] inline-flex items-center justify-center cursor-pointer"
            aria-label="Cerrar notificación"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Tarjetas KPI con acento lateral de color */}
      <section aria-labelledby="sat-kpis-title" className="space-y-3">
        <h3 id="sat-kpis-title" className="sr-only">Métricas Clave del Sistema de Alerta Temprana</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {kpiCards.map((kpi) => {
            const KpiIcon = kpi.Icon;
            return (
              <div
                key={kpi.id}
                className={`${ADMIN_THEME.kpiCard} ${kpi.accentBorder}`}
                {...getVoiceProps(kpi.label + ': ' + kpi.value + '. ' + kpi.subtitle)}
              >
                <div className="flex items-start gap-3">
                  <div className={`w-10 h-10 rounded-lg flex items-center justify-center shrink-0 ${kpi.iconBox}`} aria-hidden="true">
                    <KpiIcon className="w-5 h-5" aria-hidden="true" />
                  </div>
                  <div className="min-w-0">
                    <span className={`${ADMIN_THEME.cardLabel} block`}>{kpi.label}</span>
                    <span className={`${ADMIN_THEME.kpiValue} block mt-0.5`}>{kpi.value}</span>
                  </div>
                </div>
                <span className={`${ADMIN_THEME.metaText} block pt-1 border-t border-slate-100`}>{kpi.subtitle}</span>
              </div>
            );
          })}
        </div>
      </section>

      {/* Tabla ordenada: Casos que requieren atención */}
      <section aria-labelledby="sat-directory-title" className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="p-5 sm:p-6 space-y-4 border-b border-slate-200">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h3 id="sat-directory-title" className={ADMIN_THEME.sectionTitle}>
                Casos que requieren atención
              </h3>
              <p className={ADMIN_THEME.metaText}>
                Ordenados por urgencia y menor asistencia registrada ({filteredStudents.length} mostrados).
              </p>
            </div>
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 shrink-0">
              <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" aria-hidden="true" />
              Actualizado
            </span>
          </div>

          {/* Buscador + Filtros rápidos */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="relative flex-1 min-w-0">
              <label htmlFor="sat-search-input" className="sr-only">
                Buscar por estudiante, asignatura, código o RUT
              </label>
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
              <input
                id="sat-search-input"
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Buscar por estudiante, asignatura, código o RUT..."
                {...getVoiceProps('Buscar estudiante por nombre, asignatura, código o RUT')}
                className={`w-full pl-10 pr-4 ${ADMIN_THEME.controlInput}`}
              />
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto flex-nowrap sm:flex-wrap pb-1 lg:pb-0" role="group" aria-label="Filtrar por nivel SAT">
              {FILTER_LEVEL_TABS.map((tab) => {
                const isActive = filterLevel === tab.id;
                const count = filterCounts[tab.id] ?? 0;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setFilterLevel(tab.id)}
                    aria-pressed={isActive}
                    {...getVoiceProps('Filtrar alertas SAT por ' + tab.label)}
                    className={`min-h-[44px] px-3.5 py-1.5 rounded-lg text-xs font-semibold border transition-colors motion-reduce:transition-none cursor-pointer whitespace-nowrap inline-flex items-center gap-1.5 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand-gold ${
                      isActive
                        ? 'bg-[#001B2E] text-white border-[#001B2E]'
                        : 'bg-white hover:bg-slate-50 text-slate-700 border-slate-200'
                    }`}
                  >
                    <span>{tab.label}</span>
                    {tab.id !== 'ALL' && (
                      <span
                        className={`px-1.5 py-0.2 rounded text-[11px] font-bold tabular-nums ${
                          isActive ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {loading ? (
          <div className="p-12 text-center text-slate-500 font-semibold space-y-2">
            <RefreshCw className="w-6 h-6 mx-auto animate-spin motion-reduce:animate-none" aria-hidden="true" />
            <span className="block text-sm">Cargando casos SAT...</span>
          </div>
        ) : filteredStudents.length === 0 ? (
          <div className="p-8 text-center text-slate-600 font-medium text-sm">
            No se encontraron estudiantes en este nivel o filtro de búsqueda.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className={ADMIN_THEME.tableHeaderRow}>
                  <th scope="col" className={ADMIN_THEME.tableHeaderCell}>Estudiante</th>
                  <th scope="col" className={ADMIN_THEME.tableHeaderCell}>Nivel</th>
                  <th scope="col" className={ADMIN_THEME.tableHeaderCell}>Asignatura en alerta</th>
                  <th scope="col" className={ADMIN_THEME.tableHeaderCell}>Asistencia</th>
                  <th scope="col" className={ADMIN_THEME.tableHeaderCell}>Última gestión</th>
                  <th scope="col" className={`${ADMIN_THEME.tableHeaderCell} text-right`}>Acción</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {filteredStudents.map((student) => {
                  const sat = student.satEvaluation || {};
                  const courses = sat.coursesDetails || student.courseAttendance || [];
                  const primaryCourse = resolvePrimaryAlertCourse(student);
                  const rawPct = primaryCourse ? extractCourseAttendanceRate(primaryCourse) : null;
                  const pct = rawPct === null ? null : Math.round(rawPct * 10) / 10;
                  const minRequired = Number(primaryCourse?.minAttendanceRequired ?? 70);
                  const intervention = student.satIntervention || {};
                  const studentName = student.fullName || student.nombre || 'Estudiante';
                  const studentCampus = student.campus || DEFAULT_CAMPUS;
                  const badgeClass = resolveStudentSatBadgeClass(sat.riskLevel);
                  const trigger = getSatTriggerFactor(student);
                  const lifecycleMeta = getSatLifecycleMeta(intervention.status);
                  const hasManagement = intervention.status && intervention.status !== 'PENDING';
                  const voiceMsg = 'Alerta SAT de ' + studentName + ', ' + student.career + ', ' + studentCampus + '. Estado: ' + (sat.riskLabel || 'Sin riesgo') + '. ' + trigger.description;

                  const barColor =
                    sat.riskLevel === 'PAEDIS_JUSTIFIED'
                      ? 'bg-purple-600'
                      : pct !== null && pct < minRequired
                        ? 'bg-rose-600'
                        : pct !== null && pct < minRequired + 5
                          ? 'bg-amber-500'
                          : 'bg-emerald-600';
                  const pctTextColor =
                    sat.riskLevel === 'PAEDIS_JUSTIFIED'
                      ? 'text-purple-800'
                      : pct !== null && pct < minRequired
                        ? 'text-rose-700'
                        : pct !== null && pct < minRequired + 5
                          ? 'text-amber-700'
                          : 'text-emerald-700';

                  return (
                    <tr
                      key={student.id || student._id}
                      {...getVoiceProps(voiceMsg)}
                      className="hover:bg-slate-50/70 transition-colors"
                    >
                      {/* ESTUDIANTE */}
                      <td className={ADMIN_THEME.tableCell}>
                        <div className="flex items-center gap-3 min-w-[200px]">
                          <div
                            className="w-9 h-9 rounded-full bg-slate-100 border border-slate-200 text-[#001B2E] font-bold text-xs flex items-center justify-center shrink-0"
                            aria-hidden="true"
                          >
                            {getStudentInitials(studentName)}
                          </div>
                          <div className="min-w-0">
                            <button
                              type="button"
                              onClick={() => setSelectedStudentForDetail(student)}
                              className="font-bold text-[#001B2E] text-sm hover:underline text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-gold rounded block truncate"
                              {...getVoiceProps('Ver ficha integral de ' + studentName)}
                            >
                              {studentName}
                            </button>
                            <span className="text-xs text-slate-500 block truncate max-w-[240px]">
                              {student.career || 'Carrera'} — {studentCampus}
                            </span>
                          </div>
                        </div>
                      </td>

                      {/* NIVEL */}
                      <td className={ADMIN_THEME.tableCell}>
                        <div className="flex flex-col items-start gap-1">
                          <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold whitespace-nowrap ${badgeClass}`}>
                            {sat.riskLabel || 'Sin riesgo'}
                          </span>
                          {student.isPaedis && (
                            <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold bg-purple-50 text-purple-800 border border-purple-200">
                              PAEDIS
                            </span>
                          )}
                        </div>
                      </td>

                      {/* ASIGNATURA EN ALERTA */}
                      <td className={ADMIN_THEME.tableCell}>
                        {primaryCourse ? (
                          <div className="space-y-1 min-w-[210px] max-w-[280px]">
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-semibold text-[#001B2E] text-sm truncate" title={primaryCourse.courseName}>
                                {primaryCourse.courseName}
                              </span>
                            </div>
                            <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                              <span className="font-mono font-semibold text-slate-700">{primaryCourse.courseCode}</span>
                              {Number(primaryCourse.consecutiveAbsences || 0) > 0 && (
                                <span>— {primaryCourse.consecutiveAbsences} falta(s) seguida(s)</span>
                              )}
                              <button
                                type="button"
                                onClick={() => handleLoadCourseIntoSimulator(student, primaryCourse)}
                                className="ml-auto text-xs font-semibold text-[#002B49] hover:underline cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-gold rounded px-1"
                              >
                                Simular
                              </button>
                            </div>
                            {courses.length > 1 && (
                              <div className="flex flex-wrap gap-1 pt-0.5">
                                {courses.slice(1, 4).map((c) => {
                                  const rate = extractCourseAttendanceRate(c);
                                  return (
                                    <button
                                      key={c.courseCode}
                                      type="button"
                                      onClick={() => handleLoadCourseIntoSimulator(student, c)}
                                      title={`Simular ${c.courseCode} (${rate !== null ? `${rate}%` : 'Sin datos'})`}
                                      className="text-[11px] font-mono px-1.5 py-0.5 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-gold"
                                    >
                                      {c.courseCode}
                                    </button>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                        ) : (
                          <span className="text-xs text-slate-500">{trigger.description}</span>
                        )}
                      </td>

                      {/* ASISTENCIA + referencia mín. 70% */}
                      <td className={ADMIN_THEME.tableCell}>
                        {pct !== null ? (
                          <div className="w-36 space-y-1.5">
                            <div className="flex items-baseline justify-between gap-2">
                              <span className={`text-sm font-extrabold tabular-nums ${pctTextColor}`}>
                                {pct}%
                              </span>
                              <span className="text-[11px] text-slate-500 font-medium">
                                mín. {minRequired}%
                              </span>
                            </div>
                            <div className="relative w-full h-1.5 bg-slate-200 rounded-full overflow-hidden">
                              <div
                                className={`h-full rounded-full ${barColor}`}
                                style={{ width: `${Math.min(100, Math.max(0, pct))}%` }}
                              />
                              <div
                                className="absolute top-0 bottom-0 w-0.5 bg-slate-800/70"
                                style={{ left: `${minRequired}%` }}
                                aria-hidden="true"
                              />
                            </div>
                          </div>
                        ) : (
                          <span className="text-xs text-slate-500">Sin registros, mín. {minRequired}%</span>
                        )}
                      </td>

                      {/* ÚLTIMA GESTIÓN */}
                      <td className={ADMIN_THEME.tableCell}>
                        <button
                          type="button"
                          onClick={() => handleOpenInterventionModal(student)}
                          {...getVoiceProps('Registrar o editar gestión SAT de ' + studentName)}
                          className={`text-left text-xs font-semibold cursor-pointer hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-gold rounded px-1 ${
                            hasManagement ? 'text-slate-700' : 'text-rose-700'
                          }`}
                        >
                          {hasManagement ? lifecycleMeta.label : 'Sin gestión registrada'}
                        </button>
                      </td>

                      {/* ACCIÓN: Ver ficha > */}
                      <td className={`${ADMIN_THEME.tableCell} text-right`}>
                        <button
                          type="button"
                          onClick={() => setSelectedStudentForDetail(student)}
                          {...getVoiceProps('Ver ficha integral de ' + studentName)}
                          className="min-h-[44px] px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-[#001B2E] font-semibold text-xs inline-flex items-center gap-1 transition-colors motion-reduce:transition-none cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand-gold"
                        >
                          <span>Ver ficha</span>
                          <ChevronRight className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Simulador de acompañamiento y riesgo académico SAT (3 columnas) */}
      <SatDropoutRiskSimulator
        student={currentSimStudent}
        course={selectedSimCourse}
        students={satData.students || []}
        selectedUserId={simulationTarget.userId}
        selectedCourseCode={simulationTarget.courseCode}
        onSelectStudent={(userId) => {
          const stu = (satData.students || []).find((s) => String(s.id || s._id) === String(userId));
          const primaryCourse = stu ? resolvePrimaryAlertCourse(stu) || stu.courseAttendance?.[0] : null;
          setSimulationTarget({ userId, courseCode: primaryCourse?.courseCode || '' });
        }}
        onSelectCourse={(courseCode) => {
          setSimulationTarget((prev) => ({ ...prev, courseCode }));
        }}
        onRegisterObservation={handleOpenInterventionModal}
        onScheduleFollowup={handleOpenInterventionModal}
        getVoiceProps={getVoiceProps}
        announce={announce}
      />

      {/* Modal Ficha 360 de Seguimiento / Observación */}
      <Modal
        isOpen={Boolean(selectedStudentForIntervention)}
        onClose={() => setSelectedStudentForIntervention(null)}
        title={
          selectedStudentForIntervention
            ? `${
                interventionForm.actionType === 'OBSERVATION'
                  ? 'Registrar observación'
                  : 'Agendar seguimiento'
              }: ${selectedStudentForIntervention.fullName || selectedStudentForIntervention.nombre}`
            : 'Ficha 360 de Intervención'
        }
        size="lg"
      >
        {selectedStudentForIntervention && (
          <form onSubmit={handleSaveIntervention} className="space-y-4 text-xs sm:text-sm">
            <p className="text-xs text-slate-700 font-medium">
              {selectedStudentForIntervention.email} — {selectedStudentForIntervention.career}
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1">
                <label htmlFor="sat-int-status" className="text-xs font-bold text-[#001B2E]">
                  Estado de seguimiento
                </label>
                <select
                  id="sat-int-status"
                  value={interventionForm.status}
                  onChange={(e) => setInterventionForm((prev) => ({ ...prev, status: e.target.value }))}
                  className="w-full min-h-[44px] px-3 py-2 bg-neutral-50 border border-slate-300 rounded-xl font-semibold text-[#001B2E] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-gold"
                >
                  {SAT_LIFECYCLE_STATES.map((s) => (
                    <option key={s.id} value={s.id}>
                      Etapa {s.stepNumber}: {s.label}
                    </option>
                  ))}
                </select>
              </div>

              {interventionForm.actionType === 'FOLLOWUP' ? (
                <div className="space-y-1">
                  <label htmlFor="sat-int-scheduled-at" className="text-xs font-bold text-[#001B2E]">
                    Fecha y hora del seguimiento
                  </label>
                  <input
                    id="sat-int-scheduled-at"
                    type="datetime-local"
                    value={interventionForm.scheduledAt}
                    onChange={(e) =>
                      setInterventionForm((prev) => ({ ...prev, scheduledAt: e.target.value }))
                    }
                    className="w-full min-h-[44px] px-3 py-2 bg-neutral-50 border border-slate-300 rounded-xl font-semibold text-[#001B2E] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-gold"
                  />
                </div>
              ) : (
                <div className="space-y-1">
                  <label htmlFor="sat-int-sla" className="text-xs font-bold text-[#001B2E]">
                    Plazo de revisión (días)
                  </label>
                  <select
                    id="sat-int-sla"
                    value={interventionForm.slaDays}
                    onChange={(e) => setInterventionForm((prev) => ({ ...prev, slaDays: e.target.value }))}
                    className="w-full min-h-[44px] px-3 py-2 bg-neutral-50 border border-slate-300 rounded-xl font-semibold text-[#001B2E] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-gold"
                  >
                    <option value="1">1 día (Urgente)</option>
                    <option value="2">2 días (Estándar SAT)</option>
                    <option value="5">5 días (Seguimiento)</option>
                  </select>
                </div>
              )}

              <div className="space-y-1 sm:col-span-2">
                <label htmlFor="sat-int-assigned" className="text-xs font-bold text-[#001B2E]">
                  Responsable asignado
                </label>
                <input
                  id="sat-int-assigned"
                  type="text"
                  value={interventionForm.assignedTo}
                  onChange={(e) => setInterventionForm((prev) => ({ ...prev, assignedTo: e.target.value }))}
                  className="w-full min-h-[44px] px-3 py-2 bg-neutral-50 border border-slate-300 rounded-xl font-semibold text-[#001B2E] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-gold"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label htmlFor="sat-int-notes" className="text-xs font-bold text-[#001B2E]">
                Observación o acuerdos
              </label>
              <textarea
                id="sat-int-notes"
                rows={3}
                value={interventionForm.notes}
                onChange={(e) => setInterventionForm((prev) => ({ ...prev, notes: e.target.value }))}
                placeholder="Registra el resumen del contacto, acuerdos académicos o derivación..."
                className="w-full px-3.5 py-2.5 bg-neutral-50 border border-slate-300 rounded-xl font-medium text-[#001B2E] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-gold"
              />
            </div>

            <fieldset className="p-3.5 rounded-xl bg-[#F5F9FF] border border-[#C9DAEC] space-y-2.5">
              <legend className="px-1 text-xs font-bold text-[#002B49] inline-flex items-center gap-1.5">
                <Mail className="w-3.5 h-3.5 text-[#002B49]" aria-hidden="true" />
                <span>Notificación por correo institucional</span>
              </legend>

              <label className="min-h-[44px] flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={interventionForm.sendEmail}
                  onChange={(e) =>
                    setInterventionForm((prev) => ({ ...prev, sendEmail: e.target.checked }))
                  }
                  className="w-4 h-4 accent-[#002B49]"
                />
                <span className="text-xs font-semibold text-[#001B2E]">
                  Enviar aviso por correo al guardar este registro
                </span>
              </label>

              {interventionForm.sendEmail && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <label className="min-h-[44px] flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={interventionForm.notifyStudent}
                      onChange={(e) =>
                        setInterventionForm((prev) => ({ ...prev, notifyStudent: e.target.checked }))
                      }
                      className="w-4 h-4 accent-[#002B49]"
                    />
                    <span className="text-xs text-slate-800 truncate">
                      Al estudiante ({selectedStudentForIntervention.email})
                    </span>
                  </label>

                  <label className="min-h-[44px] flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={interventionForm.notifyCoordinator}
                      onChange={(e) =>
                        setInterventionForm((prev) => ({
                          ...prev,
                          notifyCoordinator: e.target.checked,
                        }))
                      }
                      className="w-4 h-4 accent-[#002B49]"
                    />
                    <span className="text-xs text-slate-800 truncate">
                      Copia a coordinación ({user?.email || 'responsable'})
                    </span>
                  </label>
                </div>
              )}
            </fieldset>

            <div className="flex justify-end gap-2 pt-3 border-t border-neutral-100">
              <Button
                variant="secondary"
                size="sm"
                className="min-h-[44px]"
                onClick={() => setSelectedStudentForIntervention(null)}
              >
                Cancelar
              </Button>
              <Button
                type="submit"
                variant="primary"
                size="sm"
                disabled={isSavingIntervention}
                className="min-h-[44px]"
              >
                <FileSignature className="w-4 h-4" aria-hidden="true" />
                <span>
                  {isSavingIntervention
                    ? 'Guardando...'
                    : interventionForm.actionType === 'OBSERVATION'
                      ? 'Guardar observación'
                      : 'Agendar y guardar'}
                </span>
              </Button>
            </div>
          </form>
        )}
      </Modal>

      {/* Modal Ficha Integral Unificada */}
      {selectedStudentForDetail && (
        <StudentDetailModal
          isOpen={Boolean(selectedStudentForDetail)}
          onClose={() => setSelectedStudentForDetail(null)}
          student={selectedStudentForDetail}
          isAdmin={isAdmin}
          isCoordinator={isCoordinator}
          getVoiceProps={getVoiceProps}
          announce={announce}
          onOpenIntervention={(stu) => {
            handleOpenInterventionModal(stu);
          }}
        />
      )}
    </div>
  );
}

export default SatMonitoring;