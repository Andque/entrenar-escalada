import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const BIB = path.join(ROOT, 'biblioteca');

const fuentes = JSON.parse(fs.readFileSync(path.join(BIB, 'fuentes.json'), 'utf8'));
const taxonomia = JSON.parse(fs.readFileSync(path.join(BIB, 'taxonomia_ejercicios.json'), 'utf8'));
const lesiones = JSON.parse(fs.readFileSync(path.join(BIB, 'reglas_lesiones.json'), 'utf8'));
const ejercicios = JSON.parse(fs.readFileSync(path.join(BIB, 'ejercicios.json'), 'utf8'));

const validSourceIds = new Set(fuentes.map((f) => f.id));
const validCategoryIds = new Set(taxonomia.categories.map((c) => c.id));
const validPhaseIds = new Set(taxonomia.macrocyclePhases.map((p) => p.id));
const validEnvIds = new Set(taxonomia.environments.map((e) => e.id));
const validInjuryIds = new Set(Object.keys(lesiones));
const validEquipment = new Set([
  'hangboard',
  'campus_board',
  'boulder_gym',
  'lead_wall',
  'spray_wall',
  'system_board',
  'weights_rings',
  'outdoor_rock',
]);
const validTiers = new Set(['novice', 'intermediate', 'advanced', 'elite']);
const validDiagrams = new Set([
  'none',
  'grip_half_crimp',
  'grip_open_drag',
  'grip_full_crimp_warning',
  'grip_pinch_nohang',
  'scapula_hang_posture',
  'footwork_precision_edging',
]);

const errors = [];
const seenIds = new Set();
const seenNames = new Set();
const byCategory = {};
const byPhase = {};
const byOrigin = {};

if (ejercicios.length < 220) {
  errors.push(`Expected >= 220 exercises, found ${ejercicios.length}`);
}

for (const e of ejercicios) {
  if (seenIds.has(e.id)) errors.push(`Duplicate id: ${e.id}`);
  seenIds.add(e.id);

  if (seenNames.has(e.name)) errors.push(`Duplicate name: ${e.name}`);
  seenNames.add(e.name);

  if (!validCategoryIds.has(e.category)) errors.push(`${e.id}: invalid category ${e.category}`);
  if (!validEnvIds.has(e.environment)) errors.push(`${e.id}: invalid environment ${e.environment}`);
  if (!validPhaseIds.has(e.primaryMacrocyclePhase)) {
    errors.push(`${e.id}: invalid primaryMacrocyclePhase ${e.primaryMacrocyclePhase}`);
  }
  if (!e.macrocyclePhases.includes(e.primaryMacrocyclePhase)) {
    errors.push(`${e.id}: primaryMacrocyclePhase not included in macrocyclePhases`);
  }
  for (const ph of e.macrocyclePhases) {
    if (!validPhaseIds.has(ph)) errors.push(`${e.id}: invalid phase ${ph}`);
  }
  if (!validTiers.has(e.minTier)) errors.push(`${e.id}: invalid minTier ${e.minTier}`);

  for (const eq of e.requiredEquipment) {
    if (!validEquipment.has(eq)) errors.push(`${e.id}: invalid equipment ${eq}`);
  }
  for (const inj of e.contraindicatedInjuries) {
    if (!validInjuryIds.has(inj)) errors.push(`${e.id}: invalid injury ${inj}`);
  }

  if (!e.timerPreset || typeof e.timerPreset.sets !== 'number' || typeof e.timerPreset.workSeconds !== 'number') {
    errors.push(`${e.id}: incomplete timerPreset`);
  }

  if (!e.loadAdjustment || !e.loadAdjustment.targetRpe || !e.loadAdjustment.stopCriterion || !e.loadAdjustment.howToAdjust) {
    errors.push(`${e.id}: incomplete loadAdjustment`);
  }

  if (!Array.isArray(e.progressionLadder) || e.progressionLadder.length < 3) {
    errors.push(`${e.id}: progressionLadder must have >= 3 levels`);
  } else {
    e.progressionLadder.forEach((st, idx) => {
      if (st.level !== idx + 1) errors.push(`${e.id}: progression step level mismatch at index ${idx}`);
      if (!st.name || !st.prescription || !st.unlockCriteria) {
        errors.push(`${e.id}: incomplete progression step ${idx + 1}`);
      }
    });
  }

  if (!Array.isArray(e.coachingCues) || e.coachingCues.length < 1) {
    errors.push(`${e.id}: missing coachingCues`);
  }
  if (!Array.isArray(e.commonMistakes) || e.commonMistakes.length < 1) {
    errors.push(`${e.id}: missing commonMistakes`);
  }
  if (!Array.isArray(e.primaryMuscles) || e.primaryMuscles.length < 1) {
    errors.push(`${e.id}: missing primaryMuscles`);
  }
  if (!Array.isArray(e.secondaryMuscles) || e.secondaryMuscles.length < 1) {
    errors.push(`${e.id}: missing secondaryMuscles`);
  }
  if (!Array.isArray(e.equipmentText) || e.equipmentText.length < 1) {
    errors.push(`${e.id}: missing equipmentText`);
  }
  if (!Array.isArray(e.howToPerform) || e.howToPerform.length < 3) {
    errors.push(`${e.id}: howToPerform must have >= 3 clear steps`);
  }
  if (!validDiagrams.has(e.diagramType)) {
    errors.push(`${e.id}: invalid or deprecated diagramType "${e.diagramType}"`);
  }
  if (e.timerPreset.mode === 'pnf_crac' && (!Array.isArray(e.timerPreset.phases) || e.timerPreset.phases.length < 2)) {
    errors.push(`${e.id}: pnf_crac timerPreset missing phases`);
  }
  const serialized = JSON.stringify(e);
  if (serialized.includes('$') || serialized.includes('PREC-AUCI') || serialized.includes('...')) {
    errors.push(`${e.id}: contains raw LaTeX/typo/ellipsis`);
  }

  for (const c of e.citations) {
    if (!validSourceIds.has(c.sourceId)) {
      errors.push(`${e.id}: unknown citation sourceId "${c.sourceId}"`);
    }
    if (!c.chapter || !c.pages || !c.rationale) {
      errors.push(`${e.id}: incomplete citation fields`);
    }
  }

  byCategory[e.category] = (byCategory[e.category] || 0) + 1;
  byPhase[e.primaryMacrocyclePhase] = (byPhase[e.primaryMacrocyclePhase] || 0) + 1;
  for (const tag of e.sourceOriginTags || []) {
    byOrigin[tag] = (byOrigin[tag] || 0) + 1;
  }
}

for (const cid of validCategoryIds) {
  if (!byCategory[cid]) errors.push(`Category "${cid}" has 0 exercises`);
}
for (const pid of validPhaseIds) {
  if (!byPhase[pid]) errors.push(`Macrocycle phase "${pid}" has 0 primary exercises`);
}

if (errors.length > 0) {
  console.error('VALIDATION FAILED:\n' + errors.join('\n'));
  process.exit(1);
}

console.log('=== VALIDATION PASSED 100% ===');
console.log('Total individual exercises:', ejercicios.length);
console.log('By Category:', byCategory);
console.log('By Primary Macrocycle Phase:', byPhase);
console.log('By Source Origin:', byOrigin);
