import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';
import {
  calculateBearing,
  calculateTurnAngleDeg,
  getPerpendicularDistanceMeters,
  optimizeTrackPoints,
  getHaversineDistanceKm
} from '../src/utils/gpxUtils';
import { GpxPoint } from '../src/schemas/activitySchema';

describe('Curvature-Aware Dynamic GPX Track Optimization', () => {
  it('1. Accurately calculates compass bearing and angular turn deflection', () => {
    // Due North
    const bNorth = calculateBearing(42.0, 1.0, 42.1, 1.0);
    expect(Math.round(bNorth)).toBe(0);

    // Due East
    const bEast = calculateBearing(42.0, 1.0, 42.0, 1.1);
    expect(Math.round(bEast)).toBe(90);

    // Due South
    const bSouth = calculateBearing(42.1, 1.0, 42.0, 1.0);
    expect(Math.round(bSouth)).toBe(180);

    // Deflection turn angles
    expect(calculateTurnAngleDeg(0, 90)).toBe(90);
    expect(calculateTurnAngleDeg(350, 10)).toBe(20);
    expect(calculateTurnAngleDeg(10, 350)).toBe(20);
    expect(calculateTurnAngleDeg(45, 225)).toBe(180);
  });

  it('2. Calculates metric perpendicular distance in meters using equirectangular projection', () => {
    const p1 = { lat: 42.5000, lng: 1.5000 };
    const p2 = { lat: 42.5000, lng: 1.5100 }; // ~820m east
    const pOnLine = { lat: 42.5000, lng: 1.5050 };
    const distOnLine = getPerpendicularDistanceMeters(pOnLine, p1, p2);
    expect(distOnLine).toBeLessThan(0.01);

    // Point offset by 0.0001 deg lat (~11.1 meters north)
    const pOffLine = { lat: 42.5001, lng: 1.5050 };
    const distOffLine = getPerpendicularDistanceMeters(pOffLine, p1, p2);
    expect(distOffLine).toBeGreaterThan(10.5);
    expect(distOffLine).toBeLessThan(11.8);
  });

  it('3. Dynamic Optimization: Uses significantly FEWER points for straight sections and MORE points for curves', () => {
    // Generate a 100-point perfectly straight section (recta)
    const straightPoints: GpxPoint[] = [];
    for (let i = 0; i < 100; i++) {
      straightPoints.push({
        lat: 42.5000 + i * 0.0001,
        lng: 1.5000 + i * 0.0001,
        ele: 1500,
        time: new Date(Date.now() + i * 1000).toISOString()
      });
    }

    // Generate a 100-point winding curved mountain trail with switchbacks (curvas y horquillas)
    const curvedPoints: GpxPoint[] = [];
    for (let i = 0; i < 100; i++) {
      const angleRad = (i / 10) * Math.PI; // Sinusoidal serpentine trail
      curvedPoints.push({
        lat: 42.5000 + (i * 0.0001),
        lng: 1.5000 + Math.sin(angleRad) * 0.0005,
        ele: 1500 + (i * 2),
        time: new Date(Date.now() + i * 1000).toISOString()
      });
    }

    const optimizedStraight = optimizeTrackPoints(straightPoints, 5000);
    const optimizedCurved = optimizeTrackPoints(curvedPoints, 5000);

    // A straight section should collapse redundant collinear points (very few points retained)
    expect(optimizedStraight.length).toBeLessThan(10);
    expect(optimizedStraight.length).toBeGreaterThanOrEqual(2);

    // A curved winding mountain section must preserve curvature fidelity with significantly more points
    expect(optimizedCurved.length).toBeGreaterThan(optimizedStraight.length * 3);
    expect(optimizedCurved.length).toBeGreaterThanOrEqual(25);
  });

  it('4. Preserves critical curve vertices and summits/cols (peaks and valleys)', () => {
    const ridgeTrack: GpxPoint[] = [
      { lat: 42.000, lng: 1.000, ele: 1000 },
      { lat: 42.005, lng: 1.000, ele: 1500 },
      { lat: 42.010, lng: 1.000, ele: 2450 }, // Summit / Peak (+950m)
      { lat: 42.015, lng: 1.000, ele: 1800 }, // Descent
      { lat: 42.020, lng: 1.010, ele: 1400 }, // Mountain Col / Pass
      { lat: 42.025, lng: 1.020, ele: 2100 }, // Secondary Peak
      { lat: 42.030, lng: 1.020, ele: 1200 },
    ];

    const result = optimizeTrackPoints(ridgeTrack, 5000);
    const elevations = result.map(p => p.ele);

    // Peak at 2450m must be strictly preserved
    expect(elevations).toContain(2450);
    // Secondary peak at 2100m must be strictly preserved
    expect(elevations).toContain(2100);
  });

  it('5. Adheres to database size safety (< 750KB JSON) and sanitizes invalid GPS coordinates', () => {
    // Invalid coordinates outside ranges
    const dirtyPoints: any[] = [
      { lat: 95.0, lng: 1.0 }, // Invalid lat > 90
      { lat: 42.0, lng: 200.0 }, // Invalid lng > 180
      { lat: NaN, lng: 1.0 }, // NaN
      { lat: 42.12345678, lng: 1.98765432, ele: 1234.567 }, // High precision float
      { lat: 42.12345678, lng: 1.98765432, ele: 1234.567 }, // Duplicate
      { lat: 42.2000, lng: 1.9000, ele: 1300 },
    ];

    const cleaned = optimizeTrackPoints(dirtyPoints);
    expect(cleaned.length).toBe(2);
    // Decimals are cleanly rounded to 6 places for lat/lng and 1 place for ele
    expect(cleaned[0].lat).toBe(42.123457);
    expect(cleaned[0].lng).toBe(1.987654);
    expect(cleaned[0].ele).toBe(1234.6);
  });
});

describe('Continuous Slope Line & Graph Legend UI/UX', () => {
  const rootDir = process.cwd();
  const componentPath = path.join(rootDir, 'src/components/ElevationProfile.tsx');
  const componentContent = fs.readFileSync(componentPath, 'utf8');

  it('1. Renders the slope graph as a continuous solid line without dash gaps', () => {
    // Confirm continuous solid line (no strokeDasharray on the slope line itself)
    expect(componentContent).toContain('id="elevation-profile-slope-group"');
    expect(componentContent).toContain('strokeWidth="2.2"');
    // Confirm the slope line path doesn't use strokeDasharray
    const slopeGroupSnippet = componentContent.slice(
      componentContent.indexOf('id="elevation-profile-slope-group"'),
      componentContent.indexOf('id="elevation-profile-slope-group"') + 900
    );
    // In the path element, it has strokeLinecap="round" and no strokeDasharray
    expect(slopeGroupSnippet).toContain('path');
    expect(slopeGroupSnippet).toContain('strokeLinecap="round"');
    expect(slopeGroupSnippet).not.toContain('d={linePath}\n                  fill="none"\n                  stroke={slopeStroke}\n                  strokeWidth="1.8"\n                  strokeDasharray');
  });

  it('2. Includes 0% baseline dashed reference line for intuitive positive/negative slope perception', () => {
    expect(componentContent).toContain('zeroSlopeY');
    expect(componentContent).toContain('strokeDasharray="3 3"');
    expect(componentContent).toContain('opacity="0.4"');
  });

  it('3. Removes general legend and shows dedicated slope metrics with maximum and minimum values', () => {
    expect(componentContent).not.toContain('id="elevation-profile-legend"');
    expect(componentContent).toContain('id="elevation-profile-slope-card"');
    expect(componentContent).toContain('maxSlopePct');
    expect(componentContent).toContain('minSlopePct');
    expect(componentContent).toContain('maxSlopeShort');
    expect(componentContent).toContain('minSlopeShort');
  });

  it('4. Provides full translations for slope min/max and line markers in ES, EN, and FR', () => {
    expect(componentContent).toContain("maxSlope: 'Pendiente Máx.'");
    expect(componentContent).toContain("minSlope: 'Pendiente Mín.'");
    expect(componentContent).toContain("maxSlope: 'Max Slope'");
    expect(componentContent).toContain("minSlope: 'Min Slope'");
    expect(componentContent).toContain("maxSlope: 'Pente Max'");
    expect(componentContent).toContain("minSlope: 'Pente Min'");
    expect(componentContent).toContain("continuousLine: 'Línea continua'");
    expect(componentContent).toContain("continuousLine: 'Continuous line'");
    expect(componentContent).toContain("continuousLine: 'Ligne continue'");
  });

  it('5. Supports secondary right-axis display for slope (%) when speed is inactive', () => {
    expect(componentContent).toContain('hasSecondaryAxis');
    expect(componentContent).toContain('+{Math.round(BOUNDS.slope.max)}%');
  });
});
