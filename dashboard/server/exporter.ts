import type {
  AgeCategory,
  BenchmarkEntry,
  ClimberProfile,
  Discipline,
  MacrocyclePlan,
  SessionLog,
  SessionType,
  TrainingAnalytics,
} from './types.js';

const SESSION_TYPE_LABELS: Record<SessionType, string> = {
  climbing: 'Escalada',
  strength_conditioning: 'Fuerza General',
  mobility_recovery: 'Movilidad y Elasticidad',
  hybrid: 'Híbrida (Escalada + Fuerza/Movilidad)',
};

const DISCIPLINE_LABELS: Record<Discipline, string> = {
  boulder: 'Bloque (Boulder)',
  sport_lead: 'Deportiva (Cuerda / Lead)',
  trad_multipitch: 'Clásica / Multipitch',
  alpine: 'Alpinismo',
  competition: 'Competición',
};

const AGE_CATEGORY_LABELS: Record<AgeCategory, string> = {
  youth_under_16: 'Joven (<16 años · protección epifisaria)',
  youth_16_18: 'Juvenil (16–18 años)',
  adult: 'Adulto',
  masters_50_plus: 'Master (>50 años)',
};

const DAY_SHORT = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];

export function exportPlanToMarkdown(
  plan: MacrocyclePlan,
  profile: ClimberProfile,
  logs: SessionLog[] = []
): string {
  const lines: string[] = [];
  lines.push(`# ${plan.title}`);
  lines.push('');
  lines.push('## 1. Perfil y Parámetros (Schema v2)');
  lines.push(
    `- **Escalador:** ${profile.name} (Nivel: \`${plan.climberTier}\` · Categoría: ${AGE_CATEGORY_LABELS[profile.ageCategory]}${profile.ageYears ? ` · ${profile.ageYears} años` : ''})`
  );
  lines.push(
    `- **Disciplina principal:** ${DISCIPLINE_LABELS[plan.primaryDiscipline ?? profile.primaryDiscipline]}`
  );
  lines.push(
    `- **Grados actuales:** Vía ${profile.currentRouteGrade} (${profile.routeScale}) | Bloque ${profile.currentBoulderGrade} (${profile.boulderScale})`
  );
  lines.push(
    `- **Objetivo:** ${profile.goalType}${profile.projectName ? ` — ${profile.projectName} (${profile.projectTargetGrade ?? ''})` : ''}`
  );
  const prefDays =
    profile.preferredDaysOfWeek && profile.preferredDaysOfWeek.length > 0
      ? ` (${profile.preferredDaysOfWeek.map((d) => DAY_SHORT[d - 1] ?? d).join('-')})`
      : '';
  lines.push(
    `- **Disponibilidad:** ${profile.daysPerWeek} días/semana${prefDays} · ${profile.minutesPerSession} min/sesión`
  );
  lines.push(
    `- **Incluye:** Escalada + ${profile.includeGeneralStrength ? 'Fuerza general' : 'Solo antagonistas'} + ${profile.includeMobilityWork ? 'Elasticidad/Movilidad' : 'Movilidad básica'}`
  );
  lines.push(`- **Equipamiento:** ${profile.equipment.join(', ')}`);
  if (profile.limiters.length > 0) {
    lines.push(`- **Limitantes declarados:** ${profile.limiters.join(', ')}`);
  }
  if (profile.externalLoad) {
    const sportsSummary =
      profile.externalLoad.otherSports.length > 0
        ? profile.externalLoad.otherSports
            .map((s) => `${s.name} (${s.hoursPerWeek}h/sem, ${s.intensity})`)
            .join(' · ')
        : 'Ninguno';
    lines.push(
      `- **Carga externa y recuperación:** Otros deportes: ${sportsSummary} | Sueño medio: ${profile.externalLoad.sleepHoursAvg}h | Estrés vital: ${profile.externalLoad.lifeStressLevel}/5`
    );
  }
  if (profile.outdoorCalendar) {
    const trips =
      profile.outdoorCalendar.upcomingTrips.length > 0
        ? profile.outdoorCalendar.upcomingTrips
            .map((t) => `${t.name} (${t.startDate}${t.priority ? `, Prio ${t.priority}` : ''})`)
            .join(', ')
        : 'Sin viajes planificados';
    lines.push(
      `- **Calendario en roca:** Fin de semana habitual en roca: ${profile.outdoorCalendar.typicalWeekendOutdoor ? 'Sí' : 'No'} | Viajes: ${trips}`
    );
  }
  if (profile.mentalProfile) {
    lines.push(
      `- **Perfil mental:** Comodidad en caída: ${profile.mentalProfile.fallComfortLevel}/5${profile.mentalProfile.mainMentalLimiter ? ` | Foco mental: ${profile.mentalProfile.mainMentalLimiter}` : ''}`
    );
  }
  if (profile.injuries.length > 0) {
    lines.push(`- **Lesiones:** ${profile.injuries.map((i) => `${i.type} (${i.status})`).join(', ')}`);
  }
  if (plan.safetyConstraintsApplied.length > 0) {
    lines.push('- **Restricciones y criterios de seguridad aplicados:**');
    for (const c of plan.safetyConstraintsApplied) {
      lines.push(`  - ${c}`);
    }
  }
  if (plan.externalLoadNotes && plan.externalLoadNotes.length > 0) {
    lines.push('- **Integración de carga externa:**');
    for (const n of plan.externalLoadNotes) {
      lines.push(`  - ${n}`);
    }
  }
  lines.push('');

  lines.push('## 2. Periodización y Evidencia');
  lines.push(`- **Modelo:** ${plan.periodizationModelName} (\`${plan.periodizationModelId}\`)`);
  lines.push(`- **Duración:** ${plan.totalWeeks} semanas (inicio ${plan.startDate})`);
  lines.push(`- **Justificación:** ${plan.periodizationRationale}`);
  if (plan.taperStrategy) {
    lines.push(`- **Estrategia de Tapering:** ${plan.taperStrategy}`);
  }
  for (const cit of plan.modelCitations) {
    lines.push(`  - [${cit.sourceId}] ${cit.chapter} (pp. ${cit.pages}): ${cit.rationale}`);
  }
  lines.push('');

  lines.push('## 3. Mesociclos');
  for (const meso of plan.mesocycles) {
    lines.push(`### ${meso.order}. ${meso.name} (Semanas ${meso.startWeek}–${meso.endWeek})`);
    lines.push(`- **Foco:** ${meso.primaryFocus}`);
    lines.push(`- **Descripción:** ${meso.description}`);
    lines.push(`- **Citas:** ${meso.citations.map((c) => `${c.sourceId} (pp. ${c.pages})`).join('; ')}`);
    lines.push('');
  }

  lines.push('## 4. Microciclos y Sesiones');
  for (const week of plan.microcycles) {
    lines.push(
      `### Semana ${week.weekNumber}${week.isDeload ? ' [DESCARGA]' : ''} — Carga objetivo: ${week.targetLoad} u.a. (Vol ×${week.volumeMultiplier})`
    );
    lines.push(`*Foco:* ${week.intensityFocus}`);
    lines.push('');
    for (const s of week.sessions) {
      const log = logs.find((l) => l.sessionId === s.id);
      const statusTag = log
        ? ` [REGISTRADA: ${log.status}, RPE ${log.rpe}, sRPE ${log.srpeLoad ?? log.rpe * log.actualDurationMinutes}${log.sessionGrade ? `, Nota ${log.sessionGrade}` : ''}]`
        : '';
      lines.push(`#### ${s.dayLabel} [${SESSION_TYPE_LABELS[s.sessionType]}]: ${s.title}${statusTag}`);
      lines.push(`- **Duración:** ${s.durationMinutes} min | **RPE objetivo:** ${s.targetRpe}/10 | **Carga:** ${s.plannedLoad} u.a.`);
      lines.push(`- **Calentamiento:** ${s.warmupCues.join(' → ')}`);
      if (s.safetyNotes.length > 0) lines.push(`- **Seguridad:** ${s.safetyNotes.join(' | ')}`);
      for (const b of s.blocks) {
        const meta: string[] = [`${b.durationMinutes} min`];
        if (b.sets) meta.push(`${b.sets} series`);
        if (b.reps) meta.push(`${b.reps}`);
        if (b.workSeconds) meta.push(`${b.workSeconds}s`);
        if (b.restBetweenSetsSeconds) meta.push(`descanso ${b.restBetweenSetsSeconds}s`);
        if (b.edgeSizeMm) meta.push(`regleta ${b.edgeSizeMm}mm`);
        const cits = b.citations.map((c) => `${c.sourceId} (${c.chapter}, pp. ${c.pages})`).join('; ');
        lines.push(`  - **${b.name}** (${meta.join(' · ')})`);
        lines.push(`    - *Intensidad:* ${b.intensityPrescription}${b.targetGradeHint ? ` · *Grado:* ${b.targetGradeHint}` : ''}`);
        if (b.stopCriterion) {
          lines.push(`    - *Criterio de parada:* ${b.stopCriterion}`);
        }
        lines.push(`    - *Cues:* ${b.coachingCues.join(' ')}`);
        lines.push(`    - *Fuente:* ${cits}`);
      }
      lines.push('');
    }
  }

  if (plan.adaptationHistory && plan.adaptationHistory.length > 0) {
    lines.push('## 5. Historial de Ajustes Aplicados');
    for (const a of plan.adaptationHistory) {
      lines.push(`- **${a.appliedAt.slice(0, 10)}** [${a.flagId}] (Semanas ${a.affectedWeeks.join(', ')}): ${a.summary}`);
    }
    lines.push('');
  }

  return lines.join('\n');
}

export function exportCoachingBrief(
  profile: ClimberProfile,
  plan: MacrocyclePlan,
  logs: SessionLog[],
  benchmarks: BenchmarkEntry[],
  analytics: TrainingAnalytics
): string {
  const lines: string[] = [];
  lines.push(`# Resumen Técnico para Revisión con Coach — ${profile.name}`);
  lines.push(
    `- **Perfil:** ${DISCIPLINE_LABELS[profile.primaryDiscipline]} | ${AGE_CATEGORY_LABELS[profile.ageCategory]} | Vía ${profile.currentRouteGrade} (${profile.routeScale}) | Bloque ${profile.currentBoulderGrade} (${profile.boulderScale}) | Nivel: ${plan.climberTier}`
  );
  lines.push(`- **Objetivo:** ${profile.goalType}${profile.projectName ? ` (${profile.projectName} ${profile.projectTargetGrade ?? ''})` : ''}`);
  lines.push(`- **Plan activo:** ${plan.title} (${plan.totalWeeks} sem, modelo ${plan.periodizationModelName})`);
  if (profile.externalLoad?.otherSports.length) {
    lines.push(
      `- **Otros deportes:** ${profile.externalLoad.otherSports.map((s) => `${s.name} ${s.hoursPerWeek}h/sem (${s.intensity})`).join(' · ')} | Sueño ${profile.externalLoad.sleepHoursAvg}h`
    );
  }
  lines.push('');

  lines.push('## Estado de Carga y Distribución');
  lines.push(`- **Carga Aguda (7d):** ${analytics.acuteLoad7d} u.a. | **Crónica (28d):** ${analytics.chronicLoad28d} u.a. | **ACWR:** ${analytics.acwr} (${analytics.acwrZone})`);
  lines.push(`- **Adherencia:** ${analytics.adherencePct}% (${analytics.completedSessions}/${analytics.plannedSessionsToDate} sesiones)`);
  lines.push(
    `- **Reparto de tiempo real:** Escalada ${analytics.domainMinutes.climbingPct}% (${analytics.domainMinutes.climbing}m) · Fuerza General ${analytics.domainMinutes.strengthPct}% (${analytics.domainMinutes.strength}m) · Movilidad/Elasticidad ${analytics.domainMinutes.mobilityPct}% (${analytics.domainMinutes.mobility}m)`
  );
  lines.push('');

  lines.push('## Diagnóstico por 6 Áreas');
  for (const a of analytics.areaProfile) {
    lines.push(`- **${a.label}:** ${a.score}/100 [${a.status}] — ${a.measuredValue} (Ref: ${a.referenceTarget})`);
  }
  lines.push('');

  if (analytics.clinicalFlags.length > 0) {
    lines.push('## Alertas Activas');
    for (const f of analytics.clinicalFlags) {
      lines.push(`- **[${f.severity.toUpperCase()}] ${f.title}:** ${f.detail} -> *Acción:* ${f.action}`);
    }
    lines.push('');
  }

  if (analytics.benchmarkDeltas.length > 0) {
    lines.push('## Benchmarks Registrados');
    for (const b of analytics.benchmarkDeltas) {
      lines.push(`- **${b.label}:** ${b.initialValue} → ${b.latestValue} ${b.unit} (Δ ${b.delta >= 0 ? '+' : ''}${b.delta})`);
    }
    lines.push('');
  }

  const recentLogs = [...logs].sort((a, b) => b.loggedAt.localeCompare(a.loggedAt)).slice(0, 8);
  if (recentLogs.length > 0) {
    lines.push('## Últimas Sesiones Registradas');
    for (const l of recentLogs) {
      const extras = [
        l.sessionGrade ? `Nota ${l.sessionGrade}` : null,
        l.pain24hFollowUp !== undefined ? `Dolor 24h: ${l.pain24hFollowUp}/10` : null,
        l.morningRhrBpm !== undefined ? `RHR ${l.morningRhrBpm}bpm` : null,
        l.addedWeightKg !== undefined ? `lastre ${l.addedWeightKg}kg` : null,
        l.outdoorRockSession ? 'Roca exterior' : null,
      ]
        .filter(Boolean)
        .join(', ');
      lines.push(
        `- ${l.loggedAt.slice(0, 10)} [Sem ${l.weekNumber} · ${l.sessionType} · ${l.status}]: ${l.actualDurationMinutes}m, RPE ${l.rpe}/10 (sRPE ${l.srpeLoad ?? l.rpe * l.actualDurationMinutes}), dolor D:${l.fingerPain}/C:${l.elbowPain}/H:${l.shoulderPain}/LR:${l.lowerBackKneePain ?? 0}${extras ? `, ${extras}` : ''}${l.notes ? ` — "${l.notes}"` : ''}`
      );
    }
    lines.push('');
  }

  if (plan.adaptationHistory && plan.adaptationHistory.length > 0) {
    lines.push('## Ajustes Aplicados al Plan');
    for (const a of plan.adaptationHistory) {
      lines.push(`- ${a.appliedAt.slice(0, 10)} [${a.flagId}] Semanas ${a.affectedWeeks.join(', ')}: ${a.summary}`);
    }
  }

  return lines.join('\n');
}
