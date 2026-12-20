import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const MOBILE_ROOT = path.resolve(__dirname, '..');
const WORKSPACE_ROOT = path.resolve(MOBILE_ROOT, '..');
const OUT_DIR = path.join(MOBILE_ROOT, 'src', 'data', 'generated');

fs.mkdirSync(OUT_DIR, { recursive: true });

const EXPECTED_INJURY_KEYS_V2 = [
  'pulley_a2_a4',
  'elbow_tendinopathy',
  'shoulder_impingement',
  'finger_synovitis',
  'wrist_strain',
  'skin_overuse',
  'youth_epiphysis_growth_plate',
  'lower_back_knee_overuse',
];

const filesToCopy = [
  ['biblioteca/ejercicios.json', 'ejercicios.json'],
  ['biblioteca/taxonomia_ejercicios.json', 'taxonomia_ejercicios.json'],
  ['biblioteca/fuentes.json', 'fuentes.json'],
  ['biblioteca/reglas_lesiones.json', 'reglas_lesiones.json'],
  ['biblioteca/protocolos.json', 'protocolos.json'],
  ['training/profile.json', 'profile.json'],
  ['training/benchmarks.json', 'benchmarks.json'],
  ['training/plan.json', 'master_plan.json'],
];

const optionalArrayFiles = [
  ['training/sends.json', 'sends.json'],
  ['training/checkins.json', 'checkins.json'],
];

const parsed = {};

for (const [srcRel, destName] of filesToCopy) {
  const srcPath = path.join(WORKSPACE_ROOT, srcRel);
  const destPath = path.join(OUT_DIR, destName);
  if (!fs.existsSync(srcPath)) {
    throw new Error(`Missing source file for sync: ${srcPath}`);
  }
  const raw = fs.readFileSync(srcPath, 'utf8');
  parsed[destName] = JSON.parse(raw);
  fs.copyFileSync(srcPath, destPath);
}

for (const [srcRel, destName] of optionalArrayFiles) {
  const srcPath = path.join(WORKSPACE_ROOT, srcRel);
  const destPath = path.join(OUT_DIR, destName);
  if (fs.existsSync(srcPath)) {
    const raw = fs.readFileSync(srcPath, 'utf8');
    const data = JSON.parse(raw);
    if (!Array.isArray(data)) {
      throw new Error(`${srcRel} must have a JSON array root`);
    }
    parsed[destName] = data;
    fs.copyFileSync(srcPath, destPath);
  } else {
    parsed[destName] = [];
    fs.writeFileSync(destPath, '[]\n', 'utf8');
  }
}

// Validate v2 contract invariants on synced files
const lesiones = parsed['reglas_lesiones.json'];
const injuryKeys = Object.keys(lesiones);
const missingInjuryKeys = EXPECTED_INJURY_KEYS_V2.filter((k) => !injuryKeys.includes(k));
if (missingInjuryKeys.length > 0) {
  throw new Error(
    `reglas_lesiones.json missing canonical v2 injury keys: ${missingInjuryKeys.join(', ')}`
  );
}
for (const key of EXPECTED_INJURY_KEYS_V2) {
  const rule = lesiones[key];
  if (typeof rule.maxAcceptablePainScale0to10 !== 'number' || !rule.rule24hCheck) {
    throw new Error(`reglas_lesiones.json[${key}] missing v2 pain/24h clinical fields`);
  }
}

const profile = parsed['profile.json'];
const benchmarks = parsed['benchmarks.json'];
const masterPlan = parsed['master_plan.json'];
const protocolos = parsed['protocolos.json'];
if (!Array.isArray(benchmarks)) {
  throw new Error('training/benchmarks.json must have a JSON array root');
}
if (!Array.isArray(protocolos)) {
  throw new Error('biblioteca/protocolos.json must have a JSON array root');
}
if (!masterPlan || !Array.isArray(masterPlan.microcycles)) {
  throw new Error('training/plan.json must contain a microcycles array');
}

console.log(
  `Synced ${filesToCopy.length + optionalArrayFiles.length} JSON files (schema v${profile.schemaVersion || 1}) -> ${OUT_DIR} ` +
    `[exercises=${parsed['ejercicios.json'].length}, protocols=${protocolos.length}, sources=${parsed['fuentes.json'].length}, ` +
    `injuries=${injuryKeys.length}, benchmarks=${benchmarks.length}, masterPlanWeeks=${masterPlan.microcycles.length}, ` +
    `sends=${parsed['sends.json'].length}, checkins=${parsed['checkins.json'].length}]`
);
