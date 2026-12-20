import type {
  ClimbingSendEntry,
  PyramidBottleneck,
  PyramidDiagnosticReport,
  PyramidDiagnosticTier,
  SendDiscipline,
  SendEnvironment,
  TerrainStyle,
} from '../types.ts';
import { FONT_GRADES, FRENCH_GRADES } from './loadCalculator.ts';

export interface PyramidTierRow {
  grade: string;
  targetCount: number; // 1, 2, 4, 8
  actualCount: number;
  fillPct: number; // 0..100
  onsightOrFlashCount: number;
}

export interface SendPyramidReport {
  discipline: SendDiscipline;
  totalSends12m: number;
  topGrade: string | null;
  tiers: PyramidTierRow[];
  avgAttemptsTop: number;
  diagnosisStatus: 'empty' | 'solid' | 'steep' | 'flat_ready' | 'flat_plateau';
  diagnosisTitle: string;
  diagnosisDetail: string;
  citation: string;
}

function getScale(discipline: SendDiscipline): string[] {
  return discipline === 'route' ? FRENCH_GRADES : FONT_GRADES;
}

function normalizeGrade(grade: string, discipline: SendDiscipline): string {
  return discipline === 'route' ? grade.trim().toLowerCase() : grade.trim().toUpperCase();
}

export function isNewMaxGrade(
  send: Pick<ClimbingSendEntry, 'discipline' | 'grade'>,
  currentMaxGrade: string
): boolean {
  const scale = getScale(send.discipline);
  const sendIdx = scale.indexOf(normalizeGrade(send.grade, send.discipline));
  const curIdx = scale.indexOf(normalizeGrade(currentMaxGrade, send.discipline));
  return sendIdx > curIdx && sendIdx >= 0;
}

/**
 * Construye la Pirámide 1-2-4-8 de los últimos 12 meses y diagnostica la forma
 * según Dan M. Hague & Douglas Hunter (The Self-Coached Climber, Cap. 12, pp. 291–307).
 */
export function computeSendPyramid(
  sends: ClimbingSendEntry[],
  discipline: SendDiscipline,
  envFilter: 'all' | SendEnvironment = 'all',
  nowMs: number = Date.now()
): SendPyramidReport {
  const citation = 'Hague & Hunter (The Self-Coached Climber, Cap. 12, pp. 291–307)';
  const yearAgoMs = nowMs - 365 * 24 * 60 * 60 * 1000;
  const scale = getScale(discipline);

  const filtered = sends.filter((s) => {
    if (s.discipline !== discipline) return false;
    if (envFilter !== 'all' && s.environment !== envFilter) return false;
    const t = Date.parse(s.sentAt);
    return Number.isFinite(t) && t >= yearAgoMs;
  });

  if (filtered.length === 0) {
    return {
      discipline,
      totalSends12m: 0,
      topGrade: null,
      tiers: [],
      avgAttemptsTop: 0,
      diagnosisStatus: 'empty',
      diagnosisTitle: 'Aún sin encadenes en los últimos 12 meses',
      diagnosisDetail:
        'Pulsa "+ Encadene" para registrar tus vías o bloques y construir tu pirámide real 1-2-4-8.',
      citation,
    };
  }

  let maxIdx = -1;
  for (const s of filtered) {
    const idx = scale.indexOf(normalizeGrade(s.grade, discipline));
    if (idx > maxIdx) maxIdx = idx;
  }

  const targets = [1, 2, 4, 8];
  const tiers: PyramidTierRow[] = targets.map((targetCount, offset) => {
    const idx = Math.max(0, maxIdx - offset);
    const grade = scale[idx] || filtered[0].grade;
    const matching = filtered.filter(
      (s) => normalizeGrade(s.grade, discipline) === normalizeGrade(grade, discipline)
    );
    const actualCount = matching.length;
    const onsightOrFlashCount = matching.filter(
      (s) => s.style === 'onsight' || s.style === 'flash'
    ).length;
    return {
      grade,
      targetCount,
      actualCount,
      fillPct: Math.min(100, Math.round((actualCount / targetCount) * 100)),
      onsightOrFlashCount,
    };
  });

  const topGrade = scale[maxIdx] || filtered[0].grade;
  const topSends = filtered.filter(
    (s) => normalizeGrade(s.grade, discipline) === normalizeGrade(topGrade, discipline)
  );
  const avgAttemptsTop =
    topSends.length > 0
      ? Math.round((topSends.reduce((acc, s) => acc + Math.max(1, s.attempts || 1), 0) / topSends.length) * 10) /
        10
      : 1;

  const [t0, t1, t2, t3] = tiers;
  const baseComplete = t1.actualCount >= 2 && t2.actualCount >= 4 && t3.actualCount >= 8;
  const steepGaps = t1.actualCount < 2 || t2.actualCount < 2 || t3.actualCount < 4;

  let diagnosisStatus: SendPyramidReport['diagnosisStatus'] = 'solid';
  let diagnosisTitle = 'Pirámide equilibrada (1-2-4-8)';
  let diagnosisDetail =
    'Tu progresión de grados tiene una base sólida. Completa los huecos pendientes antes de atacar el siguiente techo.';

  if (t0.actualCount >= 2 && baseComplete) {
    if (avgAttemptsTop >= 10) {
      diagnosisStatus = 'flat_plateau';
      diagnosisTitle = `Pirámide plana · Estancamiento (${avgAttemptsTop} pegues/vía)`;
      diagnosisDetail =
        'Tienes mucha base pero tus encadenes techo requieren ≥10 intentos. Revisa tus Tests físicos para atacar tu debilidad principal (Hague p. 292).';
    } else {
      diagnosisStatus = 'flat_ready';
      diagnosisTitle = `Listo para subir de grado (media ${avgAttemptsTop} intentos)`;
      diagnosisDetail =
        'Base completa y encadenes techo en <10 intentos: estás listo para proyectar el siguiente subgrado (Hague p. 292).';
    }
  } else if (steepGaps) {
    diagnosisStatus = 'steep';
    diagnosisTitle = 'Pirámide empinada · Falta consolidar base';
    diagnosisDetail = `Te falta volumen en ${t1.grade} (${t1.actualCount}/2), ${t2.grade} (${t2.actualCount}/4) y ${t3.grade} (${t3.actualCount}/8). Consolida el escalón inferior antes de subir techo (Hague p. 304).`;
  }

  return {
    discipline,
    totalSends12m: filtered.length,
    topGrade,
    tiers,
    avgAttemptsTop,
    diagnosisStatus,
    diagnosisTitle,
    diagnosisDetail,
    citation,
  };
}

export const TERRAIN_STYLE_LABELS: Record<TerrainStyle, string> = {
  slab: 'Placa',
  vertical: 'Vertical',
  overhang: 'Desplome',
  dynamic: 'Dinámico',
  mixed: 'Mixto',
};

const CORE_TERRAIN_STYLES: TerrainStyle[] = ['slab', 'vertical', 'overhang', 'dynamic'];

/**
 * Diagnóstico avanzado de Pirámide 1-2-4-8 (Hague & Hunter, book_08 pp. 304–306):
 * - Compara conteos reales en top, -1, -2, -3 frente a 1-2-4-8
 * - Calcula brecha A Vista vs Ensayado (onsightVsRedpointGap)
 * - Detecta asimetrías de estilo de terreno (slab, vertical, overhang, dynamic, mixed)
 * - Clasifica el cuello de botella principal y recomienda foco de entrenamiento
 */
export function diagnosePyramid(
  sends: ClimbingSendEntry[],
  discipline: SendDiscipline,
  targetGrade?: string,
  windowMonths: number = 12,
  nowMs?: number
): PyramidDiagnosticReport {
  const citation = 'book_08_self_coached_climber (Hague & Hunter, pp. 304–306)';
  const scale = getScale(discipline);

  let latestSendMs = 0;
  for (const s of sends) {
    const t = Date.parse(s.sentAt || s.date || '');
    if (Number.isFinite(t) && t > latestSendMs) latestSendMs = t;
  }
  const anchorMs = nowMs !== undefined ? nowMs : Math.max(Date.now(), latestSendMs);
  const cutoffMs =
    windowMonths > 0
      ? anchorMs - Math.round((windowMonths / 12) * 365 * 24 * 60 * 60 * 1000)
      : -Infinity;

  const filtered = sends.filter((s) => {
    if (s.discipline !== discipline) return false;
    if (windowMonths > 0) {
      const t = Date.parse(s.sentAt || s.date || '');
      if (Number.isFinite(t) && t < cutoffMs) return false;
    }
    return true;
  });

  const terrainStyleCounts: Record<TerrainStyle, number> = {
    slab: 0,
    vertical: 0,
    overhang: 0,
    dynamic: 0,
    mixed: 0,
  };

  for (const s of filtered) {
    if (s.terrainStyle && s.terrainStyle in terrainStyleCounts) {
      terrainStyleCounts[s.terrainStyle] += 1;
    }
  }

  const normalizedTarget = targetGrade ? normalizeGrade(targetGrade, discipline) : null;
  const targetIdx = normalizedTarget ? scale.indexOf(normalizedTarget) : -1;

  if (filtered.length === 0) {
    return {
      discipline,
      targetGrade: targetIdx >= 0 ? scale[targetIdx] : null,
      topGrade: null,
      totalSends: 0,
      tiers: [],
      onsightGrade: null,
      redpointGrade: null,
      onsightVsRedpointGap: null,
      terrainStyleCounts,
      dominantStyle: null,
      weakestStyle: null,
      bottleneck: 'insufficient_data',
      bottleneckTitle: 'Datos insuficientes para diagnóstico 1-2-4-8',
      coachingInsight:
        'Aún no has registrado encadenes en esta disciplina. Registra tus vías o bloques con estilo de terreno para detectar cuellos de botella.',
      recommendedFocus:
        'Registra al menos 4–6 encadenes recientes (incluyendo estilo de terreno y modalidad a vista/RP).',
      citation,
    };
  }

  let maxSendIdx = -1;
  let maxOnsightIdx = -1;
  let maxRedpointIdx = -1;

  for (const s of filtered) {
    const idx = scale.indexOf(normalizeGrade(s.grade, discipline));
    if (idx < 0) continue;
    if (idx > maxSendIdx) maxSendIdx = idx;
    if (s.style === 'onsight' && idx > maxOnsightIdx) {
      maxOnsightIdx = idx;
    }
    if ((s.style === 'redpoint' || s.style === 'repeat') && idx > maxRedpointIdx) {
      maxRedpointIdx = idx;
    }
  }

  // If no explicit redpoint/repeat exists, max send is the reference ceiling
  if (maxRedpointIdx < 0 && maxSendIdx >= 0) {
    maxRedpointIdx = maxSendIdx;
  }

  const anchorIdx = targetIdx >= 0 ? Math.max(targetIdx, 0) : Math.max(maxSendIdx, 0);
  const topGrade = maxSendIdx >= 0 ? scale[maxSendIdx] : filtered[0].grade;
  const resolvedTargetGrade = scale[anchorIdx] || topGrade;

  const tierSpecs: Array<{ label: PyramidDiagnosticTier['label']; offset: number; targetCount: number }> = [
    { label: 'top', offset: 0, targetCount: 1 },
    { label: '-1', offset: 1, targetCount: 2 },
    { label: '-2', offset: 2, targetCount: 4 },
    { label: '-3', offset: 3, targetCount: 8 },
  ];

  const tiers: PyramidDiagnosticTier[] = tierSpecs.map(({ label, offset, targetCount }) => {
    const idx = Math.max(0, anchorIdx - offset);
    const grade = scale[idx] || resolvedTargetGrade;
    const matching = filtered.filter(
      (s) => normalizeGrade(s.grade, discipline) === normalizeGrade(grade, discipline)
    );
    const actualCount = matching.length;
    const onsightOrFlashCount = matching.filter(
      (s) => s.style === 'onsight' || s.style === 'flash'
    ).length;
    return {
      label,
      grade,
      targetCount,
      actualCount,
      deficit: Math.max(0, targetCount - actualCount),
      onsightOrFlashCount,
    };
  });

  const onsightGrade = maxOnsightIdx >= 0 ? scale[maxOnsightIdx] : null;
  const redpointGrade = maxRedpointIdx >= 0 ? scale[maxRedpointIdx] : null;
  const onsightVsRedpointGap =
    maxOnsightIdx >= 0 && maxRedpointIdx >= 0 ? Math.max(0, maxRedpointIdx - maxOnsightIdx) : null;

  // Analyze terrain style balance across core non-mixed styles
  const taggedCoreTotal = CORE_TERRAIN_STYLES.reduce((acc, st) => acc + terrainStyleCounts[st], 0);
  let dominantStyle: TerrainStyle | null = null;
  let weakestStyle: TerrainStyle | null = null;
  let maxStyleShare = 0;
  let zeroCoreCount = 0;

  if (taggedCoreTotal > 0) {
    let maxVal = -1;
    let minVal = Infinity;
    for (const st of CORE_TERRAIN_STYLES) {
      const cnt = terrainStyleCounts[st];
      if (cnt === 0) zeroCoreCount += 1;
      if (cnt > maxVal) {
        maxVal = cnt;
        dominantStyle = st;
      }
      if (cnt < minVal) {
        minVal = cnt;
        weakestStyle = st;
      }
    }
    maxStyleShare = maxVal / taggedCoreTotal;
  }

  const [t0, t1, t2, t3] = tiers;
  const baseComplete = t1.actualCount >= 2 && t2.actualCount >= 4 && t3.actualCount >= 8;
  const hasStyleAsymmetry =
    taggedCoreTotal >= 4 && maxStyleShare >= 0.7 && zeroCoreCount >= 1;
  const hasOnsightGap = onsightVsRedpointGap !== null && onsightVsRedpointGap >= 3;

  let bottleneck: PyramidBottleneck = 'balanced';
  let bottleneckTitle = 'Pirámide equilibrada (1-2-4-8)';
  let coachingInsight = `Base sólida bajo ${resolvedTargetGrade} sin brechas marcadas de estilo ni lectura a vista.`;
  let recommendedFocus =
    'Mantén el equilibrio entre volumen submáximo (-1/-2) y sesiones de calidad en el grado techo.';

  if (baseComplete && (t0.actualCount === 0 || t0.actualCount >= 2)) {
    bottleneck = 'flat_ceiling';
    bottleneckTitle =
      t0.actualCount === 0
        ? `Techo plano · Listo para atacar ${resolvedTargetGrade}`
        : `Pirámide plana · Listo para subir el techo por encima de ${resolvedTargetGrade}`;
    coachingInsight =
      `Has consolidado sobradamente la base (${t1.grade}: ${t1.actualCount}/2, ${t2.grade}: ${t2.actualCount}/4, ${t3.grade}: ${t3.actualCount}/8), pero te falta empujar el límite máximo.`;
    recommendedFocus =
      'Dedica 1–2 sesiones semanales en fresco a proyectar movimientos límite (+1 subgrado) con descansos completos ≥4 min.';
  } else if (hasOnsightGap) {
    bottleneck = 'onsight_mental_gap';
    bottleneckTitle = `Brecha A Vista vs Ensayado (${onsightVsRedpointGap} subgrados)`;
    coachingInsight = `Tu techo ensayado (${redpointGrade}) supera en ${onsightVsRedpointGap} subgrados a tu grado a vista (${onsightGrade}). Indica cuello de botella de lectura, visualización o confianza en el primer pegue.`;
    recommendedFocus =
      'Introduce lectura dual (30–60 s desde el suelo), práctica de caídas controladas y bloques/vías a vista en -1/-2 con ritmo fluido.';
  } else if (hasStyleAsymmetry && dominantStyle && weakestStyle) {
    bottleneck = 'style_asymmetry';
    bottleneckTitle = `Asimetría de estilo (${Math.round(maxStyleShare * 100)}% ${TERRAIN_STYLE_LABELS[dominantStyle]})`;
    coachingInsight = `La mayoría de tus encadenes etiquetados se concentran en ${TERRAIN_STYLE_LABELS[dominantStyle]} con déficit claro en ${TERRAIN_STYLE_LABELS[weakestStyle]}.`;
    recommendedFocus = `Programa al menos el 40% de tu volumen -2/-3 en ${TERRAIN_STYLE_LABELS[weakestStyle]} para cerrar la brecha estilística antes del objetivo.`;
  } else if (t1.actualCount < 2 || t2.actualCount < 4 || t3.actualCount < 8) {
    bottleneck = 'narrow_base';
    bottleneckTitle = 'Base estrecha · Falta volumen 1-2-4-8';
    coachingInsight = `Faltan encadenes en los escalones de soporte: ${t1.grade} (${t1.actualCount}/2), ${t2.grade} (${t2.actualCount}/4), ${t3.grade} (${t3.actualCount}/8).`;
    recommendedFocus = `Consolida primero ${t1.deficit > 0 ? `${t1.deficit} en ${t1.grade}` : ''}${t1.deficit > 0 && t2.deficit > 0 ? ' y ' : ''}${t2.deficit > 0 ? `${t2.deficit} en ${t2.grade}` : ''}${t1.deficit === 0 && t2.deficit === 0 ? `${t3.deficit} en ${t3.grade}` : ''} para ensanchar la pirámide (Hague & Hunter pp. 304–306).`;
  }

  return {
    discipline,
    targetGrade: resolvedTargetGrade,
    topGrade,
    totalSends: filtered.length,
    tiers,
    onsightGrade,
    redpointGrade,
    onsightVsRedpointGap,
    terrainStyleCounts,
    dominantStyle,
    weakestStyle,
    bottleneck,
    bottleneckTitle,
    coachingInsight,
    recommendedFocus,
    citation,
  };
}
