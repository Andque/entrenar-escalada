import type { GradeScale } from './types.js';

interface GradeRow {
  index: number;
  french: string;
  font: string;
  vscale: string;
  yds: string;
}

export const GRADE_TABLE: GradeRow[] = [
  { index: 0, french: '4a', font: '4', vscale: 'V0-', yds: '5.6' },
  { index: 1, french: '4b', font: '4+', vscale: 'V0', yds: '5.7' },
  { index: 2, french: '4c', font: '4+', vscale: 'V0', yds: '5.8' },
  { index: 3, french: '5a', font: '5', vscale: 'V1', yds: '5.9' },
  { index: 4, french: '5b', font: '5+', vscale: 'V2', yds: '5.10a' },
  { index: 5, french: '5c', font: '5+', vscale: 'V2', yds: '5.10b' },
  { index: 6, french: '6a', font: '6A', vscale: 'V3', yds: '5.10c' },
  { index: 7, french: '6a+', font: '6A+', vscale: 'V3', yds: '5.10d' },
  { index: 8, french: '6b', font: '6B', vscale: 'V4', yds: '5.11a' },
  { index: 9, french: '6b+', font: '6B+', vscale: 'V4', yds: '5.11b' },
  { index: 10, french: '6c', font: '6C', vscale: 'V5', yds: '5.11c' },
  { index: 11, french: '6c+', font: '6C+', vscale: 'V5', yds: '5.11d' },
  { index: 12, french: '7a', font: '7A', vscale: 'V6', yds: '5.12a' },
  { index: 13, french: '7a+', font: '7A+', vscale: 'V7', yds: '5.12b' },
  { index: 14, french: '7b', font: '7B', vscale: 'V8', yds: '5.12c' },
  { index: 15, french: '7b+', font: '7B+', vscale: 'V8', yds: '5.12d' },
  { index: 16, french: '7c', font: '7C', vscale: 'V9', yds: '5.13a' },
  { index: 17, french: '7c+', font: '7C+', vscale: 'V10', yds: '5.13b' },
  { index: 18, french: '8a', font: '8A', vscale: 'V11', yds: '5.13c' },
  { index: 19, french: '8a+', font: '8A+', vscale: 'V12', yds: '5.13d' },
  { index: 20, french: '8b', font: '8B', vscale: 'V13', yds: '5.14a' },
  { index: 21, french: '8b+', font: '8B+', vscale: 'V14', yds: '5.14b' },
  { index: 22, french: '8c', font: '8C', vscale: 'V15', yds: '5.14c' },
  { index: 23, french: '8c+', font: '8C+', vscale: 'V16', yds: '5.14d' },
  { index: 24, french: '9a', font: '9A', vscale: 'V17', yds: '5.15a' },
  { index: 25, french: '9a+', font: '9A', vscale: 'V17', yds: '5.15b' },
  { index: 26, french: '9b', font: '9A', vscale: 'V17', yds: '5.15c' },
  { index: 27, french: '9b+', font: '9A', vscale: 'V17', yds: '5.15d' },
];

export function parseGradeToIndex(grade: string, scale: GradeScale): number {
  const normalized = grade.trim().toLowerCase();
  const exact = GRADE_TABLE.find((row) => row[scale].toLowerCase() === normalized);
  if (exact) return exact.index;
  const anyScale = GRADE_TABLE.find(
    (row) =>
      row.french.toLowerCase() === normalized ||
      row.font.toLowerCase() === normalized ||
      row.vscale.toLowerCase() === normalized ||
      row.yds.toLowerCase() === normalized
  );
  return anyScale ? anyScale.index : 8;
}

export function indexToGrade(index: number, scale: GradeScale): string {
  const clamped = Math.max(0, Math.min(GRADE_TABLE.length - 1, Math.round(index)));
  return GRADE_TABLE[clamped][scale];
}

export function convertGrade(grade: string, from: GradeScale, to: GradeScale): string {
  return indexToGrade(parseGradeToIndex(grade, from), to);
}

export function shiftGrade(grade: string, scale: GradeScale, deltaSteps: number): string {
  return indexToGrade(parseGradeToIndex(grade, scale) + deltaSteps, scale);
}

export function getGradeOptions(scale: GradeScale): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const row of GRADE_TABLE) {
    const val = row[scale];
    if (!seen.has(val)) {
      seen.add(val);
      out.push(val);
    }
  }
  return out;
}
