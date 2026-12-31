import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { exportPlanToMarkdown } from './exporter.js';
import { PROJECT_ROOT } from './storage.js';
import type {
  ClimberProfile,
  MacrocyclePlan,
  PlanValidationReport,
  SessionLog,
  ValidatorFinding,
} from './types.js';

export interface RunPlanValidatorOptions {
  asOf?: string;
  pythonBin?: string;
}

function resolvePythonBin(override?: string): string {
  if (override) return override;
  const venvUnix = path.join(PROJECT_ROOT, '.venv', 'bin', 'python');
  if (fs.existsSync(venvUnix)) return venvUnix;
  const venvWin = path.join(PROJECT_ROOT, '.venv', 'Scripts', 'python.exe');
  if (fs.existsSync(venvWin)) return venvWin;
  return process.platform === 'win32' ? 'python' : 'python3';
}

/**
 * Executes `scripts/validar_plan.py --json` against an in-memory candidate plan
 * without mutating `training/plan.json`. Always cleans up temporary files.
 */
export function runPlanValidator(
  plan: MacrocyclePlan,
  profile: ClimberProfile,
  logs: SessionLog[],
  options: RunPlanValidatorOptions = {}
): PlanValidationReport {
  const checkedAt = new Date().toISOString();
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'climbing-plan-validate-'));

  try {
    const planPath = path.join(tmpDir, 'plan.json');
    const planMdPath = path.join(tmpDir, 'plan.md');
    const profilePath = path.join(tmpDir, 'profile.json');
    const logsPath = path.join(tmpDir, 'logs.json');

    fs.writeFileSync(planPath, JSON.stringify(plan, null, 2), 'utf-8');
    fs.writeFileSync(planMdPath, exportPlanToMarkdown(plan, profile, logs), 'utf-8');
    fs.writeFileSync(profilePath, JSON.stringify(profile, null, 2), 'utf-8');
    fs.writeFileSync(logsPath, JSON.stringify(logs, null, 2), 'utf-8');

    const validatorScript = path.join(PROJECT_ROOT, 'scripts', 'validar_plan.py');
    const args = [
      validatorScript,
      '--plan',
      planPath,
      '--profile',
      profilePath,
      '--logs',
      logsPath,
      '--json',
    ];
    if (options.asOf) {
      args.push('--as-of', options.asOf);
    }

    let stdout = '';
    let exitCode = 0;

    try {
      stdout = execFileSync(resolvePythonBin(options.pythonBin), args, {
        cwd: PROJECT_ROOT,
        encoding: 'utf-8',
        stdio: ['ignore', 'pipe', 'pipe'],
        timeout: 20_000,
      });
    } catch (err: unknown) {
      const execErr = err as { status?: number | null; stdout?: string | Buffer; stderr?: string | Buffer; message?: string };
      exitCode = typeof execErr.status === 'number' ? execErr.status : 1;
      stdout =
        typeof execErr.stdout === 'string'
          ? execErr.stdout
          : Buffer.isBuffer(execErr.stdout)
            ? execErr.stdout.toString('utf-8')
            : '';
      if (!stdout.trim()) {
        const stderr =
          typeof execErr.stderr === 'string'
            ? execErr.stderr
            : Buffer.isBuffer(execErr.stderr)
              ? execErr.stderr.toString('utf-8')
              : execErr.message ?? 'Unknown validator execution error';
        return {
          passed: false,
          exitCode,
          errors: [
            {
              severity: 'ERROR',
              code: 'VALIDATOR_EXEC_ERROR',
              location: 'scripts/validar_plan.py',
              message: `Error ejecutando validar_plan.py: ${stderr.trim()}`,
              citation: 'scripts/validar_plan.py',
            },
          ],
          warnings: [],
          checkedAt,
        };
      }
    }

    const parsed = JSON.parse(stdout) as {
      passed?: boolean;
      errors?: ValidatorFinding[];
      warnings?: ValidatorFinding[];
    };
    const errors = Array.isArray(parsed.errors) ? parsed.errors : [];
    const warnings = Array.isArray(parsed.warnings) ? parsed.warnings : [];

    return {
      passed: exitCode === 0 && Boolean(parsed.passed) && errors.length === 0,
      exitCode,
      errors,
      warnings,
      checkedAt,
    };
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}
