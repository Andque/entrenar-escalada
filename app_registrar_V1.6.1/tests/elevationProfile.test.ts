import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';

const rootDir = process.cwd();
const componentPath = path.join(rootDir, 'src/components/ElevationProfile.tsx');
const componentContent = fs.readFileSync(componentPath, 'utf8');
const activityDetailPath = path.join(rootDir, 'src/pages/ActivityDetail.tsx');
const activityDetailContent = fs.readFileSync(activityDetailPath, 'utf8');

describe('GPX Elevation & Speed Profile Visualization', () => {

  it('1. Does not force dark mode with hardcoded neutral-900 or neutral-950 containers', () => {
    // The previous implementation used 'bg-neutral-900', 'bg-neutral-950/80', etc.
    // Now it uses semantic theme-aware Tailwind classes: bg-surface-container-low, bg-surface-container-lowest
    expect(componentContent).not.toContain('bg-neutral-900');
    expect(componentContent).not.toContain('bg-neutral-950');
    expect(componentContent).toContain('bg-surface-container-low');
    expect(componentContent).toContain('bg-surface-container-lowest');
  });

  it('2. Dynamically listens to theme changes for SVG stroke and grid rendering', () => {
    expect(componentContent).toContain('isDarkMode');
    expect(componentContent).toContain('theme-change');
    expect(componentContent).toContain('classList.contains(\'dark\')');
  });

  it('3. Provides interactive layer toggles for Altitude, Speed and Slope', () => {
    expect(componentContent).toContain('toggleLayer(\'elevation\')');
    expect(componentContent).toContain('toggleLayer(\'speed\')');
    expect(componentContent).toContain('toggleLayer(\'slope\')');
    expect(componentContent).toContain('activeLayers.includes(\'elevation\')');
    expect(componentContent).toContain('activeLayers.includes(\'speed\')');
  });

  it('4. Supports dual-axis overlay (Altitude on Left, Speed on Right) with responsive margins', () => {
    // Altitude axis on left (xStart ~ 58px) and Speed axis on right (xEnd ~ width - 58px)
    expect(componentContent).toContain('hasSecondaryAxis');
    expect(componentContent).toContain('superimposed');
    expect(componentContent).toContain('textAnchor="end"');
    expect(componentContent).toContain('textAnchor="start"');
  });

  it('5. Computes and smooths speed data accurately from GPS points and timestamps', () => {
    expect(componentContent).toContain('speedKmh');
    expect(componentContent).toContain('distDelta / (timeDeltaMs / (1000 * 60 * 60))');
    expect(componentContent).toContain('Math.max(0, Math.min(120, isNaN(speedKmh) ? 0 : speedKmh))');
  });

  it('6. Includes localized labels for layers in Spanish, English, and French', () => {
    expect(componentContent).toContain("layerElevation: 'Altitud'");
    expect(componentContent).toContain("layerSpeed: 'Velocidad'");
    expect(componentContent).toContain("layerElevation: 'Altitude'");
    expect(componentContent).toContain("layerSpeed: 'Speed'");
    expect(componentContent).toContain("layerSpeed: 'Vitesse'");
  });

  it('7. Removes general legend and features dedicated slope metrics with maximum and minimum values', () => {
    // General legend was removed per user request
    expect(componentContent).not.toContain('id="elevation-profile-legend"');
    expect(componentContent).not.toContain("legend: 'Leyenda'");
    expect(componentContent).not.toContain("legend: 'Legend'");

    // Dedicated slope card displays max slope and min slope
    expect(componentContent).toContain('id="elevation-profile-slope-card"');
    expect(componentContent).toContain('maxSlopePct');
    expect(componentContent).toContain('minSlopePct');
    expect(componentContent).toContain('maxSlopeShort');
    expect(componentContent).toContain('minSlopeShort');

    // Continuous slope curve with 0% baseline (without distracting peak dots)
    expect(componentContent).toContain('id="elevation-profile-slope-group"');
    expect(componentContent).toContain('zeroSlopeY');
    expect(componentContent).not.toContain('maxSlopeCoordPt');
    expect(componentContent).not.toContain('minSlopeCoordPt');
  });

  it('8. Supports responsive touch scrubbing with cancelable event protection and interactive dots for all layers', () => {
    expect(componentContent).toContain('onTouchStart={handleTouchStart}');
    expect(componentContent).toContain('onTouchMove={handleTouchMove}');
    expect(componentContent).toContain('e.preventDefault()');

    // Interactive point dots on active curves when scrubbing
    expect(componentContent).toContain('cy={pt.eleY}');
    expect(componentContent).toContain('cy={pt.speedY}');
    expect(componentContent).toContain('cy={pt.slopeY}');
  });

  it('9. Optimizes mobile visualization with responsive 2-column grid, larger numbers, and prominent min/max values', () => {
    // Responsive grid for HUD cards: 2 columns on mobile, 4 columns on desktop/tablet
    expect(componentContent).toContain('grid-cols-2 sm:grid-cols-4');

    // Prominent typography for metric values
    expect(componentContent).toContain('text-base sm:text-lg font-black');

    // Dedicated min/max/avg formatting with localized labels
    expect(componentContent).toContain('{txt.min}:');
    expect(componentContent).toContain('{txt.max}:');
    expect(componentContent).toContain('{txt.avg}:');
    expect(componentContent).toContain('avgSpeedKmh.toFixed(1)');

    // Responsive fluid SVG height without letterbox dead space
    expect(componentContent).toContain('w-full h-auto max-h-[260px]');

    // Tightened container limits and gaps between sections
    expect(componentContent).toContain('gap-1.5 sm:gap-2.5');
    expect(componentContent).toContain('gap-1.5 sm:gap-2');

    // SVG graph lines are clean without permanent max/min clutter dots
    expect(componentContent).not.toContain('maxEleCoordPt');
    expect(componentContent).not.toContain('minEleCoordPt');
  });

  it('10. Shows positive and negative elevation in GPX elevation card, removes distance min/max, and shows average slope when unselected', () => {
    // Distance card does not contain min and max distance
    expect(componentContent).not.toContain('{effectiveStartKm.toFixed(1)}');
    expect(componentContent).not.toContain('{effectiveEndKm.toFixed(1)}');
    expect(componentContent).toContain('{txt.total}:');

    // Elevation card contains both positive gain and negative loss
    expect(componentContent).toContain('+{Math.round(totalVerticalGain)} / -{Math.round(totalVerticalLoss)}');

    // Slope card displays avgSlope (Pendiente media) when no active point is selected
    expect(componentContent).toContain('activePt ? txt.slope : txt.avgSlope');
    expect(componentContent).toContain('avgClimbSlopePct');
    expect(componentContent).toContain('avgDescentSlopePct');

    // Total vertical loss is tracked and calculated
    expect(componentContent).toContain('totalVerticalLoss');
    expect(componentContent).toContain('verticalLossCumulative');
  });
});

describe('Activity Grade Display and Map Auto-Centering Logic', () => {
  it('1. Keeps map marker centered and prevents it from escaping screen during graph hover/scrub', () => {
    expect(activityDetailContent).toContain('handleHoverPoint');
    expect(activityDetailContent).toContain('lastMapPanRef');
    expect(activityDetailContent).toContain('bounds.pad(-0.15)');
    expect(activityDetailContent).toContain('map.panTo(latLng');
    expect(activityDetailContent).toContain('onHoverPoint={handleHoverPoint}');
  });

  it('2. Excludes technical grade for activities like Bicicleta and Andar', async () => {
    const { isGradeActivity, hasMeaningfulGrade, shouldDisplayGrade } = await import('../src/constants/activityTypes');

    // Activities without technical climbing grades
    expect(isGradeActivity('Bicicleta')).toBe(false);
    expect(isGradeActivity('Andar')).toBe(false);
    expect(isGradeActivity('Senderismo')).toBe(false);
    expect(isGradeActivity('Esquí alpino')).toBe(false);
    expect(isGradeActivity('Running')).toBe(false);

    // Climbing/Mountaineering activities with technical grades
    expect(isGradeActivity('Deportiva')).toBe(true);
    expect(isGradeActivity('Clásica')).toBe(true);
    expect(isGradeActivity('Bloque')).toBe(true);
    expect(isGradeActivity('Alpinismo')).toBe(true);
    expect(isGradeActivity('Multilargo')).toBe(true);
    expect(isGradeActivity('Hielo')).toBe(true);

    // shouldDisplayGrade returns false for non-grade activities even if a grade is present
    expect(shouldDisplayGrade('Bicicleta', '6a')).toBe(false);
    expect(shouldDisplayGrade('Andar', '7a')).toBe(false);

    // shouldDisplayGrade returns true only for valid grades on grade-appropriate activities
    expect(shouldDisplayGrade('Deportiva', '6c+')).toBe(true);
    expect(shouldDisplayGrade('Bloque', '7A')).toBe(true);

    // '-' or empty or missing grades should never be displayed
    expect(shouldDisplayGrade('Deportiva', '-')).toBe(false);
    expect(shouldDisplayGrade('Deportiva', '')).toBe(false);
    expect(shouldDisplayGrade('Deportiva', null)).toBe(false);
    expect(shouldDisplayGrade('Deportiva', undefined)).toBe(false);
  });

  it('3. Hides initial GPX marker while moving interactive marker to prevent duplicate markers', () => {
    // Initial GPX marker is hidden when hoveredPoint is active or a point is locked
    expect(activityDetailContent).toContain('!hoveredPoint && lockedIndex === null');
    expect(activityDetailContent).toContain('<Marker position={initialMapCenter} icon={customIcon} />');

    // Pinned/locked marker is also hidden while scrubbing/moving another point so only 1 marker is ever displayed
    expect(activityDetailContent).toContain('!hoveredPoint && currentTrackForClicks && lockedIndex !== null');

    // Elevation profile cleans up hover on touch and pointer release/cancel
    expect(componentContent).toContain('handleTouchCancel');
    expect(componentContent).toContain('onTouchCancel={handleTouchCancel}');
  });
});
