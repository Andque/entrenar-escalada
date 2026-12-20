import React, { useMemo, useState, useRef, useEffect } from 'react';
import { useLanguage } from '../contexts/LanguageContext';
import { getHaversineDistanceKm } from '../utils/gpxUtils';
import { GpxPoint } from '../schemas/activitySchema';

interface ElevationProfileProps {
  track: GpxPoint[];
  onHoverPoint?: (point: (GpxPoint & { distanceKm: number; slopePct?: number; speedKmh?: number }) | null) => void;
  onClickPoint?: (point: (GpxPoint & { distanceKm: number; slopePct?: number; speedKmh?: number }) | null, index?: number) => void;
  activityAvgSpeed?: number;
  lockedIndex?: number | null;
  onLockedIndexChange?: (index: number | null) => void;
  isSynthetic?: boolean;
  userElevationGain?: number;
  userDistance?: number | string;
  technicalMetrics?: {
    grade?: string;
    sent?: string;
    attempts?: string;
    pitches?: number;
    pitchesLed?: string;
    style?: string;
  };
}

const LOCALIZED_TEXTS = {
  es: {
    elevation: 'Elevación',
    speed: 'Velocidad',
    slope: 'Pendiente',
    distance: 'Distancia',
    time: 'Tiempo',
    avgSpeed: 'Vel. Media',
    maxSpeed: 'Vel. Máx',
    maxSlope: 'Pendiente Máx.',
    minSlope: 'Pendiente Mín.',
    maxSlopeShort: 'Máx',
    minSlopeShort: 'Mín',
    min: 'Mín',
    max: 'Máx',
    avg: 'Med',
    gain: 'Desnivel (+)',
    loss: 'Desnivel (-)',
    avgSlope: 'Pendiente media',
    total: 'Total',
    speedLabel: 'Ritmo / Vel',
    noGpsData: 'Actividad sin track GPS',
    technicalSummary: 'Métricas Técnicas de Escalada',
    estimated: 'Estimado',
    realGps: 'GPS Real',
    layers: 'Capas de gráfica',
    layerElevation: 'Altitud',
    layerSpeed: 'Velocidad',
    layerSlope: 'Pendiente',
    superimposed: 'Superposición activa',
    overlayHint: 'Activa o desactiva capas para superponerlas en la misma gráfica',
    altitudeUnit: 'm',
    speedUnit: 'km/h',
    distanceUnit: 'km',
    clearPoint: 'Liberar punto fijado',
    pinnedPoint: 'Punto fijado',
    continuousLine: 'Línea continua',
    baselineZero: 'Línea base (0%)',
    zoomIn: 'Acercar',
    zoomOut: 'Alejar',
    resetZoom: 'Restablecer zoom',
    zoomHint: 'Pellizca con 2 dedos para ampliar el eje X',
  },
  en: {
    elevation: 'Elevation',
    speed: 'Speed',
    slope: 'Slope',
    distance: 'Distance',
    time: 'Time',
    avgSpeed: 'Avg Speed',
    maxSpeed: 'Max Speed',
    maxSlope: 'Max Slope',
    minSlope: 'Min Slope',
    maxSlopeShort: 'Max',
    minSlopeShort: 'Min',
    min: 'Min',
    max: 'Max',
    avg: 'Avg',
    gain: 'Elev. Gain (+)',
    loss: 'Elev. Loss (-)',
    avgSlope: 'Avg Slope',
    total: 'Total',
    speedLabel: 'Pace / Speed',
    noGpsData: 'Activity without GPS track',
    technicalSummary: 'Climbing Technical Metrics',
    estimated: 'Estimated',
    realGps: 'Real GPS',
    layers: 'Graph Layers',
    layerElevation: 'Altitude',
    layerSpeed: 'Speed',
    layerSlope: 'Slope',
    superimposed: 'Overlay active',
    overlayHint: 'Toggle layers to superimpose them on the same graph',
    altitudeUnit: 'm',
    speedUnit: 'km/h',
    distanceUnit: 'km',
    clearPoint: 'Clear pinned point',
    pinnedPoint: 'Pinned point',
    continuousLine: 'Continuous line',
    baselineZero: 'Baseline (0%)',
    zoomIn: 'Zoom in',
    zoomOut: 'Zoom out',
    resetZoom: 'Reset zoom',
    zoomHint: 'Pinch with 2 fingers to zoom X axis',
  },
  fr: {
    elevation: 'Élévation',
    speed: 'Vitesse',
    slope: 'Pente',
    distance: 'Distance',
    time: 'Temps',
    avgSpeed: 'Vit. Moyenne',
    maxSpeed: 'Vit. Max',
    maxSlope: 'Pente Max',
    minSlope: 'Pente Min',
    maxSlopeShort: 'Max',
    minSlopeShort: 'Min',
    min: 'Min',
    max: 'Max',
    avg: 'Moy',
    gain: 'Dénivelé (+)',
    loss: 'Dénivelé (-)',
    avgSlope: 'Pente moyenne',
    total: 'Total',
    speedLabel: 'Allure / Vit',
    noGpsData: 'Activité sans trace GPS',
    technicalSummary: 'Métriques Techniques d’Escalade',
    estimated: 'Estimé',
    realGps: 'GPS Réel',
    layers: 'Couches du graphique',
    layerElevation: 'Altitude',
    layerSpeed: 'Vitesse',
    layerSlope: 'Pente',
    superimposed: 'Superposition active',
    overlayHint: 'Basculez les couches pour les superposer sur le même graphique',
    altitudeUnit: 'm',
    speedUnit: 'km/h',
    distanceUnit: 'km',
    clearPoint: 'Libérer le point fixé',
    pinnedPoint: 'Point fixé',
    continuousLine: 'Ligne continue',
    baselineZero: 'Ligne de base (0%)',
    zoomIn: 'Zoom avant',
    zoomOut: 'Zoom arrière',
    resetZoom: 'Réinitialiser',
    zoomHint: 'Pincez avec 2 doigts pour zoomer sur l’axe X',
  }
};

function decimateTrackPoints<T extends { lat: number; lng: number }>(points: T[], maxPoints = 1200): T[] {
  if (!points || points.length <= 1500) return points;
  const total = points.length;
  const step = (total - 1) / (maxPoints - 1);
  const result: T[] = [];
  result.push(points[0]);
  for (let i = 1; i < maxPoints - 1; i++) {
    const idx = Math.round(i * step);
    result.push(points[idx]);
  }
  result.push(points[total - 1]);
  return result;
}

export default function ElevationProfile({
  track,
  onHoverPoint,
  onClickPoint,
  activityAvgSpeed,
  lockedIndex = null,
  onLockedIndexChange,
  isSynthetic = false,
  userElevationGain,
  userDistance,
  technicalMetrics,
}: ElevationProfileProps) {
  const { language } = useLanguage();
  const currentLang = language === 'en' ? 'en' : (language === 'fr' ? 'fr' : 'es');
  const txt = LOCALIZED_TEXTS[currentLang];

  const svgRef = useRef<SVGSVGElement>(null);
  const [hoverIndex, setHoverIndex] = useState<number | null>(null);
  const rafHoverRef = useRef<number | null>(null);

  // Adaptive track decimation for high point counts
  const effectiveTrack = useMemo(() => {
    if (!track || track.length <= 1500) return track;
    return decimateTrackPoints(track, 1200);
  }, [track]);

  useEffect(() => {
    return () => {
      if (rafHoverRef.current !== null) {
        cancelAnimationFrame(rafHoverRef.current);
      }
    };
  }, []);

  // Dynamic detection of dark / light theme for SVG render colors
  const [isDarkMode, setIsDarkMode] = useState<boolean>(() => {
    if (typeof document !== 'undefined') {
      return document.documentElement.classList.contains('dark');
    }
    return false;
  });

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const updateTheme = () => {
      setIsDarkMode(document.documentElement.classList.contains('dark'));
    };
    updateTheme();

    window.addEventListener('theme-change', updateTheme);
    window.addEventListener('storage', updateTheme);

    const observer = new MutationObserver((mutations) => {
      for (const m of mutations) {
        if (m.attributeName === 'class') {
          updateTheme();
        }
      }
    });
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });

    return () => {
      window.removeEventListener('theme-change', updateTheme);
      window.removeEventListener('storage', updateTheme);
      observer.disconnect();
    };
  }, []);

  // Check if track has any valid elevation
  const hasAnyElevation = useMemo(() => {
    return effectiveTrack && effectiveTrack.some(p => p && p.ele !== undefined && !isNaN(p.ele));
  }, [effectiveTrack]);

  // Check if track has valid timestamps
  const hasRealTime = useMemo(() => {
    return effectiveTrack && effectiveTrack.some(p => p && p.time !== undefined && !isNaN(Date.parse(p.time)));
  }, [effectiveTrack]);

  // Parse and enrich track coordinates with distance, elevation, slope and speed
  const dataEnriched = useMemo(() => {
    if (!effectiveTrack || effectiveTrack.length === 0) return [];

    // 1. Process elevations: interpolate missing elevations from neighbors without setting 0
    let lastKnownEle: number | undefined = undefined;
    for (const p of effectiveTrack) {
      if (p.ele !== undefined && !isNaN(p.ele)) {
        lastKnownEle = p.ele;
        break;
      }
    }

    const baseData = effectiveTrack.map((p, index) => {
      let ele = p.ele;
      let isEstimatedEle = false;

      if (ele === undefined || isNaN(ele)) {
        ele = lastKnownEle;
        isEstimatedEle = true;
      } else {
        lastKnownEle = ele;
      }

      return {
        ...p,
        originalIndex: index,
        ele: ele,
        isEstimatedEle,
      };
    });

    // 2. Cumulative distance & noise-filtered vertical gain & loss (deadband hysteresis threshold = 3.0m)
    let cumulativeDistance = 0;
    let filteredGain = 0;
    let filteredLoss = 0;
    let lastSignificantEle = baseData[0]?.ele;

    const pointsWithDist = baseData.map((p, i) => {
      if (i > 0) {
        const prev = baseData[i - 1];
        const segDist = getHaversineDistanceKm(prev.lat, prev.lng, p.lat, p.lng);
        cumulativeDistance += segDist;

        if (p.ele !== undefined && lastSignificantEle !== undefined) {
          const eleDelta = p.ele - lastSignificantEle;
          if (eleDelta >= 3.0) { // Only register positive gain if step is >= 3m to eliminate GPS jitter
            filteredGain += eleDelta;
            lastSignificantEle = p.ele;
          } else if (eleDelta <= -3.0) {
            filteredLoss += Math.abs(eleDelta);
            lastSignificantEle = p.ele;
          }
        }
      }
      return {
        ...p,
        distanceKm: cumulativeDistance,
        verticalGainCumulative: filteredGain,
        verticalLossCumulative: filteredLoss,
      };
    });

    // 3. Time elapsed
    let startTimeMs = 0;
    if (hasRealTime) {
      const firstWithTime = track.find(p => p.time !== undefined && !isNaN(Date.parse(p.time)));
      if (firstWithTime && firstWithTime.time) {
        startTimeMs = Date.parse(firstWithTime.time);
      }
    }

    const speedFallback = activityAvgSpeed && activityAvgSpeed > 0 ? activityAvgSpeed : 4.5;

    const pointsWithTime = pointsWithDist.map((p) => {
      let elapsedMs = 0;
      if (hasRealTime && p.time) {
        const currentMs = Date.parse(p.time);
        if (!isNaN(currentMs)) {
          elapsedMs = Math.max(0, currentMs - startTimeMs);
        }
      } else {
        elapsedMs = (p.distanceKm / speedFallback) * 3600 * 1000;
      }

      const totalSeconds = Math.floor(elapsedMs / 1000);
      const hours = Math.floor(totalSeconds / 3600);
      const minutes = Math.floor((totalSeconds % 3600) / 60);
      const seconds = totalSeconds % 60;
      const timeStr = `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;

      return {
        ...p,
        elapsedMs,
        timeStr,
        hasRealTime,
      };
    });

    // 4. Smooth continuous slope & speed with distance-aware window and moving average
    const N = pointsWithTime.length;
    const rawEnriched = pointsWithTime.map((p, i) => {
      // Look backward and forward until reaching ~20 meters distance or max 4 points
      let prevIdx = Math.max(0, i - 1);
      while (prevIdx > 0 && (p.distanceKm - pointsWithTime[prevIdx].distanceKm) < 0.015 && (i - prevIdx) < 4) {
        prevIdx--;
      }
      let nextIdx = Math.min(N - 1, i + 1);
      while (nextIdx < N - 1 && (pointsWithTime[nextIdx].distanceKm - p.distanceKm) < 0.015 && (nextIdx - i) < 4) {
        nextIdx++;
      }

      const pPrev = pointsWithTime[prevIdx];
      const pNext = pointsWithTime[nextIdx];
      const distDelta = pNext.distanceKm - pPrev.distanceKm;

      // Continuous slope %
      let slopePct = 0;
      if (distDelta > 0.005 && pNext.ele !== undefined && pPrev.ele !== undefined) {
        const eleDelta = pNext.ele - pPrev.ele;
        slopePct = (eleDelta / (distDelta * 1000)) * 100;
        slopePct = Math.max(-55, Math.min(55, slopePct));
      }

      // Speed km/h: prioritize native point speed, otherwise compute smooth rate, or adjust by slope
      let speedKmh = 0;
      if (p.speedKmh !== undefined && !isNaN(p.speedKmh) && p.speedKmh > 0) {
        speedKmh = p.speedKmh;
      } else if (hasRealTime) {
        const timeDeltaMs = pNext.elapsedMs - pPrev.elapsedMs;
        if (timeDeltaMs > 1000 && distDelta > 0) {
          speedKmh = distDelta / (timeDeltaMs / (1000 * 60 * 60));
        }
      } else if (activityAvgSpeed && activityAvgSpeed > 0) {
        const slopeFactor = Math.max(0.4, Math.min(1.6, 1 - (slopePct / 60)));
        speedKmh = activityAvgSpeed * slopeFactor;
      }

      return {
        ...p,
        slopePct,
        speedKmh: Math.max(0, Math.min(120, isNaN(speedKmh) ? 0 : speedKmh)),
      };
    });

    // 5. Apply smooth moving average to ensure a pristine continuous line without sudden jagged artifacts
    return rawEnriched.map((p, i, arr) => {
      const p0 = arr[Math.max(0, i - 1)].slopePct;
      const p1 = p.slopePct;
      const p2 = arr[Math.min(arr.length - 1, i + 1)].slopePct;
      const smoothSlope = Math.round((p0 * 0.25 + p1 * 0.5 + p2 * 0.25) * 10) / 10;
      return {
        ...p,
        slopePct: smoothSlope,
      };
    });
  }, [track, activityAvgSpeed, hasRealTime]);

  const totalDistance = dataEnriched.length > 0 ? dataEnriched[dataEnriched.length - 1].distanceKm : 0;
  const totalVerticalGain = dataEnriched.length > 0 ? dataEnriched[dataEnriched.length - 1].verticalGainCumulative : (userElevationGain || 0);
  const totalVerticalLoss = dataEnriched.length > 0 ? (dataEnriched[dataEnriched.length - 1].verticalLossCumulative ?? 0) : 0;

  // Single-pass O(N) calculation of all summary metrics to prevent array allocations and call-stack limits on mobile
  const summaryStats = useMemo(() => {
    let maxEle = -Infinity;
    let minEle = Infinity;
    let sumEle = 0;
    let countEle = 0;

    let maxSlopePct = -Infinity;
    let minSlopePct = Infinity;
    let maxSlope = 0;

    let maxSpeedKmh = -Infinity;
    let minSpeedKmh = Infinity;
    let sumSpeed = 0;
    let countSpeed = 0;

    let distClimbingKm = 0;
    let distDescendingKm = 0;
    let distFlatKm = 0;

    for (let i = 0; i < dataEnriched.length; i++) {
      const d = dataEnriched[i];
      if (d.ele !== undefined && !isNaN(d.ele)) {
        if (d.ele > maxEle) maxEle = d.ele;
        if (d.ele < minEle) minEle = d.ele;
        sumEle += d.ele;
        countEle++;
      }
      if (d.slopePct !== undefined && !isNaN(d.slopePct)) {
        if (d.slopePct > maxSlopePct) maxSlopePct = d.slopePct;
        if (d.slopePct < minSlopePct) minSlopePct = d.slopePct;
        const absSlope = Math.abs(d.slopePct);
        if (absSlope > maxSlope) maxSlope = absSlope;
      }
      if (d.speedKmh !== undefined && !isNaN(d.speedKmh)) {
        if (d.speedKmh > maxSpeedKmh) maxSpeedKmh = d.speedKmh;
        if (d.speedKmh < minSpeedKmh) minSpeedKmh = d.speedKmh;
        sumSpeed += d.speedKmh;
        countSpeed++;
      }
      if (i > 0) {
        const prev = dataEnriched[i - 1];
        const segDist = Math.max(0, d.distanceKm - prev.distanceKm);
        const slope = d.slopePct ?? 0;
        if (slope > 0.5) {
          distClimbingKm += segDist;
        } else if (slope < -0.5) {
          distDescendingKm += segDist;
        } else {
          distFlatKm += segDist;
        }
      }
    }

    // Mathematically rigorous outdoor grade calculation:
    // Pendiente media de subida (%) = (Desnivel positivo total / Distancia recorrida subiendo) * 100
    const avgClimbSlopePct = distClimbingKm > 0.05 && totalVerticalGain > 5
      ? (totalVerticalGain / (distClimbingKm * 1000)) * 100
      : (totalDistance > 0 && totalVerticalGain > 5 ? (totalVerticalGain / (totalDistance * 1000)) * 100 : 0);

    // Pendiente media de bajada (%) = (Desnivel negativo total / Distancia recorrida bajando) * 100
    const avgDescentSlopePct = distDescendingKm > 0.05 && totalVerticalLoss > 5
      ? (totalVerticalLoss / (distDescendingKm * 1000)) * 100
      : (totalDistance > 0 && totalVerticalLoss > 5 ? (totalVerticalLoss / (totalDistance * 1000)) * 100 : 0);

    return {
      maxEle: countEle > 0 ? maxEle : 0,
      minEle: countEle > 0 ? minEle : 0,
      avgEle: countEle > 0 ? Math.round(sumEle / countEle) : 0,
      maxSlopePct: maxSlopePct !== -Infinity ? maxSlopePct : 0,
      minSlopePct: minSlopePct !== Infinity ? minSlopePct : 0,
      avgClimbSlopePct: Math.round(avgClimbSlopePct * 10) / 10,
      avgDescentSlopePct: Math.round(avgDescentSlopePct * 10) / 10,
      avgSlopePct: Math.round(avgClimbSlopePct * 10) / 10,
      distClimbingKm: Math.round(distClimbingKm * 10) / 10,
      distDescendingKm: Math.round(distDescendingKm * 10) / 10,
      maxSlope,
      maxSpeedKmh: countSpeed > 0 ? maxSpeedKmh : 0,
      minSpeedKmh: countSpeed > 0 ? minSpeedKmh : 0,
      avgSpeedKmh: activityAvgSpeed && activityAvgSpeed > 0
        ? activityAvgSpeed
        : (countSpeed > 0 ? Math.round((sumSpeed / countSpeed) * 10) / 10 : 0),
    };
  }, [dataEnriched, activityAvgSpeed, totalVerticalGain, totalVerticalLoss, totalDistance]);

  const {
    maxEle,
    minEle,
    avgEle,
    maxSlopePct,
    minSlopePct,
    avgClimbSlopePct,
    avgDescentSlopePct,
    maxSlope,
    maxSpeedKmh,
    avgSpeedKmh
  } = summaryStats;

  const hasElevationData = hasAnyElevation && maxEle !== minEle;
  const hasSpeedData = hasRealTime || Boolean(activityAvgSpeed && activityAvgSpeed > 0) || maxSpeedKmh > 0;
  const hasSlopeData = hasElevationData && maxSlope > 0.5 && dataEnriched.length > 3;
  const hasDistanceData = totalDistance > 0.02 || (userDistance && Number(userDistance) > 0);

  // Active layers selection: elevation, speed, slope
  // By default, if elevation is available we enable it. If speed is available, user can toggle and overlay both.
  const [activeLayers, setActiveLayers] = useState<('elevation' | 'speed' | 'slope')[]>(() => {
    const initial: ('elevation' | 'speed' | 'slope')[] = [];
    if (hasElevationData) initial.push('elevation');
    if (hasSpeedData && !hasElevationData) initial.push('speed');
    return initial.length > 0 ? initial : (hasElevationData ? ['elevation'] : ['speed']);
  });

  useEffect(() => {
    if (hasElevationData && activeLayers.length === 0) {
      setActiveLayers(['elevation']);
    }
  }, [hasElevationData, activeLayers.length]);

  const toggleLayer = (key: 'elevation' | 'speed' | 'slope') => {
    if (activeLayers.includes(key)) {
      // Prevent disabling the last active layer so the graph is never blank
      if (activeLayers.length > 1) {
        setActiveLayers(activeLayers.filter(l => l !== key));
      }
    } else {
      setActiveLayers([...activeLayers, key]);
    }
  };

  const width = 1000;
  const height = 230;
  const yTop = 14;
  const yBottom = height - 20;

  const hasEleLayer = activeLayers.includes('elevation');
  const hasSpeedLayer = activeLayers.includes('speed');
  const hasSlopeLayer = activeLayers.includes('slope');

  // Tighten margins to maximize horizontal graph space while leaving room for axis labels
  const xStart = hasEleLayer ? 58 : 46;
  const hasSecondaryAxis = hasSpeedLayer || (hasSlopeLayer && hasEleLayer);
  const xEnd = (hasEleLayer && hasSecondaryAxis) ? width - 58 : (hasSecondaryAxis ? width - 46 : width - 16);

  const BOUNDS = useMemo(() => {
    if (dataEnriched.length === 0) {
      return {
        elevation: { min: 0, max: 100, range: 100 },
        speed: { min: 0, max: 20, range: 20 },
        slope: { min: -10, max: 10, range: 20 },
      };
    }
    const diff = Math.max(0.1, maxEle - minEle);
    // Tight 1.5% padding so the internal curve fills the vertical bounds with precision and no dead space
    const pad = Math.max(1, diff * 0.015);
    const minVal = Math.max(0, Math.floor(minEle - pad));
    const maxVal = Math.ceil(maxEle + pad);

    const maxSpeed = dataEnriched.reduce((m, d) => Math.max(m, d.speedKmh || 0), 0);
    const maxSpeedVal = Math.max(5, Math.ceil(maxSpeed * 1.03));

    const maxSlopeVal = Math.max(5, Math.ceil(maxSlope * 1.03));

    return {
      elevation: { min: minVal, max: maxVal, range: Math.max(1, maxVal - minVal) },
      speed: { min: 0, max: maxSpeedVal, range: maxSpeedVal },
      slope: { min: -maxSlopeVal, max: maxSlopeVal, range: maxSlopeVal * 2 },
    };
  }, [dataEnriched, maxEle, minEle, maxSlope]);

  // Handle climbing routes without GPS track
  if ((!track || track.length === 0) && technicalMetrics) {
    return (
      <div className="flex flex-col gap-3 w-full bg-surface-container-low p-4 sm:p-5 rounded-2xl border border-outline-variant/20 text-on-surface transition-colors">
        <div className="flex items-center justify-between border-b border-outline-variant/15 pb-3">
          <div className="flex items-center gap-2 text-amber-500 dark:text-amber-400">
            <span className="material-symbols-outlined text-lg">landscape</span>
            <span className="text-xs font-bold uppercase tracking-wider">{txt.technicalSummary}</span>
          </div>
          <span className="text-[11px] px-2 py-0.5 rounded bg-surface-container-highest text-on-surface-variant font-semibold">
            {txt.noGpsData}
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
          {technicalMetrics.grade && (
            <div className="p-3 bg-surface-container-lowest rounded-xl border border-outline-variant/15 shadow-2xs">
              <span className="text-[10px] text-on-surface-variant block font-semibold">Grado / Dificultad</span>
              <span className="text-base font-black text-amber-600 dark:text-amber-400">{technicalMetrics.grade}</span>
            </div>
          )}
          {technicalMetrics.sent && (
            <div className="p-3 bg-surface-container-lowest rounded-xl border border-outline-variant/15 shadow-2xs">
              <span className="text-[10px] text-on-surface-variant block font-semibold">Estado de Encadene</span>
              <span className="text-base font-black text-emerald-600 dark:text-emerald-400">{technicalMetrics.sent}</span>
            </div>
          )}
          {technicalMetrics.pitches !== undefined && technicalMetrics.pitches > 1 && (
            <div className="p-3 bg-surface-container-lowest rounded-xl border border-outline-variant/15 shadow-2xs">
              <span className="text-[10px] text-on-surface-variant block font-semibold">Largos (Pitches)</span>
              <span className="text-base font-black text-blue-600 dark:text-blue-400">
                {technicalMetrics.pitches} {technicalMetrics.pitchesLed ? `(${technicalMetrics.pitchesLed} de primero)` : ''}
              </span>
            </div>
          )}
          {technicalMetrics.style && (
            <div className="p-3 bg-surface-container-lowest rounded-xl border border-outline-variant/15 shadow-2xs">
              <span className="text-[10px] text-on-surface-variant block font-semibold">Estilo</span>
              <span className="text-base font-black text-purple-600 dark:text-purple-400">{technicalMetrics.style}</span>
            </div>
          )}
        </div>
      </div>
    );
  }

  if (dataEnriched.length === 0) return null;

  // Zoom state for X axis
  const [zoomRange, setZoomRange] = useState<{ startKm: number; endKm: number } | null>(null);

  // Reset zoom whenever track or distance changes
  useEffect(() => {
    setZoomRange(null);
  }, [track, totalDistance]);

  const effectiveStartKm = zoomRange ? zoomRange.startKm : 0;
  const effectiveEndKm = zoomRange ? zoomRange.endKm : totalDistance;
  const effectiveSpanKm = Math.max(0.001, effectiveEndKm - effectiveStartKm);
  const isZoomed = zoomRange !== null && (zoomRange.endKm - zoomRange.startKm) < totalDistance * 0.999;
  const zoomFactor = totalDistance > 0 ? (totalDistance / effectiveSpanKm) : 1;

  const resetZoom = () => {
    setZoomRange(null);
  };

  const zoomAtRatio = (centerRatio: number, factor: number) => {
    if (totalDistance <= 0.05) return;
    const currentSpan = effectiveSpanKm;
    let newSpan = currentSpan / factor;
    const minSpan = Math.max(0.05, Math.min(totalDistance * 0.02, 0.5));
    newSpan = Math.max(minSpan, Math.min(totalDistance, newSpan));

    if (newSpan >= totalDistance * 0.999) {
      setZoomRange(null);
      return;
    }

    const centerKm = effectiveStartKm + centerRatio * currentSpan;
    let newStart = centerKm - centerRatio * newSpan;
    let newEnd = newStart + newSpan;

    if (newStart < 0) {
      newStart = 0;
      newEnd = Math.min(totalDistance, newSpan);
    } else if (newEnd > totalDistance) {
      newEnd = totalDistance;
      newStart = Math.max(0, totalDistance - newSpan);
    }

    setZoomRange({ startKm: newStart, endKm: newEnd });
  };

  const handleZoomIn = () => {
    zoomAtRatio(0.5, 1.5);
  };

  const handleZoomOut = () => {
    zoomAtRatio(0.5, 1 / 1.5);
  };

  const activePt = hoverIndex !== null
    ? dataEnriched[hoverIndex]
    : (lockedIndex !== null && lockedIndex < dataEnriched.length ? dataEnriched[lockedIndex] : null);

  const findClosestIndex = (clientX: number): number => {
    if (!svgRef.current || !dataEnriched.length) return 0;
    const rect = svgRef.current.getBoundingClientRect();
    if (rect.width <= 0) return 0;
    const relX = clientX - rect.left;
    const pct = relX / rect.width;
    const pctStart = xStart / width;
    const pctEnd = xEnd / width;
    const adjustedPct = Math.max(0, Math.min(1, (pct - pctStart) / (pctEnd - pctStart)));

    if (totalDistance > 0.001) {
      const targetDist = effectiveStartKm + adjustedPct * effectiveSpanKm;
      let low = 0;
      let high = dataEnriched.length - 1;
      while (low <= high) {
        const mid = Math.floor((low + high) / 2);
        const d = dataEnriched[mid].distanceKm;
        if (d === targetDist) return mid;
        if (d < targetDist) low = mid + 1;
        else high = mid - 1;
      }
      const leftIdx = Math.max(0, high);
      const rightIdx = Math.min(dataEnriched.length - 1, low);
      return Math.abs(dataEnriched[leftIdx].distanceKm - targetDist) <= Math.abs(dataEnriched[rightIdx].distanceKm - targetDist)
        ? leftIdx
        : rightIdx;
    }
    return Math.round(adjustedPct * (dataEnriched.length - 1));
  };

  const [isInteracting, setIsInteracting] = useState(false);

  const touchTrackingRef = useRef<{
    isPinching: boolean;
    initialDistance: number;
    initialSpan: number;
    initialStart: number;
    initialEnd: number;
    initialMidRatio: number;
  }>({
    isPinching: false,
    initialDistance: 0,
    initialSpan: 0,
    initialStart: 0,
    initialEnd: 0,
    initialMidRatio: 0.5,
  });

  const updateInteractingPoint = (clientX: number) => {
    if (!dataEnriched.length) return;
    if (rafHoverRef.current !== null) {
      cancelAnimationFrame(rafHoverRef.current);
    }
    rafHoverRef.current = requestAnimationFrame(() => {
      rafHoverRef.current = null;
      const index = findClosestIndex(clientX);
      setHoverIndex(index);
      if (onHoverPoint) {
        onHoverPoint(dataEnriched[index]);
      }
    });
  };

  const handlePointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!dataEnriched.length) return;
    if (e.pointerType === 'touch') return; // Handled by direct touch handlers for pinch compatibility
    setIsInteracting(true);
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Fallback
    }
    updateInteractingPoint(e.clientX);
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!dataEnriched.length) return;
    if (e.pointerType === 'touch') return;
    if (isInteracting || e.pointerType === 'mouse') {
      updateInteractingPoint(e.clientX);
    }
  };

  const handlePointerUp = (e: React.PointerEvent<SVGSVGElement>) => {
    if (e.pointerType === 'touch') return;
    setIsInteracting(false);
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // Fallback
    }
    const index = findClosestIndex(e.clientX);
    if (onLockedIndexChange) {
      onLockedIndexChange(lockedIndex === index ? null : index);
    }
    if (onClickPoint) {
      onClickPoint(dataEnriched[index], index);
    }
  };

  const handlePointerCancel = () => {
    if (rafHoverRef.current !== null) {
      cancelAnimationFrame(rafHoverRef.current);
      rafHoverRef.current = null;
    }
    setIsInteracting(false);
    setHoverIndex(null);
    if (onHoverPoint) {
      onHoverPoint(null);
    }
  };

  const handlePointerLeave = (e: React.PointerEvent<SVGSVGElement>) => {
    if (e.pointerType === 'mouse') {
      if (rafHoverRef.current !== null) {
        cancelAnimationFrame(rafHoverRef.current);
        rafHoverRef.current = null;
      }
      setHoverIndex(null);
      if (onHoverPoint) {
        onHoverPoint(null);
      }
    }
  };

  // Direct Touch event handlers with multi-touch pinch-to-zoom on X axis
  const handleTouchStart = (e: React.TouchEvent<SVGSVGElement>) => {
    if (e.touches.length === 2) {
      const t1 = e.touches[0];
      const t2 = e.touches[1];
      const dist = Math.hypot(t1.clientX - t2.clientX, t1.clientY - t2.clientY);
      const midClientX = (t1.clientX + t2.clientX) / 2;

      let midRatio = 0.5;
      if (svgRef.current) {
        const rect = svgRef.current.getBoundingClientRect();
        if (rect.width > 0) {
          const relX = midClientX - rect.left;
          const svgX = (relX / rect.width) * width;
          midRatio = Math.max(0, Math.min(1, (svgX - xStart) / (xEnd - xStart)));
        }
      }

      touchTrackingRef.current = {
        isPinching: true,
        initialDistance: Math.max(10, dist),
        initialSpan: effectiveSpanKm,
        initialStart: effectiveStartKm,
        initialEnd: effectiveEndKm,
        initialMidRatio: midRatio,
      };
      setIsInteracting(false);
    } else if (e.touches.length === 1) {
      touchTrackingRef.current.isPinching = false;
      setIsInteracting(true);
      updateInteractingPoint(e.touches[0].clientX);
    }
  };

  const handleTouchMove = (e: React.TouchEvent<SVGSVGElement>) => {
    if (e.cancelable) {
      e.preventDefault();
    }
    if (e.touches.length === 2) {
      const t1 = e.touches[0];
      const t2 = e.touches[1];
      const dist = Math.hypot(t1.clientX - t2.clientX, t1.clientY - t2.clientY);
      const { initialDistance, initialSpan, initialStart, initialMidRatio } = touchTrackingRef.current;

      if (initialDistance > 0 && totalDistance > 0.05) {
        const scale = dist / initialDistance;
        let newSpan = initialSpan / scale;
        const minSpan = Math.max(0.05, Math.min(totalDistance * 0.02, 0.5));
        newSpan = Math.max(minSpan, Math.min(totalDistance, newSpan));

        if (newSpan >= totalDistance * 0.999) {
          setZoomRange(null);
        } else {
          const centerKm = initialStart + initialMidRatio * initialSpan;
          let newStart = centerKm - initialMidRatio * newSpan;
          let newEnd = newStart + newSpan;

          if (newStart < 0) {
            newStart = 0;
            newEnd = Math.min(totalDistance, newSpan);
          } else if (newEnd > totalDistance) {
            newEnd = totalDistance;
            newStart = Math.max(0, totalDistance - newSpan);
          }

          setZoomRange({ startKm: newStart, endKm: newEnd });
        }
      }
    } else if (e.touches.length === 1 && !touchTrackingRef.current.isPinching) {
      updateInteractingPoint(e.touches[0].clientX);
    }
  };

  const handleTouchEnd = (e: React.TouchEvent<SVGSVGElement>) => {
    if (rafHoverRef.current !== null) {
      cancelAnimationFrame(rafHoverRef.current);
      rafHoverRef.current = null;
    }
    if (touchTrackingRef.current.isPinching) {
      if (e.touches.length < 2) {
        touchTrackingRef.current.isPinching = false;
      }
      return;
    }
    setIsInteracting(false);
    if (e.changedTouches.length > 0) {
      const index = findClosestIndex(e.changedTouches[0].clientX);
      if (onLockedIndexChange) {
        onLockedIndexChange(lockedIndex === index ? null : index);
      }
      if (onClickPoint) {
        onClickPoint(dataEnriched[index], index);
      }
    }
    setHoverIndex(null);
    if (onHoverPoint) {
      onHoverPoint(null);
    }
  };

  const handleTouchCancel = () => {
    if (rafHoverRef.current !== null) {
      cancelAnimationFrame(rafHoverRef.current);
      rafHoverRef.current = null;
    }
    setIsInteracting(false);
    setHoverIndex(null);
    if (onHoverPoint) {
      onHoverPoint(null);
    }
  };

  const handleWheel = (e: React.WheelEvent<SVGSVGElement>) => {
    if (!svgRef.current || totalDistance <= 0.05) return;
    const rect = svgRef.current.getBoundingClientRect();
    if (rect.width <= 0) return;
    const relX = e.clientX - rect.left;
    const svgX = (relX / rect.width) * width;
    const ratio = Math.max(0, Math.min(1, (svgX - xStart) / (xEnd - xStart)));

    if (Math.abs(e.deltaY) > 0) {
      e.preventDefault();
      const factor = e.deltaY < 0 ? 1.2 : 1 / 1.2;
      zoomAtRatio(ratio, factor);
    }
  };

  // Color tokens depending on theme
  const gridStroke = isDarkMode ? 'rgba(255, 255, 255, 0.08)' : 'rgba(0, 0, 0, 0.07)';
  const axisTextFill = isDarkMode ? '#94a3b8' : '#64748b';
  const eleStroke = isDarkMode ? '#60a5fa' : '#2563eb';
  const speedStroke = isDarkMode ? '#fb923c' : '#ea580c';
  const slopeStroke = isDarkMode ? '#2dd4bf' : '#0d9488';
  const cursorLineStroke = isDarkMode ? 'rgba(255, 255, 255, 0.45)' : 'rgba(0, 0, 0, 0.35)';

  // Calculate coordinates for all active points strictly relative to visible DISTANCE domain (km)
  // Memoized so finger scrubbing/hovering on mobile NEVER recalculates coordinates on each frame
  const pointsWithCoords = useMemo(() => {
    return dataEnriched.map((p, i) => {
      const x = totalDistance > 0.001
        ? xStart + ((p.distanceKm - effectiveStartKm) / effectiveSpanKm) * (xEnd - xStart)
        : xStart + (i / Math.max(1, dataEnriched.length - 1)) * (xEnd - xStart);
      
      // Altitude Y
      const eleVal = p.ele !== undefined ? p.ele : minEle;
      const eleY = yBottom - ((eleVal - BOUNDS.elevation.min) / BOUNDS.elevation.range) * (yBottom - yTop);

      // Speed Y
      const speedVal = p.speedKmh || 0;
      const speedY = yBottom - (speedVal / BOUNDS.speed.max) * (yBottom - yTop);

      // Slope Y
      const slopeVal = p.slopePct || 0;
      const slopeY = yBottom - ((slopeVal - BOUNDS.slope.min) / BOUNDS.slope.range) * (yBottom - yTop);

      return { ...p, x, eleY, speedY, slopeY };
    });
  }, [dataEnriched, totalDistance, effectiveStartKm, effectiveSpanKm, xStart, xEnd, yBottom, yTop, BOUNDS, minEle]);

  // Precompute SVG path strings with adaptive downsampling on mobile for ultra-high-point tracks
  const svgPaths = useMemo(() => {
    if (!pointsWithCoords.length) {
      return {
        eleLine: '',
        eleArea: '',
        speedLine: '',
        speedArea: '',
        slopeLine: '',
        zeroSlopeY: yBottom,
      };
    }

    let renderPts = pointsWithCoords;
    if (pointsWithCoords.length > 1200) {
      const step = Math.ceil(pointsWithCoords.length / 1000);
      renderPts = [];
      for (let i = 0; i < pointsWithCoords.length; i += step) {
        renderPts.push(pointsWithCoords[i]);
      }
      if (renderPts[renderPts.length - 1] !== pointsWithCoords[pointsWithCoords.length - 1]) {
        renderPts.push(pointsWithCoords[pointsWithCoords.length - 1]);
      }
    }

    const eleCoords = renderPts.map(p => `${p.x.toFixed(1)},${p.eleY.toFixed(1)}`).join(' L ');
    const eleLine = `M ${eleCoords}`;
    const eleArea = `M ${renderPts[0]?.x.toFixed(1) ?? xStart},${yBottom} L ${eleCoords} L ${renderPts[renderPts.length - 1]?.x.toFixed(1) ?? xEnd},${yBottom} Z`;

    const speedCoords = renderPts.map(p => `${p.x.toFixed(1)},${p.speedY.toFixed(1)}`).join(' L ');
    const speedLine = `M ${speedCoords}`;
    const speedArea = `M ${renderPts[0]?.x.toFixed(1) ?? xStart},${yBottom} L ${speedCoords} L ${renderPts[renderPts.length - 1]?.x.toFixed(1) ?? xEnd},${yBottom} Z`;

    const slopeCoords = renderPts.map(p => `${p.x.toFixed(1)},${p.slopeY.toFixed(1)}`).join(' L ');
    const slopeLine = `M ${slopeCoords}`;
    const zeroSlopeY = yBottom - ((0 - BOUNDS.slope.min) / BOUNDS.slope.range) * (yBottom - yTop);

    return {
      eleLine,
      eleArea,
      speedLine,
      speedArea,
      slopeLine,
      zeroSlopeY,
    };
  }, [pointsWithCoords, yBottom, xStart, xEnd, BOUNDS.slope.min, BOUNDS.slope.range, yTop]);

  // Dynamic X-axis distance ticks based on visible range
  const xTicks = useMemo(() => {
    const count = 5;
    const ticks: { km: number; x: number }[] = [];
    for (let i = 0; i < count; i++) {
      const fraction = i / (count - 1);
      const km = effectiveStartKm + fraction * effectiveSpanKm;
      const x = xStart + fraction * (xEnd - xStart);
      ticks.push({ km, x });
    }
    return ticks;
  }, [effectiveStartKm, effectiveSpanKm, xStart, xEnd]);

  return (
    <div className="flex flex-col gap-1.5 sm:gap-2.5 w-full bg-surface-container-low/70 border border-outline-variant/15 p-1.5 sm:p-3 rounded-xl sm:rounded-2xl text-on-surface shadow-xs transition-colors">
      {/* 1. Header Stats HUD: Responsive 2-col on Mobile / 4-col on Tablet & Desktop */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 sm:gap-2 w-full">
        {hasDistanceData && (
          <div className="p-1.5 sm:p-2 bg-surface-container-lowest/90 rounded-lg sm:rounded-xl border border-outline-variant/15 flex flex-col justify-between shadow-2xs">
            <div className="flex items-center gap-1.5 text-on-surface-variant">
              <span className="material-symbols-outlined text-[14px] sm:text-base text-blue-500">route</span>
              <span className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wider truncate">{txt.distance}</span>
            </div>
            <div className="mt-0.5 sm:mt-1">
              <div className="text-base sm:text-lg font-black text-on-surface leading-tight truncate">
                {activePt ? activePt.distanceKm.toFixed(2) : totalDistance.toFixed(2)}{' '}
                <span className="text-[11px] sm:text-xs font-semibold text-on-surface-variant">{txt.distanceUnit}</span>
              </div>
              <div className="flex items-center text-[9px] sm:text-xs text-on-surface-variant font-medium mt-1 pt-1 border-t border-outline-variant/10">
                <span className="truncate">
                  <span className="text-[9px] uppercase font-bold text-on-surface-variant/70 mr-1">{txt.total}:</span>
                  <strong className="font-bold text-on-surface font-mono">{totalDistance.toFixed(2)} {txt.distanceUnit}</strong>
                </span>
              </div>
            </div>
          </div>
        )}

        {hasElevationData && (
          <div className="p-1.5 sm:p-2 bg-surface-container-lowest/90 rounded-lg sm:rounded-xl border border-outline-variant/15 flex flex-col justify-between shadow-2xs">
            <div className="flex items-center gap-1.5 text-on-surface-variant">
              <span className="material-symbols-outlined text-[14px] sm:text-base text-blue-500">terrain</span>
              <span className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wider truncate">{txt.elevation}</span>
            </div>
            <div className="mt-0.5 sm:mt-1">
              <div className="text-base sm:text-lg font-black text-on-surface leading-tight truncate">
                {activePt && activePt.ele !== undefined ? (
                  <>
                    {Math.round(activePt.ele)}{' '}
                    <span className="text-[11px] sm:text-xs font-semibold text-on-surface-variant">{txt.altitudeUnit}</span>
                  </>
                ) : (totalVerticalGain > 0 || totalVerticalLoss > 0) ? (
                  <>
                    +{Math.round(totalVerticalGain)} / -{Math.round(totalVerticalLoss)}{' '}
                    <span className="text-[11px] sm:text-xs font-semibold text-on-surface-variant">{txt.altitudeUnit}</span>
                  </>
                ) : (
                  <>
                    {avgEle}{' '}
                    <span className="text-[11px] sm:text-xs font-semibold text-on-surface-variant">{txt.altitudeUnit}</span>
                  </>
                )}
              </div>
              <div className="flex items-center justify-between text-[9px] sm:text-xs text-on-surface-variant font-medium mt-1 pt-1 border-t border-outline-variant/10">
                <span className="truncate">
                  <span className="text-[9px] uppercase font-bold text-on-surface-variant/70 mr-1">{txt.min}:</span>
                  <strong className="font-bold text-on-surface font-mono">{Math.round(minEle)}{txt.altitudeUnit}</strong>
                </span>
                <span className="truncate">
                  <span className="text-[9px] uppercase font-bold text-on-surface-variant/70 mr-1">{txt.max}:</span>
                  <strong className="font-bold text-on-surface font-mono">{Math.round(maxEle)}{txt.altitudeUnit}</strong>
                </span>
              </div>
            </div>
          </div>
        )}

        {hasSpeedData && (
          <div className="p-1.5 sm:p-2 bg-surface-container-lowest/90 rounded-lg sm:rounded-xl border border-outline-variant/15 flex flex-col justify-between shadow-2xs">
            <div className="flex items-center gap-1.5 text-on-surface-variant">
              <span className="material-symbols-outlined text-[14px] sm:text-base text-orange-500">bolt</span>
              <span className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wider truncate">{txt.speed}</span>
            </div>
            <div className="mt-0.5 sm:mt-1">
              <div className="text-base sm:text-lg font-black text-on-surface leading-tight truncate">
                {activePt ? activePt.speedKmh.toFixed(1) : avgSpeedKmh.toFixed(1)}{' '}
                <span className="text-[11px] sm:text-xs font-semibold text-on-surface-variant">{txt.speedUnit}</span>
              </div>
              <div className="flex items-center justify-between text-[9px] sm:text-xs text-on-surface-variant font-medium mt-1 pt-1 border-t border-outline-variant/10">
                <span className="truncate">
                  <span className="text-[9px] uppercase font-bold text-on-surface-variant/70 mr-1">{txt.avg}:</span>
                  <strong className="font-bold text-on-surface font-mono">{avgSpeedKmh.toFixed(1)}</strong>
                </span>
                <span className="truncate">
                  <span className="text-[9px] uppercase font-bold text-on-surface-variant/70 mr-1">{txt.max}:</span>
                  <strong className="font-bold text-on-surface font-mono">{maxSpeedKmh.toFixed(1)} {txt.speedUnit}</strong>
                </span>
              </div>
            </div>
          </div>
        )}

        {hasSlopeData && (
          <div
            id="elevation-profile-slope-card"
            className="p-1.5 sm:p-2 bg-surface-container-lowest/90 rounded-lg sm:rounded-xl border border-outline-variant/15 flex flex-col justify-between shadow-2xs"
          >
            <div className="flex items-center gap-1.5 text-on-surface-variant">
              <span className="material-symbols-outlined text-[14px] sm:text-base text-teal-500">show_chart</span>
              <span className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wider truncate">
                {activePt ? txt.slope : txt.avgSlope}
              </span>
            </div>
            <div className="mt-0.5 sm:mt-1">
              <div className="text-base sm:text-lg font-black text-on-surface leading-tight truncate">
                {activePt && activePt.slopePct !== undefined ? (
                  `${activePt.slopePct > 0 ? '+' : ''}${activePt.slopePct.toFixed(1)}%`
                ) : (avgClimbSlopePct > 0 || avgDescentSlopePct > 0) ? (
                  avgClimbSlopePct > 0 && avgDescentSlopePct > 0
                    ? `+${avgClimbSlopePct.toFixed(1)}% / -${avgDescentSlopePct.toFixed(1)}%`
                    : avgClimbSlopePct > 0
                    ? `+${avgClimbSlopePct.toFixed(1)}%`
                    : `-${avgDescentSlopePct.toFixed(1)}%`
                ) : (
                  '0.0%'
                )}
              </div>
              <div className="flex items-center justify-between text-[9px] sm:text-xs text-on-surface-variant font-medium mt-1 pt-1 border-t border-outline-variant/10">
                <span className="truncate">
                  <span className="text-[9px] uppercase font-bold text-on-surface-variant/70 mr-1">{txt.minSlopeShort}:</span>
                  <strong className="font-bold text-teal-600 dark:text-teal-400 font-mono">
                    {minSlopePct > 0 ? '+' : ''}{minSlopePct.toFixed(0)}%
                  </strong>
                </span>
                <span className="truncate">
                  <span className="text-[9px] uppercase font-bold text-on-surface-variant/70 mr-1">{txt.maxSlopeShort}:</span>
                  <strong className="font-bold text-amber-600 dark:text-amber-400 font-mono">
                    {maxSlopePct > 0 ? '+' : ''}{maxSlopePct.toFixed(0)}%
                  </strong>
                </span>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* 2. Interactive Layer Selector & Zoom Controls - Clean, tight row */}
      <div className="flex items-center justify-between gap-1 pt-1 border-t border-outline-variant/10 flex-nowrap overflow-x-auto no-scrollbar w-full">
        <div className="flex items-center gap-1.5 flex-nowrap shrink-0">
          <span className="text-[10px] sm:text-[11px] font-black text-on-surface-variant uppercase tracking-wider flex items-center gap-1 shrink-0">
            <span className="material-symbols-outlined text-[14px] sm:text-[15px]">layers</span>
            <span className="hidden sm:inline">{txt.layers}:</span>
          </span>

          {/* Toggle Altitud */}
          {hasElevationData && (
            <button
              type="button"
              onClick={() => toggleLayer('elevation')}
              title={txt.overlayHint}
              className={`flex items-center gap-1 px-2 py-0.5 sm:px-2.5 sm:py-1 rounded-md sm:rounded-xl text-[10px] sm:text-xs font-black transition-all cursor-pointer border shrink-0 whitespace-nowrap ${
                hasEleLayer
                  ? 'bg-blue-500/15 text-blue-600 dark:text-blue-400 border-blue-500/40 shadow-2xs ring-1 ring-blue-500/30'
                  : 'bg-surface-container hover:bg-surface-container-high text-on-surface-variant/70 border-outline-variant/20 opacity-60'
              }`}
            >
              <span className="w-2 h-2 rounded-full bg-blue-500 shrink-0" />
              <span>{txt.layerElevation}</span>
              <span className="text-[9px] sm:text-[10px] opacity-75 font-normal">({txt.altitudeUnit})</span>
              {hasEleLayer && <span className="material-symbols-outlined text-[12px] ml-0.5">check</span>}
            </button>
          )}

          {/* Toggle Velocidad */}
          {hasSpeedData && (
            <button
              type="button"
              onClick={() => toggleLayer('speed')}
              title={txt.overlayHint}
              className={`flex items-center gap-1 px-2 py-0.5 sm:px-2.5 sm:py-1 rounded-md sm:rounded-xl text-[10px] sm:text-xs font-black transition-all cursor-pointer border shrink-0 whitespace-nowrap ${
                hasSpeedLayer
                  ? 'bg-orange-500/15 text-orange-600 dark:text-orange-400 border-orange-500/40 shadow-2xs ring-1 ring-orange-500/30'
                  : 'bg-surface-container hover:bg-surface-container-high text-on-surface-variant/70 border-outline-variant/20 opacity-60'
              }`}
            >
              <span className="w-2 h-2 rounded-full bg-orange-500 shrink-0" />
              <span>{txt.layerSpeed}</span>
              <span className="text-[9px] sm:text-[10px] opacity-75 font-normal">({txt.speedUnit})</span>
              {hasSpeedLayer && <span className="material-symbols-outlined text-[12px] ml-0.5">check</span>}
            </button>
          )}

          {/* Toggle Pendiente */}
          {hasSlopeData && (
            <button
              type="button"
              onClick={() => toggleLayer('slope')}
              title={txt.overlayHint}
              className={`flex items-center gap-1 px-2 py-0.5 sm:px-2.5 sm:py-1 rounded-md sm:rounded-xl text-[10px] sm:text-xs font-black transition-all cursor-pointer border shrink-0 whitespace-nowrap ${
                hasSlopeLayer
                  ? 'bg-teal-500/15 text-teal-600 dark:text-teal-400 border-teal-500/40 shadow-2xs ring-1 ring-teal-500/30'
                  : 'bg-surface-container hover:bg-surface-container-high text-on-surface-variant/70 border-outline-variant/20 opacity-60'
              }`}
            >
              <span className="w-2 h-2 rounded-full bg-teal-500 shrink-0" />
              <span>{txt.layerSlope}</span>
              <span className="text-[9px] sm:text-[10px] opacity-75 font-normal">(%)</span>
              {hasSlopeLayer && <span className="material-symbols-outlined text-[12px] ml-0.5">check</span>}
            </button>
          )}
        </div>

        {/* Zoom Controls & Pinned Point Tools */}
        <div className="flex items-center gap-1 flex-nowrap shrink-0">
          {/* Zoom controls toolbar */}
          <div className="flex items-center gap-0.5 bg-surface-container-lowest p-0.5 rounded-lg border border-outline-variant/20 shadow-2xs">
            {isZoomed && (
              <button
                type="button"
                onClick={resetZoom}
                className="flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-black bg-primary/15 text-primary hover:bg-primary/25 transition-colors"
                title={txt.resetZoom}
              >
                <span className="material-symbols-outlined text-[13px]">fit_screen</span>
                <span>{zoomFactor.toFixed(1)}x</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleZoomIn}
              className="p-1 hover:bg-surface-container rounded-md text-on-surface-variant hover:text-on-surface transition-colors flex items-center justify-center"
              title={txt.zoomIn}
            >
              <span className="material-symbols-outlined text-[15px]">zoom_in</span>
            </button>
            <button
              type="button"
              onClick={handleZoomOut}
              disabled={!isZoomed}
              className={`p-1 rounded-md transition-colors flex items-center justify-center ${
                !isZoomed
                  ? 'opacity-30 cursor-not-allowed text-on-surface-variant'
                  : 'hover:bg-surface-container text-on-surface-variant hover:text-on-surface'
              }`}
              title={txt.zoomOut}
            >
              <span className="material-symbols-outlined text-[15px]">zoom_out</span>
            </button>
          </div>

          {lockedIndex !== null && onLockedIndexChange && (
            <button
              type="button"
              onClick={() => onLockedIndexChange(null)}
              className="text-[9px] sm:text-[10px] font-bold text-on-surface-variant/80 hover:text-on-surface bg-surface-container px-2 py-0.5 rounded-md sm:rounded-lg border border-outline-variant/15 flex items-center gap-0.5 transition-colors shrink-0 whitespace-nowrap"
              title={txt.clearPoint}
            >
              <span className="material-symbols-outlined text-[12px]">close</span>
              <span className="hidden xs:inline">{txt.clearPoint}</span>
            </button>
          )}
        </div>
      </div>

      {/* 3. Interactive SVG Graph (Dual Y-Axis with Pinch-to-Zoom on X-Axis) */}
      <div className="relative w-full overflow-hidden select-none bg-surface-container-lowest/90 rounded-lg sm:rounded-xl border border-outline-variant/15 p-0.5 sm:p-1 touch-none">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-auto max-h-[260px] cursor-crosshair touch-none select-none block"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerCancel}
          onPointerLeave={handlePointerLeave}
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
          onTouchCancel={handleTouchCancel}
          onWheel={handleWheel}
        >
          <defs>
            {/* Elevation Gradient */}
            <linearGradient id="elevation-grad" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor={eleStroke} stopOpacity={isDarkMode ? "0.38" : "0.22"} />
              <stop offset="100%" stopColor={eleStroke} stopOpacity="0.01" />
            </linearGradient>

            {/* Speed Gradient (used if only speed is active) */}
            <linearGradient id="speed-grad" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor={speedStroke} stopOpacity={isDarkMode ? "0.32" : "0.18"} />
              <stop offset="100%" stopColor={speedStroke} stopOpacity="0.01" />
            </linearGradient>

            {/* Viewport clip path to constrain zoom overflow */}
            <clipPath id="elevation-graph-clip">
              <rect x={xStart} y={yTop - 4} width={xEnd - xStart} height={yBottom - yTop + 8} />
            </clipPath>
          </defs>

          {/* Grid Lines */}
          <line x1={xStart} y1={yTop} x2={xEnd} y2={yTop} stroke={gridStroke} strokeDasharray="3 3" />
          <line x1={xStart} y1={(yTop + yBottom) / 2} x2={xEnd} y2={(yTop + yBottom) / 2} stroke={gridStroke} strokeDasharray="3 3" />
          <line x1={xStart} y1={yBottom} x2={xEnd} y2={yBottom} stroke={gridStroke} />

          {/* Left Y-Axis Labels (Altitude) - Prominently sized for mobile legibility */}
          {hasEleLayer && (
            <g className="font-extrabold select-none" fill={eleStroke}>
              <text x={xStart - 6} y={yTop + 4} textAnchor="end" fontSize="12" fontWeight="bold">{Math.round(BOUNDS.elevation.max)}m</text>
              <text x={xStart - 6} y={(yTop + yBottom) / 2 + 4} textAnchor="end" fontSize="11" fontWeight="bold" opacity="0.85">
                {Math.round((BOUNDS.elevation.max + BOUNDS.elevation.min) / 2)}m
              </text>
              <text x={xStart - 6} y={yBottom + 1} textAnchor="end" fontSize="12" fontWeight="bold">{Math.round(BOUNDS.elevation.min)}m</text>
            </g>
          )}

          {/* Right Y-Axis Labels: Speed (or Slope if Speed is not active) */}
          {hasSpeedLayer ? (
            hasEleLayer ? (
              <g className="font-extrabold select-none" fill={speedStroke}>
                <text x={xEnd + 6} y={yTop + 4} textAnchor="start" fontSize="12" fontWeight="bold">{Math.round(BOUNDS.speed.max)}k/h</text>
                <text x={xEnd + 6} y={(yTop + yBottom) / 2 + 4} textAnchor="start" fontSize="11" fontWeight="bold" opacity="0.85">
                  {Math.round(BOUNDS.speed.max / 2)}k/h
                </text>
                <text x={xEnd + 6} y={yBottom + 1} textAnchor="start" fontSize="12" fontWeight="bold">0k/h</text>
              </g>
            ) : (
              <g className="font-extrabold select-none" fill={speedStroke}>
                <text x={xStart - 6} y={yTop + 4} textAnchor="end" fontSize="12" fontWeight="bold">{Math.round(BOUNDS.speed.max)}k/h</text>
                <text x={xStart - 6} y={(yTop + yBottom) / 2 + 4} textAnchor="end" fontSize="11" fontWeight="bold" opacity="0.85">
                  {Math.round(BOUNDS.speed.max / 2)}k/h
                </text>
                <text x={xStart - 6} y={yBottom + 1} textAnchor="end" fontSize="12" fontWeight="bold">0k/h</text>
              </g>
            )
          ) : (
            hasSlopeLayer && hasEleLayer && (
              <g className="font-extrabold select-none" fill={slopeStroke}>
                <text x={xEnd + 6} y={yTop + 4} textAnchor="start" fontSize="12" fontWeight="bold">+{Math.round(BOUNDS.slope.max)}%</text>
                <text x={xEnd + 6} y={(yTop + yBottom) / 2 + 4} textAnchor="start" fontSize="11" fontWeight="bold" opacity="0.85">0%</text>
                <text x={xEnd + 6} y={yBottom + 1} textAnchor="start" fontSize="12" fontWeight="bold">-{Math.round(BOUNDS.slope.max)}%</text>
              </g>
            )
          )}

          {/* Dynamic Bottom X-Axis Distance Ticks */}
          <g fill={axisTextFill} fontSize="11" className="font-extrabold select-none">
            {xTicks.map((t, idx) => (
              <text
                key={idx}
                x={t.x}
                y={height - 6}
                textAnchor={idx === 0 ? 'start' : idx === xTicks.length - 1 ? 'end' : 'middle'}
              >
                {t.km.toFixed(effectiveSpanKm < 2 ? 2 : (effectiveSpanKm < 10 ? 1 : 0))} km
              </text>
            ))}
          </g>

          {/* Graph paths clipped to main viewport */}
          <g clipPath="url(#elevation-graph-clip)">
            {/* 1. Elevation Layer: Area + Curve */}
            {hasEleLayer && svgPaths.eleLine && (
              <g>
                <path d={svgPaths.eleArea} fill="url(#elevation-grad)" />
                <path d={svgPaths.eleLine} fill="none" stroke={eleStroke} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
              </g>
            )}

            {/* 2. Speed Layer: Area (only if speed is sole layer) + Bold Line */}
            {hasSpeedLayer && svgPaths.speedLine && (
              <g>
                {!hasEleLayer && <path d={svgPaths.speedArea} fill="url(#speed-grad)" />}
                <path
                  d={svgPaths.speedLine}
                  fill="none"
                  stroke={speedStroke}
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  opacity={hasEleLayer ? 0.95 : 1}
                />
              </g>
            )}

            {/* 3. Slope Layer (Continuous solid teal line with 0% baseline guide) */}
            {hasSlopeLayer && svgPaths.slopeLine && (
              <g id="elevation-profile-slope-group">
                {/* 0% Baseline Guide Line */}
                <line
                  x1={xStart}
                  y1={svgPaths.zeroSlopeY}
                  x2={xEnd}
                  y2={svgPaths.zeroSlopeY}
                  stroke={slopeStroke}
                  strokeWidth="0.8"
                  strokeDasharray="3 3"
                  opacity="0.4"
                />
                {/* Continuous Solid Slope Line */}
                <path
                  d={svgPaths.slopeLine}
                  fill="none"
                  stroke={slopeStroke}
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  opacity="0.95"
                />
              </g>
            )}

            {/* 4. Interactive Hover or Locked Point Indicators (No floating tooltip inside graph) */}
            {activePt && (() => {
              const idx = hoverIndex !== null ? hoverIndex : (lockedIndex || 0);
              const pt = pointsWithCoords[Math.min(idx, pointsWithCoords.length - 1)];
              if (!pt) return null;

              return (
                <g>
                  {/* Vertical guide line */}
                  <line
                    x1={pt.x}
                    y1={yTop}
                    x2={pt.x}
                    y2={yBottom}
                    stroke={cursorLineStroke}
                    strokeWidth="1.5"
                    strokeDasharray="2 2"
                  />

                  {/* Altitude point dot */}
                  {hasEleLayer && (
                    <circle
                      cx={pt.x}
                      cy={pt.eleY}
                      r="5.5"
                      fill={eleStroke}
                      stroke="#ffffff"
                      strokeWidth="2"
                      className="filter drop-shadow-sm"
                    />
                  )}

                  {/* Speed point dot */}
                  {hasSpeedLayer && (
                    <circle
                      cx={pt.x}
                      cy={pt.speedY}
                      r="5"
                      fill={speedStroke}
                      stroke="#ffffff"
                      strokeWidth="2"
                      className="filter drop-shadow-sm"
                    />
                  )}

                  {/* Slope point dot */}
                  {hasSlopeLayer && (
                    <circle
                      cx={pt.x}
                      cy={pt.slopeY}
                      r="5"
                      fill={slopeStroke}
                      stroke="#ffffff"
                      strokeWidth="2"
                      className="filter drop-shadow-sm"
                    />
                  )}
                </g>
              );
            })()}
          </g>
        </svg>
      </div>
    </div>
  );
}

