import { useState, type FormEvent } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { getGradeOptions } from '../../server/grades.js';
import type {
  AgeCategory,
  BiologicalSex,
  ClimberProfile,
  Discipline,
  Equipment,
  ExternalSportLoad,
  GoalType,
  GradeScale,
  InjuryRecord,
  InjuryStatus,
  InjuryType,
} from '../../server/types.js';
import { api } from '../api.js';

interface Props {
  profile: ClimberProfile;
  onUpdated: () => Promise<void>;
  onPlanGenerated: () => void;
}

const EQUIPMENT_LABELS: Array<{ id: Equipment; label: string }> = [
  { id: 'boulder_gym', label: 'Rocódromo Bloque' },
  { id: 'lead_wall', label: 'Vía / Cuerda' },
  { id: 'hangboard', label: 'Tabla Multipresa' },
  { id: 'campus_board', label: 'Campus Board' },
  { id: 'system_board', label: 'MoonBoard / Kilter / Plafón' },
  { id: 'spray_wall', label: 'Spray Wall' },
  { id: 'weights_rings', label: 'Pesas / Barra / Anillas' },
  { id: 'outdoor_rock', label: 'Roca Natural' },
];

const INJURY_LABELS: Array<{ id: InjuryType; label: string }> = [
  { id: 'pulley_a2_a4', label: 'Polea anular (A2 / A4)' },
  { id: 'elbow_tendinopathy', label: 'Codo (epitrocleítis / epicondilitis)' },
  { id: 'shoulder_impingement', label: 'Hombro / manguito / SLAP' },
  { id: 'finger_synovitis', label: 'Sinovitis / cápsula PIP' },
  { id: 'wrist_strain', label: 'Muñeca (TFCC / túnel carpiano)' },
  { id: 'skin_overuse', label: 'Piel / yemas (splits / thin skin)' },
  { id: 'youth_epiphysis_growth_plate', label: 'Placa epifisaria juvenil (<16–18 años)' },
  { id: 'lower_back_knee_overuse', label: 'Sobrecarga lumbar / rodilla (menisco / drop-knee)' },
];

const DAY_BUTTONS = [
  { id: 1, label: 'L' },
  { id: 2, label: 'M' },
  { id: 3, label: 'X' },
  { id: 4, label: 'J' },
  { id: 5, label: 'V' },
  { id: 6, label: 'S' },
  { id: 7, label: 'D' },
];

export function ProfileView({ profile, onUpdated, onPlanGenerated }: Props) {
  const [form, setForm] = useState<ClimberProfile>(profile);
  const [newSportName, setNewSportName] = useState('');
  const [newSportHours, setNewSportHours] = useState(2);
  const [newSportIntensity, setNewSportIntensity] = useState<'low' | 'moderate' | 'high'>('moderate');
  const [saving, setSaving] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [msg, setMsg] = useState('');

  const routeOptions = getGradeOptions(form.routeScale);
  const boulderOptions = getGradeOptions(form.boulderScale);

  const toggleEquipment = (eq: Equipment) => {
    setForm((prev) => {
      const exists = prev.equipment.includes(eq);
      const next = exists ? prev.equipment.filter((e) => e !== eq) : [...prev.equipment, eq];
      return { ...prev, equipment: next.length ? next : prev.equipment };
    });
  };

  const togglePreferredDay = (day: number) => {
    setForm((prev) => {
      const current = prev.preferredDaysOfWeek ?? [];
      const exists = current.includes(day);
      const next = exists
        ? current.filter((d) => d !== day)
        : [...current, day].sort((a, b) => a - b);
      return { ...prev, preferredDaysOfWeek: next };
    });
  };

  const setInjuryStatus = (type: InjuryType, status: InjuryStatus | 'none') => {
    setForm((prev) => {
      const rest = prev.injuries.filter((i) => i.type !== type);
      if (status === 'none') return { ...prev, injuries: rest };
      const next: InjuryRecord[] = [...rest, { type, status }];
      return { ...prev, injuries: next };
    });
  };

  const addOtherSport = () => {
    if (!newSportName.trim()) return;
    const sport: ExternalSportLoad = {
      name: newSportName.trim(),
      hoursPerWeek: Number(newSportHours) || 1,
      intensity: newSportIntensity,
    };
    setForm((prev) => ({
      ...prev,
      externalLoad: {
        ...prev.externalLoad,
        otherSports: [...prev.externalLoad.otherSports, sport],
      },
    }));
    setNewSportName('');
  };

  const removeOtherSport = (index: number) => {
    setForm((prev) => ({
      ...prev,
      externalLoad: {
        ...prev.externalLoad,
        otherSports: prev.externalLoad.otherSports.filter((_, i) => i !== index),
      },
    }));
  };

  const handleSaveOnly = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setMsg('');
    try {
      await api.saveProfile(form);
      await onUpdated();
      setMsg('Perfil v2 guardado en training/profile.json.');
    } finally {
      setSaving(false);
    }
  };

  const handleGenerate = async () => {
    setGenerating(true);
    setMsg('');
    try {
      await api.generatePlan(form);
      await onUpdated();
      onPlanGenerated();
    } finally {
      setGenerating(false);
    }
  };

  return (
    <form onSubmit={handleSaveOnly} className="max-w-4xl space-y-6 rounded-lg border border-slate-200 bg-white p-6">
      <div>
        <h1 className="text-lg font-semibold text-slate-900">Perfil Personal y Parámetros (Schema v2)</h1>
        <p className="text-xs text-slate-500">
          Se guarda directamente en <code>training/profile.json</code>. Incluye edad/categoría (guardrails epifisarios), disciplina, carga externa y perfil mental.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-4 gap-4 text-sm">
        <label className="block sm:col-span-2">
          <span className="text-xs font-medium text-slate-600">Nombre</span>
          <input
            type="text"
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            className="mt-1 w-full rounded border border-slate-300 px-3 py-2 text-sm"
          />
        </label>
        <label className="block">
          <span className="text-xs font-medium text-slate-600">Años escalando</span>
          <input
            type="number"
            step="0.5"
            min={0}
            max={50}
            value={form.yearsClimbing}
            onChange={(e) => setForm({ ...form, yearsClimbing: Number(e.target.value) })}
            className="mt-1 w-full rounded border border-slate-300 px-3 py-2 text-sm font-mono"
          />
        </label>
        <label className="block">
          <span className="text-xs font-medium text-slate-600">Peso corporal (kg)</span>
          <input
            type="number"
            min={30}
            max={150}
            value={form.bodyWeightKg ?? ''}
            onChange={(e) => setForm({ ...form, bodyWeightKg: e.target.value ? Number(e.target.value) : undefined })}
            className="mt-1 w-full rounded border border-slate-300 px-3 py-2 text-sm font-mono"
          />
        </label>
      </div>

      {/* Categoría de edad, disciplina y sexo (v2) */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-sm">
        <label className="block">
          <span className="text-xs font-medium text-slate-600">Categoría de edad</span>
          <select
            value={form.ageCategory}
            onChange={(e) => setForm({ ...form, ageCategory: e.target.value as AgeCategory })}
            className="mt-1 w-full rounded border border-slate-300 px-2.5 py-2 text-sm"
          >
            <option value="youth_under_16">Joven (&lt;16 años)</option>
            <option value="youth_16_18">Juvenil (16–18 años)</option>
            <option value="adult">Adulto</option>
            <option value="masters_50_plus">Master (&gt;50 años)</option>
          </select>
        </label>
        <label className="block">
          <span className="text-xs font-medium text-slate-600">Edad exacta (opcional)</span>
          <input
            type="number"
            min={6}
            max={95}
            placeholder="Ej: 32"
            value={form.ageYears ?? ''}
            onChange={(e) => setForm({ ...form, ageYears: e.target.value ? Number(e.target.value) : null })}
            className="mt-1 w-full rounded border border-slate-300 px-2.5 py-2 text-sm font-mono"
          />
        </label>
        <label className="block">
          <span className="text-xs font-medium text-slate-600">Disciplina principal</span>
          <select
            value={form.primaryDiscipline}
            onChange={(e) => setForm({ ...form, primaryDiscipline: e.target.value as Discipline })}
            className="mt-1 w-full rounded border border-slate-300 px-2.5 py-2 text-sm"
          >
            <option value="sport_lead">Deportiva (Vía)</option>
            <option value="boulder">Bloque (Boulder)</option>
            <option value="trad_multipitch">Clásica / Multipitch</option>
            <option value="alpine">Alpinismo</option>
            <option value="competition">Competición</option>
          </select>
        </label>
        <label className="block">
          <span className="text-xs font-medium text-slate-600">Sexo biológico</span>
          <select
            value={form.sex}
            onChange={(e) => setForm({ ...form, sex: e.target.value as BiologicalSex })}
            className="mt-1 w-full rounded border border-slate-300 px-2.5 py-2 text-sm"
          >
            <option value="unspecified">No especificado</option>
            <option value="female">Femenino</option>
            <option value="male">Masculino</option>
          </select>
        </label>
      </div>

      {form.ageCategory === 'youth_under_16' && (
        <div className="rounded border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900">
          <strong>Guardrail epifisario activo (&lt;16 años):</strong> El motor bloqueará automáticamente campus board, double dynos, MAW/MED lastrados y full crimp, y limitará el volumen a ≤4 días/semana.
        </div>
      )}

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-sm">
        <label className="block">
          <span className="text-xs font-medium text-slate-600">Escala vía</span>
          <select
            value={form.routeScale}
            onChange={(e) => setForm({ ...form, routeScale: e.target.value as GradeScale })}
            className="mt-1 w-full rounded border border-slate-300 px-2.5 py-2 text-sm"
          >
            <option value="french">Francesa</option>
            <option value="yds">YDS</option>
          </select>
        </label>
        <label className="block">
          <span className="text-xs font-medium text-slate-600">Grado actual vía</span>
          <select
            value={form.currentRouteGrade}
            onChange={(e) => setForm({ ...form, currentRouteGrade: e.target.value })}
            className="mt-1 w-full rounded border border-slate-300 px-2.5 py-2 text-sm font-mono"
          >
            {routeOptions.map((g) => (
              <option key={g} value={g}>{g}</option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="text-xs font-medium text-slate-600">Escala bloque</span>
          <select
            value={form.boulderScale}
            onChange={(e) => setForm({ ...form, boulderScale: e.target.value as GradeScale })}
            className="mt-1 w-full rounded border border-slate-300 px-2.5 py-2 text-sm"
          >
            <option value="font">Fontainebleau</option>
            <option value="vscale">V-Scale</option>
          </select>
        </label>
        <label className="block">
          <span className="text-xs font-medium text-slate-600">Grado actual bloque</span>
          <select
            value={form.currentBoulderGrade}
            onChange={(e) => setForm({ ...form, currentBoulderGrade: e.target.value })}
            className="mt-1 w-full rounded border border-slate-300 px-2.5 py-2 text-sm font-mono"
          >
            {boulderOptions.map((g) => (
              <option key={g} value={g}>{g}</option>
            ))}
          </select>
        </label>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-sm">
        <label className="block sm:col-span-2">
          <span className="text-xs font-medium text-slate-600">Objetivo principal</span>
          <select
            value={form.goalType}
            onChange={(e) => setForm({ ...form, goalType: e.target.value as GoalType })}
            className="mt-1 w-full rounded border border-slate-300 px-2.5 py-2 text-sm"
          >
            <option value="general_improvement">Mejora general integral</option>
            <option value="sport_lead">Escalada deportiva (vía)</option>
            <option value="boulder">Bloque (boulder)</option>
            <option value="specific_project">Proyecto concreto</option>
            <option value="multipitch_endurance">Vía larga / resistencia aeróbica</option>
          </select>
        </label>
        <label className="block">
          <span className="text-xs font-medium text-slate-600">Días / semana</span>
          <input
            type="number"
            min={2}
            max={6}
            value={form.daysPerWeek}
            onChange={(e) => setForm({ ...form, daysPerWeek: Number(e.target.value) })}
            className="mt-1 w-full rounded border border-slate-300 px-2.5 py-2 text-sm font-mono"
          />
        </label>
        <label className="block">
          <span className="text-xs font-medium text-slate-600">Minutos / sesión</span>
          <input
            type="number"
            min={45}
            max={180}
            step={15}
            value={form.minutesPerSession}
            onChange={(e) => setForm({ ...form, minutesPerSession: Number(e.target.value) })}
            className="mt-1 w-full rounded border border-slate-300 px-2.5 py-2 text-sm font-mono"
          />
        </label>
      </div>

      {/* Días preferidos y calendario roca */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded border border-slate-200 bg-slate-50 p-3.5 text-sm">
        <div>
          <div className="text-xs font-medium text-slate-600 mb-1.5">Días preferidos de entrenamiento</div>
          <div className="flex gap-1.5">
            {DAY_BUTTONS.map((d) => {
              const active = (form.preferredDaysOfWeek ?? []).includes(d.id);
              return (
                <button
                  type="button"
                  key={d.id}
                  onClick={() => togglePreferredDay(d.id)}
                  className={`h-8 w-8 rounded border text-xs font-mono font-semibold ${
                    active
                      ? 'border-slate-900 bg-slate-900 text-white'
                      : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  {d.label}
                </button>
              );
            })}
          </div>
        </div>
        <label className="inline-flex items-center gap-2 cursor-pointer text-xs">
          <input
            type="checkbox"
            checked={form.outdoorCalendar.typicalWeekendOutdoor}
            onChange={(e) =>
              setForm({
                ...form,
                outdoorCalendar: { ...form.outdoorCalendar, typicalWeekendOutdoor: e.target.checked },
              })
            }
          />
          <span className="font-medium text-slate-800">Escaladas habituales en roca los fines de semana</span>
        </label>
      </div>

      <div className="flex flex-wrap gap-6 rounded border border-slate-200 bg-slate-50 p-3.5 text-sm">
        <label className="inline-flex items-center gap-2 cursor-pointer">
          <input
            type="checkbox"
            checked={form.includeGeneralStrength}
            onChange={(e) => setForm({ ...form, includeGeneralStrength: e.target.checked })}
          />
          <span className="font-medium text-slate-800">Incluir bloque de Fuerza General (pesas/anillas/core)</span>
        </label>
        <label className="inline-flex items-center gap-2 cursor-pointer">
          <input
            type="checkbox"
            checked={form.includeMobilityWork}
            onChange={(e) => setForm({ ...form, includeMobilityWork: e.target.checked })}
          />
          <span className="font-medium text-slate-800">Incluir bloque de Elasticidad y Movilidad (cadera/torácica/PNF)</span>
        </label>
      </div>

      {/* Carga externa y perfil mental (v2) */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="rounded border border-slate-200 p-4 space-y-3">
          <div className="text-xs font-semibold uppercase tracking-wide text-slate-600">
            Carga externa, sueño y estrés
          </div>
          <div className="grid grid-cols-2 gap-3 text-xs">
            <label className="block">
              <span className="text-slate-600">Sueño medio (h/noche)</span>
              <input
                type="number"
                step="0.5"
                min={4}
                max={12}
                value={form.externalLoad.sleepHoursAvg}
                onChange={(e) =>
                  setForm({
                    ...form,
                    externalLoad: { ...form.externalLoad, sleepHoursAvg: Number(e.target.value) },
                  })
                }
                className="mt-1 w-full rounded border border-slate-300 px-2 py-1.5 font-mono"
              />
            </label>
            <label className="block">
              <span className="text-slate-600">Estrés vital (1–5)</span>
              <select
                value={form.externalLoad.lifeStressLevel}
                onChange={(e) =>
                  setForm({
                    ...form,
                    externalLoad: {
                      ...form.externalLoad,
                      lifeStressLevel: Number(e.target.value) as 1 | 2 | 3 | 4 | 5,
                    },
                  })
                }
                className="mt-1 w-full rounded border border-slate-300 px-2 py-1.5 font-mono"
              >
                <option value={1}>1 (Muy bajo)</option>
                <option value={2}>2 (Bajo)</option>
                <option value={3}>3 (Moderado)</option>
                <option value={4}>4 (Alto)</option>
                <option value={5}>5 (Muy alto)</option>
              </select>
            </label>
          </div>
          <div className="space-y-1.5">
            <div className="text-xs font-medium text-slate-600">Otros deportes semanales</div>
            {form.externalLoad.otherSports.map((sp, i) => (
              <div
                key={`${sp.name}-${i}`}
                className="flex items-center justify-between rounded bg-slate-50 px-2.5 py-1.5 text-xs"
              >
                <span>
                  <strong>{sp.name}</strong> · {sp.hoursPerWeek}h/sem ({sp.intensity})
                </span>
                <button
                  type="button"
                  onClick={() => removeOtherSport(i)}
                  className="text-slate-400 hover:text-red-700"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
            <div className="flex gap-1.5 pt-1">
              <input
                type="text"
                placeholder="Ej: Bici / Esquí..."
                value={newSportName}
                onChange={(e) => setNewSportName(e.target.value)}
                className="flex-1 rounded border border-slate-300 px-2 py-1 text-xs"
              />
              <input
                type="number"
                min={0.5}
                max={30}
                step={0.5}
                value={newSportHours}
                onChange={(e) => setNewSportHours(Number(e.target.value))}
                className="w-16 rounded border border-slate-300 px-2 py-1 text-xs font-mono"
              />
              <select
                value={newSportIntensity}
                onChange={(e) => setNewSportIntensity(e.target.value as 'low' | 'moderate' | 'high')}
                className="rounded border border-slate-300 px-1.5 py-1 text-xs"
              >
                <option value="low">Baja</option>
                <option value="moderate">Media</option>
                <option value="high">Alta</option>
              </select>
              <button
                type="button"
                onClick={addOtherSport}
                className="inline-flex items-center rounded bg-slate-900 px-2 py-1 text-xs text-white hover:bg-slate-800"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>

        <div className="rounded border border-slate-200 p-4 space-y-3">
          <div className="text-xs font-semibold uppercase tracking-wide text-slate-600">
            Perfil mental y gestión del riesgo
          </div>
          <label className="block text-xs">
            <span className="text-slate-600">Comodidad en caída (1 = miedo alto · 5 = cómoda)</span>
            <select
              value={form.mentalProfile.fallComfortLevel}
              onChange={(e) =>
                setForm({
                  ...form,
                  mentalProfile: {
                    ...form.mentalProfile,
                    fallComfortLevel: Number(e.target.value) as 1 | 2 | 3 | 4 | 5,
                  },
                })
              }
              className="mt-1 w-full rounded border border-slate-300 px-2.5 py-1.5 text-sm font-mono"
            >
              <option value={1}>1 — Miedo alto (priorizar práctica progresiva)</option>
              <option value={2}>2 — Incomodidad moderada</option>
              <option value={3}>3 — Neutra / situacional</option>
              <option value={4}>4 — Buena confianza</option>
              <option value={5}>5 — Totalmente cómodo cayendo</option>
            </select>
          </label>
          <label className="block text-xs">
            <span className="text-slate-600">Principal foco mental</span>
            <input
              type="text"
              placeholder="Ej: lectura_visualizacion, compromiso en crux, respiración..."
              value={form.mentalProfile.mainMentalLimiter}
              onChange={(e) =>
                setForm({
                  ...form,
                  mentalProfile: { ...form.mentalProfile, mainMentalLimiter: e.target.value },
                })
              }
              className="mt-1 w-full rounded border border-slate-300 px-2.5 py-1.5 text-sm"
            />
          </label>
        </div>
      </div>

      <div>
        <div className="text-xs font-medium text-slate-600 mb-2">Equipamiento disponible</div>
        <div className="flex flex-wrap gap-2">
          {EQUIPMENT_LABELS.map((eq) => {
            const active = form.equipment.includes(eq.id);
            return (
              <button
                type="button"
                key={eq.id}
                onClick={() => toggleEquipment(eq.id)}
                className={`rounded border px-3 py-1.5 text-xs font-medium ${
                  active
                    ? 'border-slate-900 bg-slate-900 text-white'
                    : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                {eq.label}
              </button>
            );
          })}
        </div>
      </div>

      <div>
        <div className="text-xs font-medium text-slate-600 mb-2">Historial / lesiones actuales (8 reglas clínicas v2)</div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
          {INJURY_LABELS.map((inj) => {
            const current = form.injuries.find((i) => i.type === inj.id)?.status ?? 'none';
            return (
              <div key={inj.id} className="flex items-center justify-between gap-2 rounded border border-slate-200 px-3 py-2">
                <span className="font-medium text-slate-800">{inj.label}</span>
                <select
                  value={current}
                  onChange={(e) => setInjuryStatus(inj.id, e.target.value as InjuryStatus | 'none')}
                  className="rounded border border-slate-300 px-2 py-1 text-xs shrink-0"
                >
                  <option value="none">Sin lesión</option>
                  <option value="active">Activa</option>
                  <option value="recovering">Recuperación</option>
                  <option value="history">Historial previo</option>
                </select>
              </div>
            );
          })}
        </div>
      </div>

      {msg && <div className="rounded bg-emerald-50 border border-emerald-200 px-3 py-2 text-xs text-emerald-800">{msg}</div>}

      <div className="flex flex-wrap gap-3 pt-2">
        <button
          type="submit"
          disabled={saving}
          className="rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-800 hover:bg-slate-50"
        >
          {saving ? 'Guardando...' : 'Guardar perfil'}
        </button>
        <button
          type="button"
          onClick={handleGenerate}
          disabled={generating}
          className="rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800"
        >
          {generating ? 'Generando...' : 'Guardar y generar borrador de macrociclo'}
        </button>
      </div>
    </form>
  );
}
