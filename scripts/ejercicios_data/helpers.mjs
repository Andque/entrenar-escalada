const VALID_CATEGORIES = new Set([
  'gym_pull_push',
  'gym_legs_posterior',
  'core_tension',
  'finger_strength',
  'power_rfd',
  'endurance',
  'footwork',
  'movement_tactics',
  'mobility_prehab',
]);

const VALID_PHASES = new Set([
  'base_accumulation',
  'hypertrophy_conditioning',
  'max_strength',
  'power_rfd',
  'power_endurance_pe',
  'peak_taper',
  'all_year_prehab_mobility',
]);

const VALID_DIAGRAMS = new Set([
  'none',
  'grip_half_crimp',
  'grip_open_drag',
  'grip_full_crimp_warning',
  'grip_pinch_nohang',
  'scapula_hang_posture',
  'footwork_precision_edging',
  'hip_dropknee_flag',
  'campus_power_rfd',
  'energy_interval_timeline',
  'core_lever_tension',
  'mobility_hip_pnf',
  'prehab_iyt_tendon',
]);

const VALID_LOAD_MODELS = new Set([
  'pct_total_hang',
  'pct_one_arm_hang',
  'pct_1rm_pull',
  'pct_one_arm_pull',
  'pct_total_dip',
  'pct_bw_external',
  'relative_route_grade',
  'relative_boulder_grade',
  'rpe_velocity_loss',
  'pain_rom_threshold',
]);

export function ex(def) {
  if (!def.id || !def.name || !def.shortSummary) {
    throw new Error(`Missing id/name/shortSummary in ${JSON.stringify(def.id)}`);
  }
  if (!VALID_CATEGORIES.has(def.category)) {
    throw new Error(`Invalid category ${def.category} in ${def.id}`);
  }
  if (!VALID_PHASES.has(def.primaryMacrocyclePhase)) {
    throw new Error(`Invalid primaryMacrocyclePhase ${def.primaryMacrocyclePhase} in ${def.id}`);
  }
  if (!Array.isArray(def.macrocyclePhases) || def.macrocyclePhases.length === 0) {
    throw new Error(`Missing macrocyclePhases in ${def.id}`);
  }
  for (const ph of def.macrocyclePhases) {
    if (!VALID_PHASES.has(ph)) throw new Error(`Invalid phase ${ph} in ${def.id}`);
  }
  if (!VALID_DIAGRAMS.has(def.diagramType)) {
    throw new Error(`Invalid diagramType ${def.diagramType} in ${def.id}`);
  }
  if (!def.loadAdjustment || !VALID_LOAD_MODELS.has(def.loadAdjustment.model)) {
    throw new Error(`Invalid loadAdjustment.model in ${def.id}`);
  }
  if (!Array.isArray(def.progressionLadder) || def.progressionLadder.length < 3) {
    throw new Error(`progressionLadder must have >= 3 steps in ${def.id}`);
  }
  if (!Array.isArray(def.citations) || def.citations.length < 1) {
    throw new Error(`citations required in ${def.id}`);
  }
  return {
    gripTypes: [],
    requiredEquipment: [],
    contraindicatedInjuries: [],
    highTendonLoad: false,
    minYearsClimbing: 0,
    ...def,
  };
}

export function cite(sourceId, chapter, pages, rationale) {
  return { sourceId, chapter, pages, rationale };
}

export function step(level, name, prescription, unlockCriteria) {
  return { level, name, prescription, unlockCriteria };
}
