import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { GYM_PULL } from './ejercicios_data/01_gym_pull.mjs';
import { GYM_PUSH_ANTAGONIST } from './ejercicios_data/02_gym_push_antagonist.mjs';
import { GYM_LEGS_POSTERIOR } from './ejercicios_data/03_gym_legs_posterior.mjs';
import { CORE_TENSION } from './ejercicios_data/04_core_tension.mjs';
import { FINGER_STRENGTH } from './ejercicios_data/05_finger_strength.mjs';
import { POWER_RFD } from './ejercicios_data/06_power_rfd.mjs';
import { ENDURANCE } from './ejercicios_data/07_endurance.mjs';
import { FOOTWORK } from './ejercicios_data/08a_footwork.mjs';
import { MOVEMENT_MENTAL } from './ejercicios_data/08b_movement_mental.mjs';
import { MOBILITY_PNF } from './ejercicios_data/09a_mobility_pnf.mjs';
import { PREHAB_REHAB } from './ejercicios_data/09b_prehab_rehab.mjs';
import { ENRICHMENT_01_04 } from './ejercicios_data/enrichment_01_04.mjs';
import { ENRICHMENT_05_07 } from './ejercicios_data/enrichment_05_07.mjs';
import { ENRICHMENT_08_09 } from './ejercicios_data/enrichment_08_09.mjs';
import { resolveMuscles } from './ejercicios_data/muscles_map.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const OUT_PATH = path.join(ROOT, 'biblioteca', 'ejercicios.json');

const ENRICHMENT_BY_ID = {
  ...ENRICHMENT_01_04,
  ...ENRICHMENT_05_07,
  ...ENRICHMENT_08_09,
};

const allExercises = [
  ...GYM_PULL,
  ...GYM_PUSH_ANTAGONIST,
  ...GYM_LEGS_POSTERIOR,
  ...CORE_TENSION,
  ...FINGER_STRENGTH,
  ...POWER_RFD,
  ...ENDURANCE,
  ...FOOTWORK,
  ...MOVEMENT_MENTAL,
  ...MOBILITY_PNF,
  ...PREHAB_REHAB,
].map((item) => {
  const patch = ENRICHMENT_BY_ID[item.id];
  if (!patch) {
    throw new Error(`Missing 1-by-1 enrichment entry for exercise ID: ${item.id}`);
  }
  return {
    ...item,
    ...patch,
    ...resolveMuscles(item),
  };
});

fs.writeFileSync(OUT_PATH, JSON.stringify(allExercises, null, 2) + '\n', 'utf8');
console.log(`Generated ${allExercises.length} exercises -> ${OUT_PATH}`);
