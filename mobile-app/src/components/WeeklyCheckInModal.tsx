import { useEffect, useState } from 'react';
import { CalendarCheck2, CheckCircle2, Film, X } from 'lucide-react';
import type {
  SessionGradeId,
  WeeklyCheckIn,
  WeeklyCheckInVideoClip,
} from '../types.ts';

interface Props {
  open: boolean;
  defaultWeekNumber?: number;
  onSaveCheckIn: (entry: WeeklyCheckIn) => void;
  onClose: () => void;
}

const GRADES: Array<{ code: SessionGradeId; hint: string }> = [
  { code: 'A', hint: 'Sobrado' },
  { code: 'B', hint: 'Sólida' },
  { code: 'C', hint: 'Plana' },
  { code: 'D', hint: 'Dura' },
  { code: 'F', hint: 'Fatiga' },
];

interface ClipDraft {
  enabled: boolean;
  clipType: 'warmup' | 'onsight' | 'project';
  label: string;
  pathOrUrl: string;
  focusQuestion: string;
}

function makeDefaultClips(): ClipDraft[] {
  return [
    {
      enabled: false,
      clipType: 'warmup',
      label: 'Clip 1 · Calentamiento / Pies silenciosos',
      pathOrUrl: '',
      focusQuestion: '',
    },
    {
      enabled: false,
      clipType: 'onsight',
      label: 'Clip 2 · A vista / Lectura y ritmo',
      pathOrUrl: '',
      focusQuestion: '',
    },
    {
      enabled: false,
      clipType: 'project',
      label: 'Clip 3 · Crux / Proyecto límite',
      pathOrUrl: '',
      focusQuestion: '',
    },
  ];
}

export function WeeklyCheckInModal({
  open,
  defaultWeekNumber = 1,
  onSaveCheckIn,
  onClose,
}: Props) {
  const [weekNumber, setWeekNumber] = useState(defaultWeekNumber);
  const [overallGradeAF, setOverallGradeAF] = useState<SessionGradeId>('B');
  const [adherencePct, setAdherencePct] = useState(100);
  const [sleepAvgHours, setSleepAvgHours] = useState(7.5);
  const [stressLevel1to5, setStressLevel1to5] = useState(2);
  const [skinCondition1to5, setSkinCondition1to5] = useState(4);
  const [pain24hIssues, setPain24hIssues] = useState(false);
  const [persistentPainNotes, setPersistentPainNotes] = useState('');
  const [keySendOrCrux, setKeySendOrCrux] = useState('');
  const [outdoorOrExternalNotes, setOutdoorOrExternalNotes] = useState('');
  const [clips, setClips] = useState<ClipDraft[]>(makeDefaultClips);

  useEffect(() => {
    if (!open) return;
    setWeekNumber(defaultWeekNumber);
    setOverallGradeAF('B');
    setAdherencePct(100);
    setSleepAvgHours(7.5);
    setStressLevel1to5(2);
    setSkinCondition1to5(4);
    setPain24hIssues(false);
    setPersistentPainNotes('');
    setKeySendOrCrux('');
    setOutdoorOrExternalNotes('');
    setClips(makeDefaultClips());
  }, [open, defaultWeekNumber]);

  if (!open) return null;

  const updateClip = (idx: number, patch: Partial<ClipDraft>) => {
    setClips((prev) => prev.map((c, i) => (i === idx ? { ...c, ...patch } : c)));
  };

  const handleSubmit = () => {
    const videoClips: WeeklyCheckInVideoClip[] = clips
      .filter((c) => c.enabled || c.pathOrUrl.trim().length > 0)
      .map((c) => ({
        label: c.label,
        clipType: c.clipType,
        pathOrUrl: c.pathOrUrl.trim() || `local:${c.clipType}_sem${weekNumber}`,
        focusQuestion: c.focusQuestion.trim() || undefined,
      }));

    const entry: WeeklyCheckIn = {
      id: `chk_w${weekNumber}_${Date.now().toString(36)}`,
      weekNumber: Math.max(1, Math.round(weekNumber || 1)),
      recordedAt: new Date().toISOString(),
      overallGradeAF,
      adherencePct: Math.max(0, Math.min(100, Math.round(adherencePct))),
      sleepAvgHours: Math.max(3, Math.min(14, Number(sleepAvgHours) || 7.5)),
      stressLevel1to5: Math.max(1, Math.min(5, Math.round(stressLevel1to5))),
      skinCondition1to5: Math.max(1, Math.min(5, Math.round(skinCondition1to5))),
      pain24hIssues,
      persistentPainNotes: persistentPainNotes.trim() || undefined,
      keySendOrCrux: keySendOrCrux.trim() || undefined,
      outdoorOrExternalNotes: outdoorOrExternalNotes.trim() || undefined,
      videoClips: videoClips.length > 0 ? videoClips : undefined,
    };

    onSaveCheckIn(entry);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/65 flex items-end sm:items-center justify-center">
      <div className="bg-white w-full max-w-lg max-h-[92vh] rounded-t-2xl sm:rounded-2xl flex flex-col overflow-hidden shadow-2xl">
        <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-slate-900 inline-flex items-center gap-1.5">
              <CalendarCheck2 className="h-4 w-4 text-emerald-700" />
              Check-In Semanal (2 min)
            </h2>
            <p className="text-[11px] text-slate-500">
              Cierra la semana y aliméntalo al Coach en coach-sync-bundle.json.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar check-in semanal"
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {/* Semana + Adherencia */}
          <div className="grid grid-cols-2 gap-3">
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-slate-700">Semana del ciclo</span>
              <input
                type="number"
                min={1}
                max={52}
                value={weekNumber}
                onChange={(e) => setWeekNumber(Math.max(1, Number(e.target.value) || 1))}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-mono font-bold"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-slate-700">Adherencia (%)</span>
              <input
                type="number"
                min={0}
                max={100}
                step={5}
                value={adherencePct}
                onChange={(e) => setAdherencePct(Number(e.target.value) || 0)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-mono font-bold"
              />
            </label>
          </div>

          {/* Nota Global A-F */}
          <div className="space-y-1.5">
            <span className="text-xs font-semibold text-slate-700">
              Sensación global de la semana (Escala A–F · House &amp; Johnston)
            </span>
            <div className="grid grid-cols-5 gap-1.5">
              {GRADES.map(({ code, hint }) => (
                <button
                  key={code}
                  type="button"
                  onClick={() => setOverallGradeAF(code)}
                  className={`rounded-xl border py-2 px-1 text-center transition ${
                    overallGradeAF === code
                      ? 'border-slate-900 bg-slate-900 text-white'
                      : 'border-slate-200 bg-slate-50 text-slate-700'
                  }`}
                >
                  <div className="text-sm font-mono font-extrabold">{code}</div>
                  <div className="text-[9px] opacity-80">{hint}</div>
                </button>
              ))}
            </div>
          </div>

          {/* Sueño, Estrés, Piel */}
          <div className="grid grid-cols-3 gap-2">
            <label className="block space-y-1">
              <span className="text-[11px] font-semibold text-slate-700">Sueño medio (h)</span>
              <input
                type="number"
                min={3}
                max={12}
                step={0.5}
                value={sleepAvgHours}
                onChange={(e) => setSleepAvgHours(Number(e.target.value) || 7)}
                className="w-full rounded-xl border border-slate-300 px-2.5 py-2 text-xs font-mono font-bold"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-[11px] font-semibold text-slate-700">Estrés (1–5)</span>
              <select
                value={stressLevel1to5}
                onChange={(e) => setStressLevel1to5(Number(e.target.value))}
                className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs font-mono font-bold"
              >
                {[1, 2, 3, 4, 5].map((n) => (
                  <option key={n} value={n}>
                    {n}/5
                  </option>
                ))}
              </select>
            </label>
            <label className="block space-y-1">
              <span className="text-[11px] font-semibold text-slate-700">Piel (1–5)</span>
              <select
                value={skinCondition1to5}
                onChange={(e) => setSkinCondition1to5(Number(e.target.value))}
                className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs font-mono font-bold"
              >
                {[1, 2, 3, 4, 5].map((n) => (
                  <option key={n} value={n}>
                    {n}/5
                  </option>
                ))}
              </select>
            </label>
          </div>

          {/* Regla 24h y molestias */}
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2">
            <label className="flex items-center gap-2 text-xs font-semibold text-slate-900 cursor-pointer">
              <input
                type="checkbox"
                checked={pain24hIssues}
                onChange={(e) => setPain24hIssues(e.target.checked)}
                className="rounded border-slate-400"
              />
              <span>Alguna molestia tendinosa/articular NO volvió a baseline en ≤24 h</span>
            </label>
            <input
              type="text"
              value={persistentPainNotes}
              onChange={(e) => setPersistentPainNotes(e.target.value)}
              placeholder="Notas de molestias persistentes (opcional, ej. A2 anular dcho 2/10)"
              className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
            />
          </div>

          {/* Crux clave + Roca / Otros deportes */}
          <div className="space-y-2.5">
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-slate-700">
                Encadene clave o paso crux de la semana (opcional)
              </span>
              <input
                type="text"
                value={keySendOrCrux}
                onChange={(e) => setKeySendOrCrux(e.target.value)}
                placeholder="Ej. 7a+ a 2º pegue · paso dinámico en desplome salió fluido"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-slate-700">
                Roca, bicicleta, esquí u otras cargas externas (opcional)
              </span>
              <input
                type="text"
                value={outdoorOrExternalNotes}
                onChange={(e) => setOutdoorOrExternalNotes(e.target.value)}
                placeholder="Ej. Domingo esquí de travesía 1200m D+ (piernas algo cargadas)"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
              />
            </label>
          </div>

          {/* Checklist de 3 clips de vídeo para revisión técnica */}
          <div className="rounded-xl border border-sky-200 bg-sky-50/50 p-3 space-y-2.5">
            <div className="flex items-center gap-1.5 text-xs font-bold text-sky-950">
              <Film className="h-4 w-4 text-sky-700" />
              Protocolo 3 Clips de Vídeo (opcional)
            </div>
            <p className="text-[11px] text-slate-600">
              Marca los clips grabados esta semana y añade ruta/URL para el análisis técnico de 6 ejes.
            </p>
            <div className="space-y-2">
              {clips.map((clip, idx) => (
                <div
                  key={clip.clipType}
                  className="rounded-lg border border-slate-200 bg-white p-2.5 space-y-1.5"
                >
                  <label className="flex items-center gap-2 text-xs font-semibold text-slate-800 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={clip.enabled}
                      onChange={(e) => updateClip(idx, { enabled: e.target.checked })}
                      className="rounded border-slate-400"
                    />
                    <span>{clip.label}</span>
                  </label>
                  {clip.enabled && (
                    <div className="space-y-1.5 pl-5 pt-1">
                      <label className="block space-y-0.5">
                        <span className="text-[10px] font-semibold text-slate-600">
                          URL o ruta del vídeo ({clip.clipType})
                        </span>
                        <input
                          type="text"
                          value={clip.pathOrUrl}
                          onChange={(e) => updateClip(idx, { pathOrUrl: e.target.value })}
                          placeholder="Ruta o enlace (ej. videos/sem1_crux.mp4 o https://...)"
                          aria-label={`URL o ruta para ${clip.label}`}
                          className="w-full rounded-lg border border-sky-300 bg-sky-50/30 px-2.5 py-1.5 text-[11px] font-mono text-slate-900 focus:border-sky-600 focus:outline-none"
                        />
                      </label>
                      <input
                        type="text"
                        value={clip.focusQuestion}
                        onChange={(e) => updateClip(idx, { focusQuestion: e.target.value })}
                        placeholder="Pregunta técnica (opcional, ej. ¿cadera pegada al muro?)"
                        aria-label={`Pregunta técnica para ${clip.label}`}
                        className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-[11px]"
                      />
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="p-4 border-t border-slate-200 bg-white safe-bottom">
          <button
            type="button"
            onClick={handleSubmit}
            className="w-full rounded-xl bg-emerald-600 text-white py-2.5 text-sm font-bold inline-flex items-center justify-center gap-1.5 hover:bg-emerald-700"
          >
            <CheckCircle2 className="h-4 w-4" />
            Guardar Check-In Semanal
          </button>
        </div>
      </div>
    </div>
  );
}
