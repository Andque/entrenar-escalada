import { indexToGrade, parseGradeToIndex } from './grades.js';
import type {
  CitationRef,
  ClimberProfile,
  ClimbingSendEntry,
  DisciplinePyramidDiagnostic,
  GradeScale,
  PyramidBottleneck,
  PyramidDiagnostics,
  PyramidRecommendation,
  PyramidTierRow,
  SendDiscipline,
  TerrainStyle,
} from './types.js';

const ALL_TERRAIN_STYLES: TerrainStyle[] = ['slab', 'vertical', 'overhang', 'dynamic', 'mixed'];
const CORE_WALL_STYLES: TerrainStyle[] = ['slab', 'vertical', 'overhang', 'dynamic'];
const PYRAMID_TARGETS: Array<{ offset: 0 | -1 | -2 | -3; target: number }> = [
  { offset: 0, target: 1 },
  { offset: -1, target: 2 },
  { offset: -2, target: 4 },
  { offset: -3, target: 8 },
];

const CITATION_PYRAMID_BOOK08: CitationRef = {
  sourceId: 'book_08_self_coached_climber',
  chapter: 'Ch. 9: The Climbing Pyramid (1-2-4-8)',
  pages: '304-306',
  rationale: 'La pirámide 1-2-4-8 consolida el repertorio motor y táctico antes de consolidar un nuevo grado máximo.',
};

const CITATION_MENTAL_BOOK06: CitationRef = {
  sourceId: 'book_06_rock_warriors_way',
  chapter: 'Ch. 6 & 7: Decision Making, Falling & Commitment',
  pages: '107-120',
  rationale: 'Una brecha ≥3 grados entre a vista y ensayado suele señalar limitación táctica, de lectura o compromiso bajo incertidumbre.',
};

const CITATION_SKILLS_BOOK03: CitationRef = {
  sourceId: 'book_03_climbing_bible_practical',
  chapter: 'Ch. 2: Technique & Style Variety Drills',
  pages: '74-96',
  rationale: 'Entrenar estilos subrepresentados (placa, vertical, desplome, dinámico) amplía el vocabulario gestual y evita estancamientos.',
};

const STYLE_LABELS_ES: Record<TerrainStyle, string> = {
  slab: 'placa',
  vertical: 'vertical',
  overhang: 'desplome',
  dynamic: 'dinámico',
  mixed: 'mixto',
};

export interface PyramidWindowOptions {
  windowMonths?: number;
  referenceDate?: string;
}

function filterSendsByWindow(
  sends: ClimbingSendEntry[],
  options?: PyramidWindowOptions
): ClimbingSendEntry[] {
  const windowMonths = options?.windowMonths ?? 12;
  if (windowMonths <= 0 || sends.length === 0) return sends;

  const parsedDates = sends
    .map((s) => Date.parse(s.date))
    .filter((ms) => Number.isFinite(ms));
  const latestSendMs = parsedDates.length > 0 ? Math.max(...parsedDates) : Date.now();
  const explicitRefMs = options?.referenceDate ? Date.parse(options.referenceDate) : NaN;
  const refMs = Number.isFinite(explicitRefMs) ? explicitRefMs : Math.max(latestSendMs, Date.now());
  const cutoffMs = refMs - windowMonths * 30.4375 * 86_400_000;

  return sends.filter((s) => {
    const ms = Date.parse(s.date);
    if (!Number.isFinite(ms)) return true;
    return ms >= cutoffMs && ms <= refMs + 86_400_000;
  });
}

export function diagnoseDisciplinePyramid(
  sends: ClimbingSendEntry[],
  discipline: SendDiscipline,
  scale: GradeScale,
  options?: PyramidWindowOptions
): DisciplinePyramidDiagnostic {
  const windowed = filterSendsByWindow(sends, options);
  const filtered = windowed.filter((s) => s.discipline === discipline);
  const terrainStyleDistribution: Record<TerrainStyle, number> = {
    slab: 0,
    vertical: 0,
    overhang: 0,
    dynamic: 0,
    mixed: 0,
  };

  let styledCount = 0;
  for (const send of filtered) {
    if (send.terrainStyle) {
      terrainStyleDistribution[send.terrainStyle] =
        (terrainStyleDistribution[send.terrainStyle] ?? 0) + 1;
      styledCount++;
    }
  }

  if (filtered.length === 0) {
    return {
      discipline,
      scale,
      totalSends: 0,
      topGrade: null,
      topGradeIndex: null,
      bestRedpointGrade: null,
      bestRedpointIndex: null,
      bestOnsightOrFlashGrade: null,
      bestOnsightOrFlashIndex: null,
      onsightVsRedpointGap: null,
      onsightMentalFlag: false,
      tiers: [],
      baseCompletionPct: 0,
      terrainStyleDistribution,
      underrepresentedStyles: [],
      bottleneck: 'insufficient_data',
      summary: `Aún no hay encadenes registrados en ${discipline === 'route' ? 'vías' : 'bloque'}. Registra al menos 3 encadenes para diagnosticar la pirámide 1-2-4-8.`,
      recommendations: [
        {
          title: 'Construir registro inicial de pirámide 1-2-4-8',
          detail:
            'Anota tus encadenes recientes con grado, estilo (a vista/flash/ensayado) y tipo de terreno para detectar tu cuello de botella real.',
          suggestedProtocolIds: ['boulder_pyramids_1_2_4_8'],
          citations: [CITATION_PYRAMID_BOOK08],
        },
      ],
    };
  }

  const indexed = filtered.map((send) => ({
    send,
    gradeIndex: parseGradeToIndex(send.grade, scale),
  }));

  const topGradeIndex = indexed.reduce((m, item) => Math.max(m, item.gradeIndex), 0);
  const topGrade = indexToGrade(topGradeIndex, scale);

  const redpointItems = indexed.filter(
    (item) => item.send.style === 'redpoint' || item.send.style === 'repeat'
  );
  const bestRedpointIndex =
    redpointItems.length > 0
      ? redpointItems.reduce((m, item) => Math.max(m, item.gradeIndex), 0)
      : topGradeIndex;
  const bestRedpointGrade = indexToGrade(bestRedpointIndex, scale);

  const onsightItems = indexed.filter(
    (item) => item.send.style === 'onsight' || item.send.style === 'flash'
  );
  const bestOnsightOrFlashIndex =
    onsightItems.length > 0
      ? onsightItems.reduce((m, item) => Math.max(m, item.gradeIndex), 0)
      : null;
  const bestOnsightOrFlashGrade =
    bestOnsightOrFlashIndex !== null ? indexToGrade(bestOnsightOrFlashIndex, scale) : null;

  const onsightVsRedpointGap =
    bestOnsightOrFlashIndex !== null ? Math.max(0, topGradeIndex - bestOnsightOrFlashIndex) : null;
  const onsightMentalFlag = onsightVsRedpointGap !== null && onsightVsRedpointGap >= 3;

  // Build 4-tier pyramid (1-2-4-8)
  const tiers: PyramidTierRow[] = [];
  const usedIndices = new Set<number>();
  for (const { offset, target } of PYRAMID_TARGETS) {
    const idx = topGradeIndex + offset;
    if (idx < 0 || usedIndices.has(idx)) continue;
    usedIndices.add(idx);
    const actualCount = indexed.filter((item) => item.gradeIndex === idx).length;
    tiers.push({
      tierOffset: offset,
      gradeIndex: idx,
      gradeLabel: indexToGrade(idx, scale),
      targetCount: target,
      actualCount,
      deficit: Math.max(0, target - actualCount),
    });
  }

  const baseTiers = tiers.filter((t) => t.tierOffset < 0);
  const baseTargetTotal = baseTiers.reduce((sum, t) => sum + t.targetCount, 0);
  const baseActualCapped = baseTiers.reduce(
    (sum, t) => sum + Math.min(t.targetCount, t.actualCount),
    0
  );
  const baseCompletionPct =
    baseTargetTotal > 0 ? Math.round((baseActualCapped / baseTargetTotal) * 100) : 0;

  // Style asymmetry detection
  const underrepresentedStyles: TerrainStyle[] = [];
  let maxStyleShare = 0;
  if (styledCount >= 4) {
    for (const style of ALL_TERRAIN_STYLES) {
      maxStyleShare = Math.max(maxStyleShare, terrainStyleDistribution[style] / styledCount);
    }
    for (const style of CORE_WALL_STYLES) {
      const share = terrainStyleDistribution[style] / styledCount;
      if (terrainStyleDistribution[style] === 0 || (maxStyleShare >= 0.65 && share < 0.1)) {
        underrepresentedStyles.push(style);
      }
    }
  }
  const styleAsymmetryFlag =
    styledCount >= 4 && maxStyleShare >= 0.65 && underrepresentedStyles.length >= 1;

  const tier0 = tiers.find((t) => t.tierOffset === 0)?.actualCount ?? 0;
  const tierMinus1 = tiers.find((t) => t.tierOffset === -1)?.actualCount ?? 0;

  const flatCeilingFlag =
    (tier0 >= 3 && baseCompletionPct >= 55) ||
    (tier0 >= 2 && tierMinus1 >= 3 && baseCompletionPct >= 70);

  let bottleneck: PyramidBottleneck = 'balanced';
  if (filtered.length < 3) {
    bottleneck = 'insufficient_data';
  } else if (onsightMentalFlag && (baseCompletionPct >= 35 || tierMinus1 >= 1)) {
    bottleneck = 'onsight_mental_gap';
  } else if (baseCompletionPct < 55 && tier0 <= 2) {
    bottleneck = 'narrow_base';
  } else if (styleAsymmetryFlag) {
    bottleneck = 'style_asymmetry';
  } else if (flatCeilingFlag) {
    bottleneck = 'flat_ceiling';
  } else {
    bottleneck = 'balanced';
  }

  const recommendations: PyramidRecommendation[] = [];
  const discLabel = discipline === 'route' ? 'vías' : 'bloque';
  let summary = '';

  if (bottleneck === 'insufficient_data') {
    summary = `Solo ${filtered.length} encadene(s) en ${discLabel} (tope ${topGrade}). Registra al menos 3 encadenes para un diagnóstico completo de pirámide 1-2-4-8.`;
    recommendations.push({
      title: 'Completar mínimo de datos en el cuaderno de encadenes',
      detail: `Registra tus próximas salidas en ${discLabel} indicando estilo (onsight/flash/redpoint) y tipo de terreno.`,
      suggestedProtocolIds: ['boulder_pyramids_1_2_4_8'],
      citations: [CITATION_PYRAMID_BOOK08],
    });
  } else if (bottleneck === 'narrow_base') {
    const nextTier = tiers.find((t) => t.tierOffset < 0 && t.deficit > 0);
    summary = `Base estrecha (pirámide en aguja): tope ${topGrade}, pero solo ${baseCompletionPct}% de la base submáxima (-1/-2/-3) completada frente al modelo 1-2-4-8.`;
    recommendations.push({
      title: `Ensanchar la base en ${nextTier?.gradeLabel ?? 'grados -1/-2'}`,
      detail: `Prioriza acumular volumen de calidad en los escalones -1, -2 y -3 (${tiers
        .filter((t) => t.tierOffset < 0 && t.deficit > 0)
        .map((t) => `faltan ${t.deficit}× ${t.gradeLabel}`)
        .join(', ')}) antes de proyectar un grado superior.`,
      suggestedProtocolIds: ['boulder_pyramids_1_2_4_8', 'arc_aerobic_cap'],
      citations: [CITATION_PYRAMID_BOOK08, CITATION_SKILLS_BOOK03],
    });
  } else if (bottleneck === 'flat_ceiling') {
    const nextGrade = indexToGrade(topGradeIndex + 1, scale);
    summary = `Techo plano en ${topGrade} (${tier0} encadenes en el tope y ${baseCompletionPct}% de base 1-2-4-8 sólida). Tienes base de sobra para proyectar ${nextGrade}.`;
    recommendations.push({
      title: `Dar el salto a proyecto en ${nextGrade}`,
      detail: `Reserva 1–2 sesiones semanales a bloques/vías al límite (+1 grado: ${nextGrade}) con descansos completos (3–5 min) en lugar de acumular más volumen en tu zona de confort.`,
      suggestedProtocolIds: ['limit_bouldering', 'max_hang_7_10s'],
      citations: [CITATION_PYRAMID_BOOK08, CITATION_SKILLS_BOOK03],
    });
  } else if (bottleneck === 'onsight_mental_gap') {
    summary = `Brecha táctica/mental a vista vs ensayado de ${onsightVsRedpointGap} grados (tope ${topGrade} vs mejor a vista/flash ${bestOnsightOrFlashGrade}).`;
    recommendations.push({
      title: 'Reducir la brecha a vista (lectura, ritmo y compromiso)',
      detail: `Dedica 1 sesión semanal a escalada a vista/flash en ${indexToGrade(Math.max(0, topGradeIndex - 2), scale)}–${indexToGrade(Math.max(0, topGradeIndex - 1), scale)} con lectura previa de 2 min, visualización y práctica progresiva de caídas.`,
      suggestedProtocolIds: ['drill_redpoint_onsight_tactics', 'mental_progressive_falling'],
      citations: [CITATION_MENTAL_BOOK06, CITATION_PYRAMID_BOOK08],
    });
  } else if (bottleneck === 'style_asymmetry') {
    const missingText = underrepresentedStyles.map((s) => STYLE_LABELS_ES[s]).join(', ');
    summary = `Asimetría de estilo de terreno: concentración excesiva en un solo ángulo (${Math.round(maxStyleShare * 100)}%). Estilos infrarrepresentados: ${missingText}.`;
    recommendations.push({
      title: `Exposición semanal deliberada en ${missingText}`,
      detail: `Incluye al menos 30–40% del volumen semanal en ${missingText} durante el próximo mesociclo para equilibrar técnica de pies, posición de cadera y coordinación.`,
      suggestedProtocolIds: ['drill_silent_feet_glue_hands', 'drill_twist_flag_dropknee'],
      citations: [CITATION_SKILLS_BOOK03, CITATION_PYRAMID_BOOK08],
    });
  } else {
    summary = `Pirámide equilibrada en ${discLabel} (tope ${topGrade}, base ${baseCompletionPct}% completada${onsightVsRedpointGap !== null ? `, brecha a vista ${onsightVsRedpointGap} grados` : ''}).`;
    recommendations.push({
      title: 'Mantener equilibrio piramidal y preparar próximo pico',
      detail: `Tu distribución respeta el principio 1-2-4-8. Sigue alternando volumen variado con intentos puntuales en ${indexToGrade(topGradeIndex + 1, scale)}.`,
      suggestedProtocolIds: ['boulder_pyramids_1_2_4_8'],
      citations: [CITATION_PYRAMID_BOOK08],
    });
  }

  // Secondary cross-cutting flags so coach never misses an additional signal
  if (onsightMentalFlag && bottleneck !== 'onsight_mental_gap') {
    recommendations.push({
      title: `Atender brecha a vista (${onsightVsRedpointGap} grados)`,
      detail: `Además del cuello de botella principal, tu diferencia entre tope (${topGrade}) y mejor a vista/flash (${bestOnsightOrFlashGrade}) es ≥3 grados; añade lectura y compromiso a vista.`,
      suggestedProtocolIds: ['drill_redpoint_onsight_tactics', 'mental_progressive_falling'],
      citations: [CITATION_MENTAL_BOOK06, CITATION_PYRAMID_BOOK08],
    });
  }
  if (styleAsymmetryFlag && bottleneck !== 'style_asymmetry') {
    const missingText = underrepresentedStyles.map((s) => STYLE_LABELS_ES[s]).join(', ');
    recommendations.push({
      title: `Equilibrar terreno: falta ${missingText}`,
      detail: `Diversifica tus encadenes incorporando problemas o vías en ${missingText}.`,
      suggestedProtocolIds: ['drill_silent_feet_glue_hands'],
      citations: [CITATION_SKILLS_BOOK03],
    });
  }

  return {
    discipline,
    scale,
    totalSends: filtered.length,
    topGrade,
    topGradeIndex,
    bestRedpointGrade,
    bestRedpointIndex,
    bestOnsightOrFlashGrade,
    bestOnsightOrFlashIndex,
    onsightVsRedpointGap,
    onsightMentalFlag,
    tiers,
    baseCompletionPct,
    terrainStyleDistribution,
    underrepresentedStyles,
    bottleneck,
    summary,
    recommendations,
  };
}

export function computePyramidDiagnostics(
  sends: ClimbingSendEntry[],
  profile: Pick<ClimberProfile, 'routeScale' | 'boulderScale' | 'primaryDiscipline'>,
  options?: PyramidWindowOptions
): PyramidDiagnostics {
  const windowed = filterSendsByWindow(sends, options);
  const route = diagnoseDisciplinePyramid(windowed, 'route', profile.routeScale ?? 'french', {
    windowMonths: 0,
  });
  const boulder = diagnoseDisciplinePyramid(windowed, 'boulder', profile.boulderScale ?? 'font', {
    windowMonths: 0,
  });

  const preferred: SendDiscipline =
    profile.primaryDiscipline === 'boulder' ? 'boulder' : 'route';
  const primaryDiscipline: SendDiscipline =
    preferred === 'boulder'
      ? boulder.totalSends > 0 || route.totalSends === 0
        ? 'boulder'
        : 'route'
      : route.totalSends > 0 || boulder.totalSends === 0
        ? 'route'
        : 'boulder';

  const primaryDiag = primaryDiscipline === 'boulder' ? boulder : route;
  const sortedDates = windowed
    .map((s) => s.date)
    .filter(Boolean)
    .sort((a, b) => b.localeCompare(a));

  return {
    route,
    boulder,
    primaryDiscipline,
    primaryBottleneck: primaryDiag.bottleneck,
    totalSends: windowed.length,
    lastSendDate: sortedDates[0] ?? null,
  };
}
