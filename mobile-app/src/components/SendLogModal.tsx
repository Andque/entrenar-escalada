import { useEffect, useState } from 'react';
import { Award, CheckCircle2, Mountain, X } from 'lucide-react';
import type {
  ClimbingSendEntry,
  SendDiscipline,
  SendEnvironment,
  SendStyle,
  TerrainStyle,
  UserBenchmarksState,
} from '../types.ts';
import { FONT_GRADES, FRENCH_GRADES } from '../lib/loadCalculator.ts';
import { isNewMaxGrade, TERRAIN_STYLE_LABELS } from '../lib/pyramidEngine.ts';

interface Props {
  open: boolean;
  user: UserBenchmarksState;
  onSaveSend: (entry: ClimbingSendEntry, updateCurrentMaxGrade: boolean) => void;
  onClose: () => void;
}

export function SendLogModal({ open, user, onSaveSend, onClose }: Props) {
  const [discipline, setDiscipline] = useState<SendDiscipline>('route');
  const [grade, setGrade] = useState(user.currentRouteGrade);
  const [style, setStyle] = useState<SendStyle>('redpoint');
  const [attempts, setAttempts] = useState(2);
  const [environment, setEnvironment] = useState<SendEnvironment>('outdoor');
  const [terrainStyle, setTerrainStyle] = useState<TerrainStyle | ''>('');
  const [routeName, setRouteName] = useState('');
  const [updateMax, setUpdateMax] = useState(true);

  useEffect(() => {
    if (!open) return;
    setDiscipline('route');
    setGrade(user.currentRouteGrade);
    setStyle('redpoint');
    setAttempts(2);
    setEnvironment('outdoor');
    setTerrainStyle('');
    setRouteName('');
    setUpdateMax(true);
  }, [open, user.currentRouteGrade]);

  if (!open) return null;

  const scale = discipline === 'route' ? FRENCH_GRADES : FONT_GRADES;
  const currentMax = discipline === 'route' ? user.currentRouteGrade : user.currentBoulderGrade;
  const beatsMax = isNewMaxGrade({ discipline, grade }, currentMax);

  const handleDisciplineSwitch = (next: SendDiscipline) => {
    setDiscipline(next);
    setGrade(next === 'route' ? user.currentRouteGrade : user.currentBoulderGrade);
  };

  const handleSubmit = () => {
    const nowIso = new Date().toISOString();
    const entry: ClimbingSendEntry = {
      id: `send_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      sentAt: nowIso,
      date: nowIso.slice(0, 10),
      discipline,
      grade,
      style,
      terrainStyle: terrainStyle || undefined,
      attempts: style === 'onsight' || style === 'flash' ? 1 : Math.max(1, attempts || 1),
      environment,
      routeName: routeName.trim() || undefined,
    };
    onSaveSend(entry, beatsMax && updateMax);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-end sm:items-center justify-center">
      <div className="bg-white w-full max-w-md rounded-t-2xl sm:rounded-2xl p-5 space-y-4 safe-bottom shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-200 pb-3">
          <div>
            <h2 className="text-base font-bold text-slate-900 inline-flex items-center gap-1.5">
              <Mountain className="h-4 w-4 text-[#1d85e1]" />
              Registrar Encadene (Pirámide 1-2-4-8)
            </h2>
            <p className="text-xs text-slate-500">
              Alimenta tu pirámide de 12 meses (Hague &amp; Hunter Cap. 12).
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar encadene"
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* 1. Vía vs Bloque + Roca vs Roco */}
        <div className="grid grid-cols-2 gap-2">
          <div className="grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1">
            {(
              [
                ['route', 'Vía'],
                ['boulder', 'Bloque'],
              ] as const
            ).map(([id, lbl]) => (
              <button
                key={id}
                type="button"
                onClick={() => handleDisciplineSwitch(id)}
                className={`rounded-lg py-1.5 text-xs font-bold transition ${
                  discipline === id ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1">
            {(
              [
                ['outdoor', 'Roca'],
                ['indoor', 'Roco'],
              ] as const
            ).map(([id, lbl]) => (
              <button
                key={id}
                type="button"
                onClick={() => setEnvironment(id)}
                className={`rounded-lg py-1.5 text-xs font-bold transition ${
                  environment === id ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>
        </div>

        {/* 2. Grado + Estilo */}
        <div className="grid grid-cols-2 gap-2.5">
          <label className="block space-y-1">
            <span className="text-xs font-semibold text-slate-700">
              Grado ({discipline === 'route' ? 'Francesa' : 'Font'})
            </span>
            <select
              value={grade}
              onChange={(e) => setGrade(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-mono font-bold"
            >
              {scale.map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>
          </label>
          <label className="block space-y-1">
            <span className="text-xs font-semibold text-slate-700">Intentos</span>
            <input
              type="number"
              min={1}
              max={60}
              disabled={style === 'onsight' || style === 'flash'}
              value={style === 'onsight' || style === 'flash' ? 1 : attempts}
              onChange={(e) => setAttempts(Math.max(1, Number(e.target.value) || 1))}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-mono font-bold disabled:bg-slate-100 disabled:text-slate-400"
            />
          </label>
        </div>

        <div className="grid grid-cols-3 gap-1.5">
          {(
            [
              ['onsight', 'A vista'],
              ['flash', 'Flash'],
              ['redpoint', 'Ensayado (RP)'],
            ] as const
          ).map(([id, lbl]) => (
            <button
              key={id}
              type="button"
              onClick={() => {
                setStyle(id);
                if (id === 'onsight' || id === 'flash') setAttempts(1);
              }}
              className={`rounded-xl border py-2 text-xs font-bold transition ${
                style === id
                  ? 'border-[#1d85e1] bg-[#1d85e1] text-white'
                  : 'border-slate-200 bg-slate-50 text-slate-700'
              }`}
            >
              {lbl}
            </button>
          ))}
        </div>

        {/* Estilo de terreno opcional (diagnóstico de asimetrías 1-2-4-8) */}
        <div className="space-y-1">
          <span className="text-xs font-semibold text-slate-700">
            Estilo de terreno (opcional)
          </span>
          <div className="flex flex-wrap gap-1.5">
            {(['slab', 'vertical', 'overhang', 'dynamic', 'mixed'] as TerrainStyle[]).map((st) => {
              const active = terrainStyle === st;
              return (
                <button
                  key={st}
                  type="button"
                  onClick={() => setTerrainStyle(active ? '' : st)}
                  className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition ${
                    active
                      ? 'border-slate-900 bg-slate-900 text-white'
                      : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  {TERRAIN_STYLE_LABELS[st]}
                </button>
              );
            })}
          </div>
        </div>

        <label className="block space-y-1">
          <span className="text-xs font-semibold text-slate-700">
            Nombre de vía / bloque o sector (opcional)
          </span>
          <input
            type="text"
            placeholder="Ej. El Delfín · Rodellar"
            value={routeName}
            onChange={(e) => setRouteName(e.target.value)}
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
          />
        </label>

        {beatsMax && (
          <label className="rounded-xl border border-emerald-300 bg-emerald-50 p-2.5 flex items-center gap-2 text-xs text-emerald-950 cursor-pointer">
            <input
              type="checkbox"
              checked={updateMax}
              onChange={(e) => setUpdateMax(e.target.checked)}
              className="rounded border-emerald-400"
            />
            <Award className="h-4 w-4 text-emerald-700 shrink-0" />
            <span>
              <strong>¡Nuevo techo ({grade})!</strong> Actualizar mi grado actual de{' '}
              {discipline === 'route' ? 'vía' : 'bloque'} para recalibrar cargas.
            </span>
          </label>
        )}

        <button
          type="button"
          onClick={handleSubmit}
          className="w-full rounded-xl bg-emerald-600 text-white py-2.5 text-sm font-bold inline-flex items-center justify-center gap-1.5 hover:bg-emerald-700"
        >
          <CheckCircle2 className="h-4 w-4" />
          Guardar Encadene
        </button>
      </div>
    </div>
  );
}
