import { useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Calendar,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  FlaskConical,
  Globe,
  Layers,
  ShieldCheck,
  Target,
  Wand2,
} from 'lucide-react';
import type { SourceItem } from '../types.ts';

interface Props {
  sources: SourceItem[];
  onGoToCreatePlan?: () => void;
}

interface Section {
  id: string;
  title: string;
  subtitle: string;
  blocks: Array<{ heading: string; body: string }>;
}

const GUIDE_SECTIONS: Section[] = [
  {
    id: 'mobility_guide',
    title: 'Guía de Movilidad y Elasticidad',
    subtitle: 'Qué usar en cada momento: Foam Roller vs Dinámico (<8s) vs Fuerza en Rango vs PNF',
    blocks: [
      {
        heading: 'Flexibilidad Pasiva ≠ Movilidad Activa en Pared',
        body: 'Si llegas a 110° tirando de la pierna con la mano pero al soltarla cae a 70°, en la pared solo tienes 70°. Necesitas ganar rango (PNF/estático) Y fortalecer los músculos en ese extremo (Cossack, 90-90 activo, High-Steps) para cerrar esa brecha.',
      },
      {
        heading: '1. Foam Roller y Pelota (SMR) — Antes o Post-sesión',
        body: '8–10 pasadas lentas (~30s por zona) bajan la rigidez neural y aumentan el rango de movimiento al instante SIN quitarte fuerza. Úsalo antes de calentar o justo antes de estirar ("roll first, stretch second").',
      },
      {
        heading: '2. Movilidad Dinámica (<8s) — En el Calentamiento',
        body: 'Movimientos fluidos sin mantener más de 8 segundos (Cossack squat, puente torácico, dislocaciones con pica, balanceos de pierna). PROHIBIDO estirar estático >8s los antebrazos antes de escalar o colgarse: reduce tu fuerza un 17–30% durante hasta 1 hora.',
      },
      {
        heading: '3. Estiramiento Estático (≥30–60s) y PNF (CRAC) — Post-sesión o Día Aparte',
        body: 'Para ganar amplitud real de cadera (Rana, Box Splits, Pancake, Isquios) haz 2–4 ciclos PNF CRAC (12s contracción 65% → 3s relajar → 8s tirar con antagonista → 20s nuevo rango) en días sin escalada o al final.',
      },
    ],
  },
  {
    id: 'gym_guide',
    title: 'Fuerza de Gym para Escaladores',
    subtitle: 'Ganar potencia relativa sin subir kilos de masa inútil',
    blocks: [
      {
        heading: 'Cargas altas, pocas repeticiones, cero fallo (VL20)',
        body: 'Para ganar fuerza sin hipertrofia superflua en piernas o brazos, trabaja básicos multiarticulares (Peso Muerto, Dominada Lastrada, Press Militar/Banca, Búlgara/Step-Up) en 3–5 series de 2–5 repeticiones al 85–90% 1RM, dejando 2–3 repeticiones en recámara y descansando 3 minutos.',
      },
      {
        heading: 'Antagonistas y Prehab 2×/semana todo el año',
        body: 'Escalar sobrecarga rotadores internos (dorsal y pectoral) y flexores de dedos/muñeca. Incluye siempre Face Pull, I-Y-T inclinados, Reverse Wrist Curls, Pronador con mazo y fondos hasta 90° para reducir ~30–50% el riesgo de lesión.',
      },
    ],
  },
];

type SourceFilter = 'all' | 'book' | 'paper' | 'reference_platform';

export function GuideView({ sources, onGoToCreatePlan }: Props) {
  const [openPlanStep, setOpenPlanStep] = useState<number>(1);
  const [openExtraId, setOpenExtraId] = useState<string>('');
  const [sourceFilter, setSourceFilter] = useState<SourceFilter>('all');

  const booksCount = sources.filter((s) => s.kind === 'book').length;
  const papersCount = sources.filter((s) => s.kind === 'paper').length;
  const platformsCount = sources.filter((s) => s.kind === 'reference_platform').length;

  const filteredSources =
    sourceFilter === 'all' ? sources : sources.filter((s) => s.kind === sourceFilter);

  return (
    <div className="space-y-4 pb-6">
      {/* Cabecera principal */}
      <div className="rounded-2xl border border-slate-200 bg-slate-900 text-white p-4 space-y-2.5">
        <div className="text-[10px] font-mono uppercase tracking-wider text-emerald-400 font-bold">
          Manual Práctico de Planificación · Basado en Evidencia
        </div>
        <h2 className="text-base font-bold leading-snug">
          Cómo Diseñar Tu Propio Plan de Entrenamiento en 5 Pasos
        </h2>
        <p className="text-xs text-slate-300 leading-relaxed">
          Aprende a diagnosticar tu punto débil, elegir la duración del ciclo, distribuir tu semana respetando los tendones y saber exactamente cuándo subir kilos o descargar.
        </p>
        {onGoToCreatePlan && (
          <button
            type="button"
            onClick={onGoToCreatePlan}
            className="w-full rounded-xl bg-emerald-500 text-slate-950 py-2.5 px-4 text-xs font-bold inline-flex items-center justify-center gap-1.5 hover:bg-emerald-400"
          >
            <Wand2 className="h-4 w-4" />
            Abrir Asistente para Crear Mi Plan
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      {/* MANUAL INTERACTIVO EN 5 PASOS PARA HACER PLANES */}
      <div className="space-y-2.5">
        {/* PASO 1: DIAGNÓSTICO */}
        <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <button
            type="button"
            onClick={() => setOpenPlanStep(openPlanStep === 1 ? 0 : 1)}
            className="w-full px-4 py-3.5 text-left flex items-center justify-between gap-3 hover:bg-slate-50"
          >
            <div className="flex items-start gap-2.5">
              <span className="shrink-0 w-6 h-6 rounded-full bg-slate-900 text-white text-xs font-bold flex items-center justify-center mt-0.5">
                1
              </span>
              <div>
                <div className="text-sm font-bold text-slate-900">Diagnostica tu limitante real</div>
                <div className="text-xs text-slate-500">
                  No entrenes todo al 100% a la vez: elige 1 prioridad principal (regla 80/20)
                </div>
              </div>
            </div>
            {openPlanStep === 1 ? (
              <ChevronUp className="h-4 w-4 text-slate-500 shrink-0" />
            ) : (
              <ChevronDown className="h-4 w-4 text-slate-500 shrink-0" />
            )}
          </button>
          {openPlanStep === 1 && (
            <div className="border-t border-slate-100 px-4 py-3.5 space-y-2.5 bg-slate-50/50 text-xs">
              <p className="text-slate-700 leading-relaxed">
                Antes de elegir ejercicios, haz los tests en <strong>Registro → Tests y Marcas</strong> y ubica qué te frena hoy:
              </p>
              <div className="space-y-1.5">
                {[
                  {
                    symptom: 'Te abren las regletas o tu 7s en 20mm está bajo',
                    focus: 'Prioridad: Fuerza de Dedos',
                    action: 'Max Hangs 7s/10s o MAW 2×/sem + mantenimiento en pared (López-Rivera / Feehally).',
                  },
                  {
                    symptom: 'Te hinchas rápido en vías de 15–30m',
                    focus: 'Prioridad: AeroCap → AeroPow → PE',
                    action: '3 sem de 5 On 3 Off / ARC + 2 sem de 6 in 6 / 4×4 justo antes de tu viaje (Giles / Hörst).',
                  },
                  {
                    symptom: 'No logras despegar en pasos duros / desplomes',
                    focus: 'Prioridad: Potencia, Board y Tracción',
                    action: 'Limit Bouldering + Board 40° + Dominadas VL20 con descansos largos 3–5 min (Consuegra).',
                  },
                  {
                    symptom: 'Resbalas de pies, te cuesta subir talones o girar',
                    focus: 'Prioridad: Técnica de Pies y Cadera',
                    action: 'Silent Feet, Rooting, 90-90 activo y PNF Pancake 3×/sem (Power Company / Hague).',
                  },
                ].map((row) => (
                  <div
                    key={row.focus}
                    className="rounded-lg border border-slate-200 bg-white p-2.5 space-y-0.5"
                  >
                    <div className="flex items-center gap-1.5 font-bold text-slate-900">
                      <Target className="h-3.5 w-3.5 text-emerald-700 shrink-0" />
                      {row.focus}
                    </div>
                    <div className="text-[11px] text-slate-500">Señal: {row.symptom}</div>
                    <div className="text-[11px] text-slate-700">{row.action}</div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* PASO 2: ELEGIR MODELO Y DURACIÓN */}
        <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <button
            type="button"
            onClick={() => setOpenPlanStep(openPlanStep === 2 ? 0 : 2)}
            className="w-full px-4 py-3.5 text-left flex items-center justify-between gap-3 hover:bg-slate-50"
          >
            <div className="flex items-start gap-2.5">
              <span className="shrink-0 w-6 h-6 rounded-full bg-slate-900 text-white text-xs font-bold flex items-center justify-center mt-0.5">
                2
              </span>
              <div>
                <div className="text-sm font-bold text-slate-900">Elige duración y estructura (4, 8 o 12 sem)</div>
                <div className="text-xs text-slate-500">
                  Bloque corto vs Lineal 4-3-2-1 (Hörst) vs Bloques ATR (Consuegra)
                </div>
              </div>
            </div>
            {openPlanStep === 2 ? (
              <ChevronUp className="h-4 w-4 text-slate-500 shrink-0" />
            ) : (
              <ChevronDown className="h-4 w-4 text-slate-500 shrink-0" />
            )}
          </button>
          {openPlanStep === 2 && (
            <div className="border-t border-slate-100 px-4 py-3.5 space-y-2.5 bg-slate-50/50 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <div className="rounded-lg border border-slate-200 bg-white p-2.5 space-y-1">
                  <div className="font-bold text-slate-900">Bloque Corto (4 sem)</div>
                  <div className="text-[11px] font-mono text-sky-800">3 carga + 1 descarga</div>
                  <p className="text-[11px] text-slate-600 leading-relaxed">
                    Ideal para atacar un solo punto débil (ej. dedos o movilidad) sin cambiar toda tu temporada.
                  </p>
                </div>
                <div className="rounded-lg border border-slate-200 bg-white p-2.5 space-y-1">
                  <div className="font-bold text-slate-900">Lineal (8–10 sem)</div>
                  <div className="text-[11px] font-mono text-amber-800">Base → Fuerza → PE → Pico</div>
                  <p className="text-[11px] text-slate-600 leading-relaxed">
                    Modelo 4-3-2-1 de Hörst. Perfecto si preparas un viaje de roca o buscas una base ordenada.
                  </p>
                </div>
                <div className="rounded-lg border border-slate-200 bg-white p-2.5 space-y-1">
                  <div className="font-bold text-slate-900">Bloques ATR (12 sem)</div>
                  <div className="text-[11px] font-mono text-emerald-800">Acum. → Transf. → Realiz.</div>
                  <p className="text-[11px] text-slate-600 leading-relaxed">
                    Modelo de Consuegra con descargas cada 3 sem. Óptimo para escaladores intermedios/avanzados.
                  </p>
                </div>
              </div>
              <p className="text-[11px] text-slate-600">
                <strong>Regla 80/20 (Climbing Bible):</strong> dedica ~80% del bloque a tu objetivo actual y ~20% a mantener el resto para no perder dedos ni resistencia.
              </p>
            </div>
          )}
        </div>

        {/* PASO 3: REPARTO SEMANAL */}
        <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <button
            type="button"
            onClick={() => setOpenPlanStep(openPlanStep === 3 ? 0 : 3)}
            className="w-full px-4 py-3.5 text-left flex items-center justify-between gap-3 hover:bg-slate-50"
          >
            <div className="flex items-start gap-2.5">
              <span className="shrink-0 w-6 h-6 rounded-full bg-slate-900 text-white text-xs font-bold flex items-center justify-center mt-0.5">
                3
              </span>
              <div>
                <div className="text-sm font-bold text-slate-900">Distribuye la semana respetando 48h de tendón</div>
                <div className="text-xs text-slate-500">
                  Ejemplos listos de semanas de 2, 3 y 4 días sin sobrecargar poleas ni codos
                </div>
              </div>
            </div>
            {openPlanStep === 3 ? (
              <ChevronUp className="h-4 w-4 text-slate-500 shrink-0" />
            ) : (
              <ChevronDown className="h-4 w-4 text-slate-500 shrink-0" />
            )}
          </button>
          {openPlanStep === 3 && (
            <div className="border-t border-slate-100 px-4 py-3.5 space-y-2.5 bg-slate-50/50 text-xs">
              <div className="rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-amber-950 flex items-start gap-2">
                <Calendar className="h-4 w-4 text-amber-700 shrink-0 mt-0.5" />
                <span>
                  <strong>Regla de oro (≥48h):</strong> nunca pongas dos días seguidos de multipresa máxima, campus, board duro o bloque al límite. Intercala descanso, gym o técnica suave.
                </span>
              </div>

              <div className="space-y-2">
                <div className="rounded-lg border border-slate-200 bg-white p-2.5 space-y-1">
                  <div className="font-bold text-slate-900">Semana de 3 días (la más equilibrada)</div>
                  <div className="grid grid-cols-3 gap-1.5 text-[11px]">
                    <div className="rounded bg-amber-50 border border-amber-200 p-1.5">
                      <strong>Martes:</strong> Dedos / Bloque duro + Core
                    </div>
                    <div className="rounded bg-indigo-50 border border-indigo-200 p-1.5">
                      <strong>Jueves:</strong> Gym + Movilidad PNF (0 carga dedos)
                    </div>
                    <div className="rounded bg-rose-50 border border-rose-200 p-1.5">
                      <strong>Sábado:</strong> Vías / Resistencia o Roca
                    </div>
                  </div>
                </div>

                <div className="rounded-lg border border-slate-200 bg-white p-2.5 space-y-1">
                  <div className="font-bold text-slate-900">Semana de 4 días (Avanzado)</div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 text-[11px]">
                    <div className="rounded bg-amber-50 border border-amber-200 p-1.5">
                      <strong>Lunes:</strong> Max Hangs + Tracción
                    </div>
                    <div className="rounded bg-emerald-50 border border-emerald-200 p-1.5">
                      <strong>Martes:</strong> Técnica Pies + Cadera
                    </div>
                    <div className="rounded bg-orange-50 border border-orange-200 p-1.5">
                      <strong>Jueves:</strong> Board / Bloque Límite
                    </div>
                    <div className="rounded bg-sky-50 border border-sky-200 p-1.5">
                      <strong>Sábado:</strong> Continuidad / Roca
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* PASO 4: ESTRUCTURA DENTRO DE CADA SESIÓN */}
        <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <button
            type="button"
            onClick={() => setOpenPlanStep(openPlanStep === 4 ? 0 : 4)}
            className="w-full px-4 py-3.5 text-left flex items-center justify-between gap-3 hover:bg-slate-50"
          >
            <div className="flex items-start gap-2.5">
              <span className="shrink-0 w-6 h-6 rounded-full bg-slate-900 text-white text-xs font-bold flex items-center justify-center mt-0.5">
                4
              </span>
              <div>
                <div className="text-sm font-bold text-slate-900">Orden exacto dentro de la sesión (4 bloques)</div>
                <div className="text-xs text-slate-500">
                  Evita mezclar fuerza máxima (mTOR) con acidez láctica (AMPK) ni estirar estático antes
                </div>
              </div>
            </div>
            {openPlanStep === 4 ? (
              <ChevronUp className="h-4 w-4 text-slate-500 shrink-0" />
            ) : (
              <ChevronDown className="h-4 w-4 text-slate-500 shrink-0" />
            )}
          </button>
          {openPlanStep === 4 && (
            <div className="border-t border-slate-100 px-4 py-3.5 space-y-2 bg-slate-50/50 text-xs">
              {[
                {
                  n: 'Bloque 1 · Calentar (15–20m)',
                  desc: 'Movilidad dinámica (<8s) + ≥100 movimientos progresivos hasta sudar ligero y activar dedos.',
                },
                {
                  n: 'Bloque 2 · Principal fresco (20–35m)',
                  desc: 'Lo que más coordinación o sistema nervioso exige: Técnica de pies, Campus, Limit Bouldering o Max Hangs.',
                },
                {
                  n: 'Bloque 3 · Complementario (15–25m)',
                  desc: 'Fuerza de Gym (Dominadas, RDL, Core) o Resistencia (4×4, 5 On 3 Off). Evita mezclar Max Hangs + 4×4 agónico el mismo día.',
                },
                {
                  n: 'Bloque 4 · Cierre y Salud (10–15m)',
                  desc: 'Prehab antagonista (Reverse Wrist Curls, I-Y-T) + estiramiento estático/PNF al terminar (nunca antes de tirar).',
                },
              ].map((b) => (
                <div
                  key={b.n}
                  className="rounded-lg border border-slate-200 bg-white p-2.5 flex items-start gap-2"
                >
                  <Layers className="h-4 w-4 text-slate-700 shrink-0 mt-0.5" />
                  <div>
                    <div className="font-bold text-slate-900">{b.n}</div>
                    <p className="text-[11px] text-slate-600 mt-0.5 leading-relaxed">{b.desc}</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* PASO 5: PROGRESAR, BAJAR Y DESCARGAR */}
        <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <button
            type="button"
            onClick={() => setOpenPlanStep(openPlanStep === 5 ? 0 : 5)}
            className="w-full px-4 py-3.5 text-left flex items-center justify-between gap-3 hover:bg-slate-50"
          >
            <div className="flex items-start gap-2.5">
              <span className="shrink-0 w-6 h-6 rounded-full bg-slate-900 text-white text-xs font-bold flex items-center justify-center mt-0.5">
                5
              </span>
              <div>
                <div className="text-sm font-bold text-slate-900">Cómo progresar, cuándo descargar y semáforo de dolor</div>
                <div className="text-xs text-slate-500">
                  Ciclo 3:1 (3 semanas subiendo + 1 semana descarga -45% volumen)
                </div>
              </div>
            </div>
            {openPlanStep === 5 ? (
              <ChevronUp className="h-4 w-4 text-slate-500 shrink-0" />
            ) : (
              <ChevronDown className="h-4 w-4 text-slate-500 shrink-0" />
            )}
          </button>
          {openPlanStep === 5 && (
            <div className="border-t border-slate-100 px-4 py-3.5 space-y-2.5 bg-slate-50/50 text-xs">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 text-[11px]">
                <div className="rounded-lg bg-white border border-slate-200 p-2">
                  <div className="font-bold text-slate-900">Semana 1</div>
                  <div className="text-slate-600">Adaptación · RPE 7–7.5</div>
                </div>
                <div className="rounded-lg bg-white border border-slate-200 p-2">
                  <div className="font-bold text-slate-900">Semana 2</div>
                  <div className="text-slate-600">Carga media · +1–2 kg · RPE 8</div>
                </div>
                <div className="rounded-lg bg-white border border-slate-200 p-2">
                  <div className="font-bold text-slate-900">Semana 3</div>
                  <div className="text-slate-600">Pico de carga · RPE 8.5–9</div>
                </div>
                <div className="rounded-lg bg-indigo-50 border border-indigo-200 p-2">
                  <div className="font-bold text-indigo-950">Semana 4</div>
                  <div className="text-indigo-800">Descarga · -45% series</div>
                </div>
              </div>

              <div className="rounded-lg border border-slate-200 bg-white p-2.5 space-y-1">
                <div className="font-bold text-slate-900 flex items-center gap-1.5">
                  <ShieldCheck className="h-4 w-4 text-emerald-700" />
                  Semáforo clínico de tendones (Schöffl / Ehiogu / Gabbett)
                </div>
                <p className="text-[11px] text-emerald-800">
                  • <strong>Dolor 0–2/10</strong> (que vuelve a 0 en 24h): seguro para mantener o subir +1–2 kg tras 2 sesiones sólidas.
                </p>
                <p className="text-[11px] text-amber-800">
                  • <strong>Dolor 3/10 o pérdida de velocidad &gt;20%</strong>: reduce carga un 10–15% ese día.
                </p>
                <p className="text-[11px] text-red-800">
                  • <strong>Dolor ≥4/10 o rigidez matinal &gt;10 min</strong>: para multipresa/campus y adelanta semana de descarga.
                </p>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Guías complementarias: Movilidad y Gym */}
      <div className="space-y-2.5">
        {GUIDE_SECTIONS.map((sec) => {
          const isOpen = openExtraId === sec.id;
          return (
            <div key={sec.id} className="rounded-xl border border-slate-200 bg-white overflow-hidden">
              <button
                type="button"
                onClick={() => setOpenExtraId(isOpen ? '' : sec.id)}
                className="w-full px-4 py-3.5 text-left flex items-center justify-between gap-3 hover:bg-slate-50"
              >
                <div>
                  <div className="text-sm font-bold text-slate-900">{sec.title}</div>
                  <div className="text-xs text-slate-500 mt-0.5">{sec.subtitle}</div>
                </div>
                {isOpen ? (
                  <ChevronUp className="h-4 w-4 text-slate-500 shrink-0" />
                ) : (
                  <ChevronDown className="h-4 w-4 text-slate-500 shrink-0" />
                )}
              </button>

              {isOpen && (
                <div className="border-t border-slate-100 px-4 py-3.5 space-y-3 bg-slate-50/50">
                  {sec.blocks.map((b) => (
                    <div key={b.heading} className="space-y-1">
                      <div className="text-xs font-bold text-slate-900">{b.heading}</div>
                      <p className="text-xs text-slate-700 leading-relaxed">{b.body}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Biblioteca de Fuentes Bibliográficas y Científicas */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
        <div>
          <h3 className="text-sm font-bold text-slate-900">
            Biblioteca de Fuentes ({sources.length} referencias)
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Todos los protocolos, cargas y reglas de seguridad citan estas fuentes primarias.
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {(
            [
              ['all', `Todas (${sources.length})`],
              ['book', `Libros (${booksCount})`],
              ['paper', `Artículos DOI (${papersCount})`],
              ['reference_platform', `Plataformas (${platformsCount})`],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setSourceFilter(id)}
              className={`rounded-full px-3 py-1 text-[11px] font-semibold border ${
                sourceFilter === id
                  ? 'border-slate-900 bg-slate-900 text-white'
                  : 'border-slate-200 bg-slate-50 text-slate-700'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="space-y-2">
          {filteredSources.map((src) => (
            <div
              key={src.id}
              className="rounded-lg border border-slate-200 bg-slate-50/60 p-3 space-y-1 text-xs"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="font-bold text-slate-900 leading-snug">{src.title}</div>
                <span className="shrink-0 rounded bg-white border border-slate-200 px-1.5 py-0.5 text-[10px] font-mono text-slate-600 inline-flex items-center gap-1">
                  {src.kind === 'book' ? (
                    <BookOpen className="h-3 w-3" />
                  ) : src.kind === 'paper' ? (
                    <FlaskConical className="h-3 w-3" />
                  ) : (
                    <Globe className="h-3 w-3" />
                  )}
                  {src.year}
                </span>
              </div>
              <div className="text-[11px] text-slate-700">
                {src.authors} · <span className="text-slate-500">{src.publisherOrJournal}</span>
              </div>
              <div className="flex items-center justify-between gap-2 text-[10px] font-mono text-slate-500">
                <span className="truncate">{src.identifier}</span>
                {src.url && (
                  <a
                    href={src.url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-sky-700 hover:underline shrink-0"
                  >
                    Ver DOI/Web
                    <ExternalLink className="h-3 w-3" />
                  </a>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
