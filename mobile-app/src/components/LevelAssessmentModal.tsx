import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Award,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Play,
  RotateCcw,
  ShieldAlert,
  Square,
  Timer,
  X,
} from 'lucide-react';
import type {
  AssessmentAreaId,
  ProgressionLevelCode,
  UserAssessmentProfile,
  UserBenchmarksState,
} from '../types.ts';
import {
  estimateFingerPctFromContinuous,
  estimatePullPctFromBwPullups,
  evaluateUserAssessment,
  levelToLabel,
} from '../lib/assessmentEngine.ts';
import {
  estimateBrzycki1RM,
  FONT_GRADES,
  FRENCH_GRADES,
} from '../lib/loadCalculator.ts';

interface Props {
  open: boolean;
  user: UserBenchmarksState;
  isFirstRunPrompt?: boolean;
  initialStep?: number;
  onSaveCalibrated: (nextUser: UserBenchmarksState) => void;
  onSkipForNow?: () => void;
  onClose: () => void;
}

const STEP_LABELS = ['1. Perfil', '2. Dedos', '3. Tracción', '4. Resist.', '5. Core/Mov'];

const LEVEL_BADGE_CLASS: Record<ProgressionLevelCode, string> = {
  A: 'bg-sky-50 text-sky-900 border-sky-200',
  B: 'bg-amber-50 text-amber-900 border-amber-200',
  C: 'bg-emerald-50 text-emerald-900 border-emerald-200',
};

function InlineTestStopwatch({
  label,
  onApplySeconds,
}: {
  label: string;
  onApplySeconds: (sec: number) => void;
}) {
  const [running, setRunning] = useState(false);
  const [seconds, setSeconds] = useState(0);

  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => window.clearInterval(id);
  }, [running]);

  const mins = Math.floor(seconds / 60);
  const rem = seconds % 60;
  const clock = `${mins}:${String(rem).padStart(2, '0')}`;

  return (
    <div className="rounded-xl border border-[#bedcf7] bg-[#f0f7ff]/70 p-2.5 flex items-center justify-between gap-2">
      <div className="min-w-0">
        <div className="text-[10px] font-bold uppercase tracking-wider text-[#0e4a80] inline-flex items-center gap-1">
          <Timer className="h-3 w-3" />
          {label}
        </div>
        <div className="text-lg font-mono font-bold text-slate-900 leading-tight">{clock}</div>
      </div>
      <div className="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          onClick={() => setRunning((r) => !r)}
          className={`rounded-lg px-2.5 py-1.5 text-xs font-bold inline-flex items-center gap-1 ${
            running
              ? 'bg-rose-600 text-white hover:bg-rose-700'
              : 'bg-[#1d85e1] text-white hover:bg-[#1772c4]'
          }`}
        >
          {running ? <Square className="h-3 w-3 fill-current" /> : <Play className="h-3 w-3 fill-current" />}
          {running ? 'Parar' : 'Medir'}
        </button>
        <button
          type="button"
          onClick={() => {
            setRunning(false);
            setSeconds(0);
          }}
          aria-label="Reiniciar cronómetro"
          className="rounded-lg border border-slate-300 bg-white p-1.5 text-slate-600 hover:bg-slate-50"
        >
          <RotateCcw className="h-3.5 w-3.5" />
        </button>
        {seconds > 0 && !running && (
          <button
            type="button"
            onClick={() => onApplySeconds(seconds)}
            className="rounded-lg bg-emerald-600 text-white px-2.5 py-1.5 text-xs font-bold hover:bg-emerald-700"
          >
            Usar {seconds}s
          </button>
        )}
      </div>
    </div>
  );
}

export function LevelAssessmentModal({
  open,
  user,
  isFirstRunPrompt = false,
  initialStep = 0,
  onSaveCalibrated,
  onSkipForNow,
  onClose,
}: Props) {
  const [step, setStep] = useState(initialStep);

  // Estado editable del formulario de calibración
  const [bodyWeightKg, setBodyWeightKg] = useState(user.bodyWeightKg);
  const [ageYears, setAgeYears] = useState<number>(user.assessment?.ageYears ?? 28);
  const [yearsClimbing, setYearsClimbing] = useState<number>(user.assessment?.yearsClimbing ?? 3);
  const [routeGrade, setRouteGrade] = useState(user.currentRouteGrade);
  const [boulderGrade, setBoulderGrade] = useState(user.currentBoulderGrade);

  // Paso 2: Dedos
  const [fingerMethod, setFingerMethod] = useState<
    NonNullable<UserAssessmentProfile['fingerTestMethod']>
  >(user.assessment?.fingerTestMethod ?? 'max_hang_20mm_7s');
  const [hangAddedKg, setHangAddedKg] = useState<number>(
    Math.round((user.bodyWeightKg * (user.maxHang20mmPctBw / 100) - user.bodyWeightKg) * 10) / 10
  );
  const [hang20mmSec, setHang20mmSec] = useState<number>(
    user.assessment?.maxHang20mmContinuousSec ?? 45
  );
  const [hang14mmSec, setHang14mmSec] = useState<number>(
    user.assessment?.maxHang14mmContinuousSec ?? 35
  );

  // Paso 3: Tracción
  const [pullMethod, setPullMethod] = useState<
    NonNullable<UserAssessmentProfile['pullTestMethod']>
  >(user.assessment?.pullTestMethod ?? 'brzycki_reps');
  const [pull1RmAddedKg, setPull1RmAddedKg] = useState<number>(
    Math.round((user.bodyWeightKg * (user.weightedPullupPctBw / 100) - user.bodyWeightKg) * 10) / 10
  );
  const [brzyckiAddedKg, setBrzyckiAddedKg] = useState<number>(12);
  const [brzyckiReps, setBrzyckiReps] = useState<number>(6);
  const [maxBwPullups, setMaxBwPullups] = useState<number>(user.assessment?.maxBwPullups ?? 12);
  const [lockoffSec, setLockoffSec] = useState<number | ''>(
    user.assessment?.twoHandLockoffSec ?? ''
  );

  // Paso 4: Resistencia
  const [cont20MinGrade, setCont20MinGrade] = useState<string>(
    user.assessment?.continuous20MinRouteGrade ?? ''
  );
  const [fourByFourGrade, setFourByFourGrade] = useState<string>(
    user.assessment?.fourByFourBoulderGrade ?? ''
  );
  const [peReps60, setPeReps60] = useState<number | ''>(user.assessment?.peTestReps60Pct ?? '');

  // Paso 5: Core y Movilidad
  const [hollowBodySec, setHollowBodySec] = useState<number>(
    user.assessment?.hollowBodySec ?? 75
  );
  const [frontLeverStage, setFrontLeverStage] = useState<
    NonNullable<UserAssessmentProfile['frontLeverStage']>
  >(user.assessment?.frontLeverStage ?? 'tuck');
  const [shoulderPass, setShoulderPass] = useState<boolean>(
    user.assessment?.shoulderOverheadPass ?? true
  );
  const [squatPass, setSquatPass] = useState<boolean>(user.assessment?.deepSquatPass ?? true);
  const [hipLevel, setHipLevel] = useState<ProgressionLevelCode>(
    user.assessment?.hipMobilityLevel ?? 'B'
  );

  useEffect(() => {
    if (!open) return;
    setStep(initialStep);
    setBodyWeightKg(user.bodyWeightKg);
    setAgeYears(user.assessment?.ageYears ?? 28);
    setYearsClimbing(user.assessment?.yearsClimbing ?? 3);
    setRouteGrade(user.currentRouteGrade);
    setBoulderGrade(user.currentBoulderGrade);
    setFingerMethod(user.assessment?.fingerTestMethod ?? 'max_hang_20mm_7s');
    setHangAddedKg(
      Math.round((user.bodyWeightKg * (user.maxHang20mmPctBw / 100) - user.bodyWeightKg) * 10) / 10
    );
    setHang20mmSec(user.assessment?.maxHang20mmContinuousSec ?? 45);
    setHang14mmSec(user.assessment?.maxHang14mmContinuousSec ?? 35);
    setPullMethod(user.assessment?.pullTestMethod ?? 'brzycki_reps');
    setPull1RmAddedKg(
      Math.round((user.bodyWeightKg * (user.weightedPullupPctBw / 100) - user.bodyWeightKg) * 10) / 10
    );
    setMaxBwPullups(user.assessment?.maxBwPullups ?? 12);
    setLockoffSec(user.assessment?.twoHandLockoffSec ?? '');
    setCont20MinGrade(user.assessment?.continuous20MinRouteGrade ?? '');
    setFourByFourGrade(user.assessment?.fourByFourBoulderGrade ?? '');
    setPeReps60(user.assessment?.peTestReps60Pct ?? '');
    setHollowBodySec(user.assessment?.hollowBodySec ?? 75);
    setFrontLeverStage(user.assessment?.frontLeverStage ?? 'tuck');
    setShoulderPass(user.assessment?.shoulderOverheadPass ?? true);
    setSquatPass(user.assessment?.deepSquatPass ?? true);
    setHipLevel(user.assessment?.hipMobilityLevel ?? 'B');
  }, [open, initialStep, user]);

  // Calcular objeto candidato en vivo para previsualización exacta de niveles
  const previewUser: UserBenchmarksState = useMemo(() => {
    const safeBw = Math.max(35, Math.min(140, bodyWeightKg || 68));

    let nextFingerPct = user.maxHang20mmPctBw;
    if (fingerMethod === 'max_hang_20mm_7s') {
      nextFingerPct = Math.max(
        70,
        Math.min(220, Math.round(((safeBw + hangAddedKg) / safeBw) * 100))
      );
    } else if (fingerMethod === 'continuous_20mm') {
      nextFingerPct = estimateFingerPctFromContinuous('continuous_20mm', hang20mmSec);
    } else {
      nextFingerPct = estimateFingerPctFromContinuous('continuous_14mm', hang14mmSec);
    }

    let nextPullPct = user.weightedPullupPctBw;
    if (pullMethod === 'weighted_1rm') {
      nextPullPct = Math.max(
        80,
        Math.min(220, Math.round(((safeBw + pull1RmAddedKg) / safeBw) * 100))
      );
    } else if (pullMethod === 'brzycki_reps') {
      const est1Rm = estimateBrzycki1RM(safeBw + brzyckiAddedKg, brzyckiReps);
      nextPullPct = Math.max(80, Math.min(220, Math.round((est1Rm / safeBw) * 100)));
    } else {
      nextPullPct = estimatePullPctFromBwPullups(maxBwPullups);
    }

    const assessment: UserAssessmentProfile = {
      completedAt: new Date().toISOString(),
      ageYears,
      yearsClimbing,
      fingerTestMethod: fingerMethod,
      maxHang20mmContinuousSec: fingerMethod === 'continuous_20mm' ? hang20mmSec : user.assessment?.maxHang20mmContinuousSec,
      maxHang14mmContinuousSec: fingerMethod === 'continuous_14mm' ? hang14mmSec : user.assessment?.maxHang14mmContinuousSec,
      pullTestMethod: pullMethod,
      maxBwPullups,
      twoHandLockoffSec: typeof lockoffSec === 'number' ? lockoffSec : undefined,
      continuous20MinRouteGrade: cont20MinGrade || undefined,
      fourByFourBoulderGrade: fourByFourGrade || undefined,
      peTestReps60Pct: typeof peReps60 === 'number' ? peReps60 : undefined,
      hollowBodySec,
      frontLeverStage,
      shoulderOverheadPass: shoulderPass,
      deepSquatPass: squatPass,
      hipMobilityLevel: hipLevel,
    };

    return {
      ...user,
      bodyWeightKg: safeBw,
      currentRouteGrade: routeGrade,
      currentBoulderGrade: boulderGrade,
      maxHang20mmPctBw: nextFingerPct,
      weightedPullupPctBw: nextPullPct,
      assessment,
    };
  }, [
    user,
    bodyWeightKg,
    ageYears,
    yearsClimbing,
    routeGrade,
    boulderGrade,
    fingerMethod,
    hangAddedKg,
    hang20mmSec,
    hang14mmSec,
    pullMethod,
    pull1RmAddedKg,
    brzyckiAddedKg,
    brzyckiReps,
    maxBwPullups,
    lockoffSec,
    cont20MinGrade,
    fourByFourGrade,
    peReps60,
    hollowBodySec,
    frontLeverStage,
    shoulderPass,
    squatPass,
    hipLevel,
  ]);

  const previewReport = useMemo(() => evaluateUserAssessment(previewUser), [previewUser]);

  if (!open) return null;

  const areaKeys: AssessmentAreaId[] = ['fingers', 'pull', 'endurance', 'core', 'mobility'];

  const handleSave = () => {
    onSaveCalibrated(previewUser);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/65 flex items-end sm:items-center justify-center">
      <div className="bg-white w-full max-w-lg rounded-t-2xl sm:rounded-2xl max-h-[93vh] flex flex-col overflow-hidden shadow-2xl">
        {/* Cabecera */}
        <div className="px-4 py-3.5 border-b border-slate-200 bg-slate-900 text-white shrink-0">
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="text-[10px] font-mono uppercase tracking-wider text-sky-300 font-bold">
                Calibración Científica · 8 Libros + Crimpd
              </div>
              <h2 className="text-base font-bold mt-0.5">Tests de Nivelación (A / B / C)</h2>
              <p className="text-[11px] text-slate-300 mt-0.5">
                Ajusta automáticamente tu nivel predeterminado y los kilos exactos en las 92 rutinas.
              </p>
            </div>
            <button
              type="button"
              onClick={isFirstRunPrompt && onSkipForNow ? onSkipForNow : onClose}
              aria-label="Cerrar asistente de tests"
              className="rounded-lg p-1.5 text-slate-300 hover:bg-white/10"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          {/* Barra de pasos */}
          <div className="grid grid-cols-5 gap-1 mt-3">
            {STEP_LABELS.map((lbl, idx) => (
              <button
                key={lbl}
                type="button"
                onClick={() => setStep(idx)}
                className={`rounded-lg py-1.5 px-1 text-[10px] font-bold transition truncate ${
                  step === idx
                    ? 'bg-[#1d85e1] text-white'
                    : idx < step
                      ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/40'
                      : 'bg-white/10 text-slate-300 hover:bg-white/15'
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>
        </div>

        {/* Contenido scrollable */}
        <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
          {step === 0 && (
            <div className="space-y-3.5">
              <div>
                <h3 className="text-sm font-bold text-slate-900">1. Perfil Base y Puerta de Seguridad</h3>
                <p className="text-xs text-slate-600 mt-0.5">
                  Edad y años entrenando activan las protecciones tendinosas y epifisarias (López-Rivera / Consuegra p. 126 · CB3 p. 241 · Hörst p. 480).
                </p>
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                <label className="block space-y-1">
                  <span className="text-[11px] font-semibold text-slate-700">Peso (kg)</span>
                  <input
                    type="number"
                    min={35}
                    max={140}
                    step={0.5}
                    value={bodyWeightKg}
                    onChange={(e) => setBodyWeightKg(Number(e.target.value) || 68)}
                    className="w-full rounded-xl border border-slate-300 px-2.5 py-2 text-sm font-mono"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-[11px] font-semibold text-slate-700">Edad</span>
                  <input
                    type="number"
                    min={10}
                    max={85}
                    value={ageYears}
                    onChange={(e) => setAgeYears(Number(e.target.value) || 25)}
                    className="w-full rounded-xl border border-slate-300 px-2.5 py-2 text-sm font-mono"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-[11px] font-semibold text-slate-700">Años escalando</span>
                  <input
                    type="number"
                    min={0}
                    max={40}
                    step={0.5}
                    value={yearsClimbing}
                    onChange={(e) => setYearsClimbing(Math.max(0, Number(e.target.value) || 0))}
                    className="w-full rounded-xl border border-slate-300 px-2.5 py-2 text-sm font-mono"
                  />
                </label>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <label className="block space-y-1">
                  <span className="text-[11px] font-semibold text-slate-700">Grado actual Vía (RP)</span>
                  <select
                    value={routeGrade}
                    onChange={(e) => setRouteGrade(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-2.5 py-2 text-sm font-mono bg-white"
                  >
                    {FRENCH_GRADES.map((g) => (
                      <option key={g} value={g}>{g}</option>
                    ))}
                  </select>
                </label>
                <label className="block space-y-1">
                  <span className="text-[11px] font-semibold text-slate-700">Grado actual Bloque (Font)</span>
                  <select
                    value={boulderGrade}
                    onChange={(e) => setBoulderGrade(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-2.5 py-2 text-sm font-mono bg-white"
                  >
                    {FONT_GRADES.map((g) => (
                      <option key={g} value={g}>{g}</option>
                    ))}
                  </select>
                </label>
              </div>

              {previewReport.prerequisites.warnings.length > 0 && (
                <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 space-y-1.5">
                  <div className="text-xs font-bold text-amber-950 inline-flex items-center gap-1.5">
                    <ShieldAlert className="h-4 w-4 text-amber-700 shrink-0" />
                    Guardas fisiológicas activas con tu perfil
                  </div>
                  {previewReport.prerequisites.warnings.map((w) => (
                    <p key={w.id} className="text-[11px] text-amber-900 leading-relaxed">
                      <strong>{w.title}:</strong> {w.detail}
                    </p>
                  ))}
                </div>
              )}
            </div>
          )}

          {step === 1 && (
            <div className="space-y-3.5">
              <div>
                <h3 className="text-sm font-bold text-slate-900">2. Test de Fuerza de Dedos</h3>
                <p className="text-xs text-slate-600 mt-0.5">
                  Elige el test que puedas hacer con tu material. Si no tienes lastre, la app estima tu <code>% PC</code> desde el tiempo en 20 mm o 14 mm.
                </p>
              </div>

              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    { id: 'max_hang_20mm_7s', title: '20 mm · 7 s', sub: 'Con lastre (Crimpd)' },
                    { id: 'continuous_20mm', title: '20 mm PC', sub: 'Continuo (Hörst)' },
                    { id: 'continuous_14mm', title: '14 mm PC', sub: 'Continuo (López)' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setFingerMethod(opt.id)}
                    className={`rounded-xl border p-2 text-left transition ${
                      fingerMethod === opt.id
                        ? 'border-[#1d85e1] bg-[#f0f7ff] text-[#0e4a80]'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <div className="text-xs font-bold">{opt.title}</div>
                    <div className="text-[10px] text-slate-500 mt-0.5">{opt.sub}</div>
                  </button>
                ))}
              </div>

              {fingerMethod === 'max_hang_20mm_7s' && (
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-800">Máximo lastre (o descarga) en 20 mm × 7 s</span>
                    <span className="font-mono font-bold text-[#0e4a80]">
                      {previewUser.maxHang20mmPctBw}% PC
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setHangAddedKg((v) => Math.round((v - 2) * 10) / 10)}
                      className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-mono font-bold"
                    >
                      −2 kg
                    </button>
                    <input
                      type="number"
                      step={0.5}
                      value={hangAddedKg}
                      onChange={(e) => setHangAddedKg(Number(e.target.value) || 0)}
                      className="flex-1 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-mono text-center font-bold"
                    />
                    <button
                      type="button"
                      onClick={() => setHangAddedKg((v) => Math.round((v + 2) * 10) / 10)}
                      className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-mono font-bold"
                    >
                      +2 kg
                    </button>
                  </div>
                  <p className="text-[11px] text-slate-600">
                    Carga total: <strong>{(previewUser.bodyWeightKg + hangAddedKg).toFixed(1)} kg</strong> en semiarqueo (sin pulgar). Usa negativo si necesitas polea.
                  </p>
                  <InlineTestStopwatch
                    label="Cronómetro 7 s (half crimp)"
                    onApplySeconds={() => {}}
                  />
                </div>
              )}

              {fingerMethod === 'continuous_20mm' && (
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-800">Tiempo máximo continuo en 20 mm (PC)</span>
                    <span className="font-mono font-bold text-[#0e4a80]">
                      {hang20mmSec} s → est. {previewUser.maxHang20mmPctBw}% PC
                    </span>
                  </div>
                  <input
                    type="number"
                    min={5}
                    max={180}
                    value={hang20mmSec}
                    onChange={(e) => setHang20mmSec(Math.max(5, Number(e.target.value) || 5))}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-mono font-bold"
                  />
                  <p className="text-[11px] text-slate-600">
                    Baremo Hörst (p. 352) y López-Rivera (p. 126): <strong>&lt;35 s</strong> Nivel A (puerta seguridad) · <strong>45–60 s</strong> Nivel B · <strong>60–90+ s</strong> Nivel C.
                  </p>
                  <InlineTestStopwatch
                    label="Cronómetro continuo 20 mm"
                    onApplySeconds={(s) => setHang20mmSec(s)}
                  />
                </div>
              )}

              {fingerMethod === 'continuous_14mm' && (
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-800">Tiempo máximo continuo en 14 mm (PC)</span>
                    <span className="font-mono font-bold text-[#0e4a80]">
                      {hang14mmSec} s → est. {previewUser.maxHang20mmPctBw}% PC
                    </span>
                  </div>
                  <input
                    type="number"
                    min={5}
                    max={150}
                    value={hang14mmSec}
                    onChange={(e) => setHang14mmSec(Math.max(5, Number(e.target.value) || 5))}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-mono font-bold"
                  />
                  <p className="text-[11px] text-slate-600">
                    Baremo López-Rivera 2014d (Consuegra p. 123): <strong>0–30 s</strong> Bajo (A) · <strong>30–50 s</strong> Medio (B) · <strong>50+ s</strong> Alto (C).
                  </p>
                  <InlineTestStopwatch
                    label="Cronómetro continuo 14 mm"
                    onApplySeconds={(s) => setHang14mmSec(s)}
                  />
                </div>
              )}

              <div className={`rounded-xl border p-3 text-xs ${LEVEL_BADGE_CLASS[previewReport.areas.fingers.level]}`}>
                <div className="font-bold">
                  Resultado Dedos: {levelToLabel(previewReport.areas.fingers.level)}
                </div>
                <p className="mt-0.5 leading-relaxed">{previewReport.areas.fingers.rationale}</p>
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-3.5">
              <div>
                <h3 className="text-sm font-bold text-slate-900">3. Test de Tracción (Dominadas y Bloqueo)</h3>
                <p className="text-xs text-slate-600 mt-0.5">
                  Calibra tu 1RM en dominada lastrada y valida los prerrequisitos de Campus Board (≥10 dominadas, Feehally p. 242) y 1 brazo (Consuegra p. 134).
                </p>
              </div>

              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    { id: 'brzycki_reps', title: 'Serie 2–10 reps', sub: 'Brzycki (99% prec.)' },
                    { id: 'weighted_1rm', title: '1RM Directo', sub: 'Lastre máx. 1 rep' },
                    { id: 'max_bw_pullups', title: 'Máx. Reps PC', sub: 'Sin lastre (Hörst)' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setPullMethod(opt.id)}
                    className={`rounded-xl border p-2 text-left transition ${
                      pullMethod === opt.id
                        ? 'border-[#1d85e1] bg-[#f0f7ff] text-[#0e4a80]'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <div className="text-xs font-bold">{opt.title}</div>
                    <div className="text-[10px] text-slate-500 mt-0.5">{opt.sub}</div>
                  </button>
                ))}
              </div>

              {pullMethod === 'brzycki_reps' && (
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-800">Fórmula Brzycki (Consuegra p. 133)</span>
                    <span className="font-mono font-bold text-[#0e4a80]">
                      1RM est. {previewUser.weightedPullupPctBw}% PC
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2.5">
                    <label className="block space-y-1">
                      <span className="text-[11px] font-medium text-slate-600">Lastre añadido (kg)</span>
                      <input
                        type="number"
                        step={1}
                        value={brzyckiAddedKg}
                        onChange={(e) => setBrzyckiAddedKg(Number(e.target.value) || 0)}
                        className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-sm font-mono font-bold"
                      />
                    </label>
                    <label className="block space-y-1">
                      <span className="text-[11px] font-medium text-slate-600">Reps limpias (2–10)</span>
                      <input
                        type="number"
                        min={1}
                        max={12}
                        value={brzyckiReps}
                        onChange={(e) => setBrzyckiReps(Math.max(1, Math.min(12, Number(e.target.value) || 1)))}
                        className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-sm font-mono font-bold"
                      />
                    </label>
                  </div>
                </div>
              )}

              {pullMethod === 'weighted_1rm' && (
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-800">Máximo lastre para 1 dominada estricta</span>
                    <span className="font-mono font-bold text-[#0e4a80]">
                      {previewUser.weightedPullupPctBw}% PC
                    </span>
                  </div>
                  <input
                    type="number"
                    step={1}
                    value={pull1RmAddedKg}
                    onChange={(e) => setPull1RmAddedKg(Number(e.target.value) || 0)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-mono font-bold"
                  />
                </div>
              )}

              <div className="grid grid-cols-2 gap-2.5">
                <label className="block space-y-1">
                  <span className="text-[11px] font-semibold text-slate-700">Máx. dominadas PC</span>
                  <input
                    type="number"
                    min={0}
                    max={45}
                    value={maxBwPullups}
                    onChange={(e) => setMaxBwPullups(Math.max(0, Number(e.target.value) || 0))}
                    className="w-full rounded-xl border border-slate-300 px-2.5 py-2 text-sm font-mono font-bold"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-[11px] font-semibold text-slate-700">Lock-off 2 manos (s, opc.)</span>
                  <input
                    type="number"
                    min={0}
                    max={120}
                    placeholder="Ej. 25"
                    value={lockoffSec}
                    onChange={(e) =>
                      setLockoffSec(e.target.value === '' ? '' : Math.max(0, Number(e.target.value) || 0))
                    }
                    className="w-full rounded-xl border border-slate-300 px-2.5 py-2 text-sm font-mono"
                  />
                </label>
              </div>

              <div className={`rounded-xl border p-3 text-xs ${LEVEL_BADGE_CLASS[previewReport.areas.pull.level]}`}>
                <div className="font-bold">
                  Resultado Tracción: {levelToLabel(previewReport.areas.pull.level)}
                </div>
                <p className="mt-0.5 leading-relaxed">{previewReport.areas.pull.rationale}</p>
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-3.5">
              <div>
                <h3 className="text-sm font-bold text-slate-900">4. Tests de Resistencia (Aeróbica y Anaeróbica)</h3>
                <p className="text-xs text-slate-600 mt-0.5">
                  Rellena al menos uno (Hague &amp; Hunter pp. 297–298 / Crimpd PE 60%) para detectar si tu cuello de botella es la resistencia frente a tu fuerza.
                </p>
              </div>

              <div className="space-y-3">
                <label className="block rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-1.5">
                  <span className="text-xs font-semibold text-slate-800">
                    Test Continuo 20 min en pared (sin congestión · Hague p. 297)
                  </span>
                  <select
                    value={cont20MinGrade}
                    onChange={(e) => setCont20MinGrade(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-sm font-mono"
                  >
                    <option value="">No testado aún</option>
                    {FRENCH_GRADES.map((g) => (
                      <option key={g} value={g}>{g}</option>
                    ))}
                  </select>
                  <span className="text-[11px] text-slate-500 block">
                    Referencia normativa: ~2,5 grados por debajo de tu techo en vía ({routeGrade}).
                  </span>
                </label>

                <label className="block rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-1.5">
                  <span className="text-xs font-semibold text-slate-800">
                    Test 4×4 homogéneo en bloque (Hague p. 298)
                  </span>
                  <select
                    value={fourByFourGrade}
                    onChange={(e) => setFourByFourGrade(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-sm font-mono"
                  >
                    <option value="">No testado aún</option>
                    {FONT_GRADES.map((g) => (
                      <option key={g} value={g}>{g}</option>
                    ))}
                  </select>
                  <span className="text-[11px] text-slate-500 block">
                    Grado máximo donde completas 16 bloques (4×4, 3 min pausa) «por los pelos».
                  </span>
                </label>

                <label className="block rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-1.5">
                  <span className="text-xs font-semibold text-slate-800">
                    Crimpd PE Test 60% en 20 mm (reps 7 s : 3 s al fallo)
                  </span>
                  <input
                    type="number"
                    min={1}
                    max={60}
                    placeholder="Opcional (ej. 16 reps)"
                    value={peReps60}
                    onChange={(e) =>
                      setPeReps60(e.target.value === '' ? '' : Math.max(1, Number(e.target.value) || 1))
                    }
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-mono"
                  />
                </label>
              </div>

              <div className={`rounded-xl border p-3 text-xs ${LEVEL_BADGE_CLASS[previewReport.areas.endurance.level]}`}>
                <div className="font-bold">
                  Resultado Resistencia: {levelToLabel(previewReport.areas.endurance.level)}
                </div>
                <p className="mt-0.5 leading-relaxed">{previewReport.areas.endurance.rationale}</p>
              </div>
            </div>
          )}

          {step === 4 && (
            <div className="space-y-3.5">
              <div>
                <h3 className="text-sm font-bold text-slate-900">5. Core, Movilidad y Perfil Calibrado</h3>
                <p className="text-xs text-slate-600 mt-0.5">
                  Últimos 2 chequeos rápidos para calibrar tus rutinas de Core y Movilidad (`CB1` p. 334 · `CB3` p. 184 · `BM` p. 292).
                </p>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2.5">
                <div className="grid grid-cols-2 gap-2.5">
                  <label className="block space-y-1">
                    <span className="text-[11px] font-semibold text-slate-700">Hollow Body (segundos)</span>
                    <input
                      type="number"
                      min={5}
                      max={240}
                      value={hollowBodySec}
                      onChange={(e) => setHollowBodySec(Math.max(5, Number(e.target.value) || 5))}
                      className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-sm font-mono font-bold"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-[11px] font-semibold text-slate-700">Etapa Front Lever (15 s)</span>
                    <select
                      value={frontLeverStage}
                      onChange={(e) =>
                        setFrontLeverStage(e.target.value as NonNullable<UserAssessmentProfile['frontLeverStage']>)
                      }
                      className="w-full rounded-xl border border-slate-300 bg-white px-2 py-2 text-xs font-semibold"
                    >
                      <option value="none">Ninguna aún</option>
                      <option value="quarter">Quarter / Asistido</option>
                      <option value="tuck">Tuck / Half</option>
                      <option value="one_leg">1 Pierna</option>
                      <option value="full">Full Front Lever</option>
                    </select>
                  </label>
                </div>
                <InlineTestStopwatch
                  label="Cronómetro Hollow Body (estándar 120 s)"
                  onApplySeconds={(s) => setHollowBodySec(s)}
                />
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2.5">
                <div className="text-xs font-bold text-slate-800">Chequeo Rápido de Movilidad</div>
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="text-slate-700">
                    Supino: ¿brazos al suelo sobre la cabeza sin arquear lumbar? (CB1 p. 334)
                  </span>
                  <div className="flex gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => setShoulderPass(true)}
                      className={`rounded-lg px-2.5 py-1 text-[11px] font-bold border ${
                        shoulderPass
                          ? 'bg-emerald-600 text-white border-emerald-600'
                          : 'bg-white text-slate-600 border-slate-300'
                      }`}
                    >
                      Sí
                    </button>
                    <button
                      type="button"
                      onClick={() => setShoulderPass(false)}
                      className={`rounded-lg px-2.5 py-1 text-[11px] font-bold border ${
                        !shoulderPass
                          ? 'bg-amber-600 text-white border-amber-600'
                          : 'bg-white text-slate-600 border-slate-300'
                      }`}
                    >
                      No
                    </button>
                  </div>
                </div>
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="text-slate-700">
                    Sentadilla profunda con talones apoyados y espalda neutra (BM p. 292)
                  </span>
                  <div className="flex gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => setSquatPass(true)}
                      className={`rounded-lg px-2.5 py-1 text-[11px] font-bold border ${
                        squatPass
                          ? 'bg-emerald-600 text-white border-emerald-600'
                          : 'bg-white text-slate-600 border-slate-300'
                      }`}
                    >
                      Sí
                    </button>
                    <button
                      type="button"
                      onClick={() => setSquatPass(false)}
                      className={`rounded-lg px-2.5 py-1 text-[11px] font-bold border ${
                        !squatPass
                          ? 'bg-amber-600 text-white border-amber-600'
                          : 'bg-white text-slate-600 border-slate-300'
                      }`}
                    >
                      No
                    </button>
                  </div>
                </div>
                <div className="space-y-1">
                  <span className="text-[11px] font-medium text-slate-700">
                    Apertura de cadera / pasos altos (Crimpd / BM p. 281)
                  </span>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(
                      [
                        { code: 'A', label: 'Limitada (A)' },
                        { code: 'B', label: 'Media (B)' },
                        { code: 'C', label: 'Amplia (C)' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.code}
                        type="button"
                        onClick={() => setHipLevel(opt.code)}
                        className={`rounded-lg py-1.5 text-[11px] font-bold border ${
                          hipLevel === opt.code
                            ? 'border-[#1d85e1] bg-[#1d85e1] text-white'
                            : 'border-slate-300 bg-white text-slate-700'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Resumen Final Calibrado */}
              <div className="rounded-2xl border border-slate-900 bg-slate-900 text-white p-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold inline-flex items-center gap-1.5 text-emerald-400">
                    <Award className="h-4 w-4" />
                    Tu Nivel Predeterminado por Área
                  </span>
                  <span className="rounded-full bg-white/15 px-2.5 py-0.5 text-[11px] font-mono font-bold">
                    Global: {previewReport.overallLevel}
                  </span>
                </div>
                <div className="grid grid-cols-5 gap-1.5 text-center">
                  {areaKeys.map((k) => {
                    const info = previewReport.areas[k];
                    const isWeak = previewReport.weakestArea === k;
                    return (
                      <div
                        key={k}
                        className={`rounded-xl p-2 border ${
                          isWeak
                            ? 'bg-amber-500/20 border-amber-400/60'
                            : 'bg-white/10 border-white/10'
                        }`}
                      >
                        <div className="text-[10px] text-slate-300 truncate">{info.label}</div>
                        <div className="text-base font-mono font-extrabold text-white mt-0.5">
                          {info.level}
                        </div>
                      </div>
                    );
                  })}
                </div>
                <p className="text-[11px] text-slate-200 leading-relaxed">
                  {previewReport.diagnosticNote}
                </p>
                {previewReport.prerequisites.warnings.length > 0 && (
                  <div className="rounded-lg bg-amber-500/20 border border-amber-400/40 px-2.5 py-1.5 text-[11px] text-amber-200 flex items-start gap-1.5">
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                    <span>{previewReport.prerequisites.warnings[0].title}</span>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Pie fijo con navegación */}
        <div className="px-4 py-3 border-t border-slate-200 bg-white flex items-center justify-between gap-2 safe-bottom shrink-0">
          {step === 0 ? (
            isFirstRunPrompt && onSkipForNow ? (
              <button
                type="button"
                onClick={onSkipForNow}
                className="text-xs font-semibold text-slate-500 hover:text-slate-800 underline"
              >
                Omitir por ahora
              </button>
            ) : (
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700"
              >
                Cancelar
              </button>
            )
          ) : (
            <button
              type="button"
              onClick={() => setStep((s) => Math.max(0, s - 1))}
              className="rounded-xl border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 inline-flex items-center gap-1"
            >
              <ChevronLeft className="h-4 w-4" />
              Anterior
            </button>
          )}

          {step < 4 ? (
            <button
              type="button"
              onClick={() => setStep((s) => Math.min(4, s + 1))}
              className="rounded-xl bg-[#1d85e1] text-white px-4 py-2.5 text-xs font-bold inline-flex items-center gap-1 hover:bg-[#1772c4]"
            >
              Siguiente ({step + 2}/5)
              <ChevronRight className="h-4 w-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={handleSave}
              className="rounded-xl bg-emerald-600 text-white px-4 py-2.5 text-xs font-bold inline-flex items-center gap-1.5 hover:bg-emerald-700"
            >
              <CheckCircle2 className="h-4 w-4" />
              Guardar y Calibrar Rutinas
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
