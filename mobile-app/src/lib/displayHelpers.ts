import type { ClimberTier, EnvironmentId, EquipmentId, ExerciseCategoryId } from '../types.ts';

export const TIER_LABELS: Record<ClimberTier, string> = {
  novice: 'Novato',
  intermediate: 'Intermedio',
  advanced: 'Avanzado',
  elite: 'Élite',
};

export const EQUIPMENT_LABELS: Record<EquipmentId, string> = {
  boulder_gym: 'Muro de bloque',
  lead_wall: 'Muro de cuerda',
  hangboard: 'Multipresa',
  system_board: 'Board / Plafón',
  spray_wall: 'Spray Wall',
  campus_board: 'Campus Board',
  weights_rings: 'Gym / Pesas / Anillas',
  outdoor_rock: 'Roca exterior',
};

export function formatExerciseTitle(rawName: string): { shortTitle: string; subtitle?: string } {
  const match = rawName.match(/^(.+?)\s*\(([^()]{3,45})\)\s*$/);
  if (!match) {
    return { shortTitle: rawName };
  }
  return {
    shortTitle: match[1].trim(),
    subtitle: match[2].trim(),
  };
}

export interface CategoryTheme {
  shortTag: string;
  borderClass: string;
  badgeClass: string;
  dotClass: string;
}

const CATEGORY_THEMES: Record<ExerciseCategoryId, CategoryTheme> = {
  finger_strength: {
    shortTag: 'Dedos',
    borderClass: 'border-l-amber-500',
    badgeClass: 'bg-amber-50 text-amber-900 border-amber-200',
    dotClass: 'bg-amber-500',
  },
  power_rfd: {
    shortTag: 'Potencia',
    borderClass: 'border-l-orange-500',
    badgeClass: 'bg-orange-50 text-orange-900 border-orange-200',
    dotClass: 'bg-orange-500',
  },
  endurance: {
    shortTag: 'Resistencia',
    borderClass: 'border-l-rose-500',
    badgeClass: 'bg-rose-50 text-rose-900 border-rose-200',
    dotClass: 'bg-rose-500',
  },
  footwork: {
    shortTag: 'Pies',
    borderClass: 'border-l-sky-500',
    badgeClass: 'bg-sky-50 text-sky-900 border-sky-200',
    dotClass: 'bg-sky-500',
  },
  movement_tactics: {
    shortTag: 'Técnica',
    borderClass: 'border-l-cyan-600',
    badgeClass: 'bg-cyan-50 text-cyan-900 border-cyan-200',
    dotClass: 'bg-cyan-600',
  },
  gym_pull_push: {
    shortTag: 'Tracción/Empuje',
    borderClass: 'border-l-indigo-500',
    badgeClass: 'bg-indigo-50 text-indigo-900 border-indigo-200',
    dotClass: 'bg-indigo-500',
  },
  gym_legs_posterior: {
    shortTag: 'Pierna',
    borderClass: 'border-l-violet-500',
    badgeClass: 'bg-violet-50 text-violet-900 border-violet-200',
    dotClass: 'bg-violet-500',
  },
  core_tension: {
    shortTag: 'Core',
    borderClass: 'border-l-slate-700',
    badgeClass: 'bg-slate-100 text-slate-800 border-slate-200',
    dotClass: 'bg-slate-700',
  },
  mobility_prehab: {
    shortTag: 'Movilidad/Salud',
    borderClass: 'border-l-emerald-500',
    badgeClass: 'bg-emerald-50 text-emerald-900 border-emerald-200',
    dotClass: 'bg-emerald-500',
  },
};

export function getCategoryVisualTheme(cat: ExerciseCategoryId): CategoryTheme {
  return CATEGORY_THEMES[cat] || CATEGORY_THEMES.core_tension;
}

const ENV_BADGES: Record<EnvironmentId, { label: string; short: string }> = {
  wall: { label: 'Pared / Rocódromo', short: 'Pared' },
  hangboard_campus: { label: 'Multipresa / Campus', short: 'Multipresa' },
  gym_weights_rings: { label: 'Barra / Pesas / Anillas', short: 'Gym / Pesas' },
  home_mat: { label: 'Suelo / Esterilla', short: 'Suelo / Casa' },
};

export function getEnvironmentBadge(env: EnvironmentId): { label: string; short: string } {
  return ENV_BADGES[env] || { label: env, short: env };
}
