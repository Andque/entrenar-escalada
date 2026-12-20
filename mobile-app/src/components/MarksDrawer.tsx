import { useState } from 'react';
import { X, Calculator } from 'lucide-react';
import type { EquipmentId, InjuryId, InjuryRule, UserBenchmarksState } from '../types.ts';
import { EQUIPMENT_LABELS } from '../lib/displayHelpers.ts';
import {
  FRENCH_GRADES,
  FONT_GRADES,
  estimateBrzycki1RM,
  getDefaultBenchmarks,
} from '../lib/loadCalculator.ts';

interface Props {
  open: boolean;
  user: UserBenchmarksState;
  injuryRules: Partial<Record<InjuryId, InjuryRule>> & Record<string, InjuryRule | undefined>;
  onChange: (next: UserBenchmarksState) => void;
  onOpenAssessment?: () => void;
  onClose: () => void;
}

export function MarksDrawer({ open, user, injuryRules, onChange, onOpenAssessment, onClose }: Props) {
  const [brzyckiAddedKg, setBrzyckiAddedKg] = useState(15);
  const [brzyckiReps, setBrzyckiReps] = useState(4);

  if (!open) return null;

  const hangTotalKg = Math.round(user.bodyWeightKg * (user.maxHang20mmPctBw / 100) * 10) / 10;
  const hangAddedKg = Math.round((hangTotalKg - user.bodyWeightKg) * 10) / 10;
  const pullTotalKg = Math.round(user.bodyWeightKg * (user.weightedPullupPctBw / 100) * 10) / 10;
  const pullAddedKg = Math.round((pullTotalKg - user.bodyWeightKg) * 10) / 10;

  const toggleInjury = (id: InjuryId) => {
    const exists = user.activeInjuries.includes(id);
    onChange({
      ...user,
      activeInjuries: exists
        ? user.activeInjuries.filter((x) => x !== id)
        : [...user.activeInjuries, id],
    });
  };

  const toggleEquipment = (id: EquipmentId) => {
    const exists = user.equipment.includes(id);
    onChange({
      ...user,
      equipment: exists
        ? user.equipment.filter((x) => x !== id)
        : [...user.equipment, id],
    });
  };

  const applyBrzycki = () => {
    const total = user.bodyWeightKg + brzyckiAddedKg;
    const est1RM = estimateBrzycki1RM(total, brzyckiReps);
    const pct = Math.round((est1RM / user.bodyWeightKg) * 100);
    onChange({ ...user, weightedPullupPctBw: pct });
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/50 flex items-end sm:items-center justify-center">
      <div className="bg-white w-full max-w-lg rounded-t-2xl sm:rounded-2xl max-h-[90vh] overflow-y-auto p-5 space-y-5 safe-bottom">
        <div className="flex items-center justify-between border-b border-slate-200 pb-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Tus Marcas y Lesiones</h2>
            <p className="text-xs text-slate-500">
              Recalcula automáticamente los kilos y grados en los 299 ejercicios y 92 rutinas.
            </p>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
            aria-label="Cerrar"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {onOpenAssessment && (
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenAssessment();
            }}
            className="w-full rounded-xl bg-[#1d85e1] text-white px-3.5 py-2.5 text-xs font-bold flex items-center justify-between gap-2 hover:bg-[#1772c4] transition"
          >
            <span>
              {user.assessment?.completedAt
                ? 'Repetir Tests de Nivelación (A / B / C)'
                : 'Hacer Tests de Nivelación (A / B / C) guiados'}
            </span>
            <span className="font-mono text-sky-100">Abrir →</span>
          </button>
        )}

        <div className="grid grid-cols-2 gap-3">
          <label className="block space-y-1">
            <span className="text-xs font-medium text-slate-700">Peso Corporal (kg)</span>
            <input
              type="number"
              min={35}
              max={140}
              step={0.5}
              value={user.bodyWeightKg}
              onChange={(e) => onChange({ ...user, bodyWeightKg: Number(e.target.value) || 68 })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
            />
          </label>

          <div className="grid grid-cols-2 gap-2">
            <label className="block space-y-1">
              <span className="text-xs font-medium text-slate-700">Vía</span>
              <select
                value={user.currentRouteGrade}
                onChange={(e) => onChange({ ...user, currentRouteGrade: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-2 py-2 text-sm font-mono"
              >
                {FRENCH_GRADES.map((g) => (
                  <option key={g} value={g}>{g}</option>
                ))}
              </select>
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-medium text-slate-700">Bloque</span>
              <select
                value={user.currentBoulderGrade}
                onChange={(e) => onChange({ ...user, currentBoulderGrade: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-2 py-2 text-sm font-mono"
              >
                {FONT_GRADES.map((g) => (
                  <option key={g} value={g}>{g}</option>
                ))}
              </select>
            </label>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 p-3.5 space-y-3 bg-slate-50/70">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-900">Máx Dedos 20mm (7s)</span>
            <span className="text-xs font-mono text-slate-700">
              {hangTotalKg} kg total ({hangAddedKg >= 0 ? `+${hangAddedKg}` : hangAddedKg} kg)
            </span>
          </div>
          <input
            type="range"
            min={85}
            max={200}
            step={1}
            value={user.maxHang20mmPctBw}
            onChange={(e) => onChange({ ...user, maxHang20mmPctBw: Number(e.target.value) })}
            className="w-full accent-slate-900"
          />
          <div className="flex justify-between text-[11px] font-mono text-slate-500">
            <span>85% PC</span>
            <span className="font-semibold text-slate-900">{user.maxHang20mmPctBw}% PC</span>
            <span>200% PC</span>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 p-3.5 space-y-3 bg-slate-50/70">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-900">1RM Dominada Lastrada</span>
            <span className="text-xs font-mono text-slate-700">
              {pullTotalKg} kg total ({pullAddedKg >= 0 ? `+${pullAddedKg}` : pullAddedKg} kg)
            </span>
          </div>
          <input
            type="range"
            min={90}
            max={200}
            step={1}
            value={user.weightedPullupPctBw}
            onChange={(e) => onChange({ ...user, weightedPullupPctBw: Number(e.target.value) })}
            className="w-full accent-slate-900"
          />
          <div className="flex justify-between text-[11px] font-mono text-slate-500">
            <span>90% PC</span>
            <span className="font-semibold text-slate-900">{user.weightedPullupPctBw}% PC</span>
            <span>200% PC</span>
          </div>

          <div className="border-t border-slate-200 pt-2.5 space-y-2">
            <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-600">
              <Calculator className="h-3.5 w-3.5" />
              <span>Estimar 1RM con Brzycki (desde serie de 2–10 reps):</span>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="number"
                value={brzyckiAddedKg}
                onChange={(e) => setBrzyckiAddedKg(Number(e.target.value) || 0)}
                className="w-20 rounded border border-slate-300 px-2 py-1 text-xs font-mono bg-white"
                aria-label="Lastre en kg"
              />
              <span className="text-xs text-slate-500">kg ×</span>
              <input
                type="number"
                min={1}
                max={12}
                value={brzyckiReps}
                onChange={(e) => setBrzyckiReps(Number(e.target.value) || 1)}
                className="w-14 rounded border border-slate-300 px-2 py-1 text-xs font-mono bg-white"
                aria-label="Repeticiones"
              />
              <span className="text-xs text-slate-500">reps</span>
              <button
                type="button"
                onClick={applyBrzycki}
                className="ml-auto rounded-md bg-slate-900 text-white px-2.5 py-1 text-xs font-medium"
              >
                Aplicar
              </button>
            </div>
          </div>
        </div>

        <div className="space-y-2">
          <div className="text-xs font-semibold text-slate-900">
            Tu Equipo Disponible (para filtrar y sugerir alternativas)
          </div>
          <div className="flex flex-wrap gap-1.5">
            {(Object.keys(EQUIPMENT_LABELS) as EquipmentId[]).map((eqId) => {
              const active = user.equipment.includes(eqId);
              return (
                <button
                  key={eqId}
                  type="button"
                  onClick={() => toggleEquipment(eqId)}
                  className={`rounded-full px-3 py-1.5 text-xs font-medium border transition ${
                    active
                      ? 'border-slate-900 bg-slate-900 text-white'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {EQUIPMENT_LABELS[eqId]}
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-2">
          <div className="text-xs font-semibold text-slate-900">
            Molestias o Lesiones Activas (8 reglas clínicas v2)
          </div>
          <div className="flex flex-wrap gap-1.5">
            {Object.values(injuryRules)
              .filter((r): r is InjuryRule => Boolean(r))
              .map((rule) => {
                const active = user.activeInjuries.includes(rule.injuryType);
                return (
                  <button
                    key={rule.injuryType}
                    type="button"
                    onClick={() => toggleInjury(rule.injuryType)}
                    className={`rounded-full px-3 py-1 text-xs font-medium border transition ${
                      active
                        ? 'border-red-600 bg-red-50 text-red-800'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {rule.label}
                  </button>
                );
              })}
          </div>
          {user.activeInjuries.length > 0 && (
            <div className="space-y-1.5 pt-1">
              {user.activeInjuries.map((injId) => {
                const rule = injuryRules[injId];
                if (!rule) return null;
                return (
                  <div
                    key={injId}
                    className="rounded-xl border border-red-200 bg-red-50/70 p-2.5 space-y-1 text-[11px] text-red-950"
                  >
                    <div className="flex items-center justify-between gap-2 font-bold">
                      <span>{rule.label}</span>
                      {typeof rule.maxAcceptablePainScale0to10 === 'number' && (
                        <span className="rounded bg-red-100 px-1.5 py-0.5 font-mono text-[10px] text-red-900 shrink-0">
                          Dolor máx ≤{rule.maxAcceptablePainScale0to10}/10
                        </span>
                      )}
                    </div>
                    {rule.rule24hCheck && (
                      <p className="leading-snug opacity-90">
                        <strong>Regla 24 h:</strong> {rule.rule24hCheck}
                      </p>
                    )}
                    {rule.deloadTrigger && (
                      <p className="leading-snug opacity-85">
                        <strong>Stop / Descarga:</strong> {rule.deloadTrigger}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="flex items-center justify-between pt-2 border-t border-slate-200">
          <button
            type="button"
            onClick={() => onChange(getDefaultBenchmarks())}
            className="text-xs text-slate-500 hover:text-slate-900 underline"
          >
            Restaurar datos del perfil
          </button>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-slate-900 text-white px-4 py-2 text-xs font-semibold"
          >
            Listo
          </button>
        </div>
      </div>
    </div>
  );
}
