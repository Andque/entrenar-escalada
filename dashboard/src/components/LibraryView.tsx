import { useState } from 'react';
import { Search, ExternalLink, ShieldAlert } from 'lucide-react';
import type { LibraryResponse } from '../api.js';

interface Props {
  library: LibraryResponse;
}

const CONSENSUS_LABELS: Record<string, string> = {
  warmup_activation: 'Calentamiento',
  finger_strength_grip: 'Dedos / Agarre',
  power_campus_board: 'Potencia / Campus / Board',
  endurance_pe: 'Resistencia / PE',
  technique_movement: 'Técnica / Movimiento',
  strength_pull_core: 'Fuerza / Tracción / Core',
  mobility_prehab_rehab: 'Movilidad / Prehab / Rehab',
  mental_fall_practice: 'Mental / Caídas',
  diagnostics_assessment: 'Evaluación / Tests',
};

const PLACEMENT_LABELS: Record<string, string> = {
  warmup: 'Warmup',
  early_fresh: 'Fresco (inicio)',
  main_strength: 'Bloque Fuerza',
  main_endurance: 'Bloque Resistencia',
  cooldown: 'Post-sesión',
  off_day: 'Día aparte',
};

const READING_ORDER = [
  {
    step: '1.º',
    title: 'The Self-Coached Climber (Hague & Hunter)',
    role: 'Cimientos de técnica y estructura de sesión',
    why: 'Aprende a diagnosticar debilidades (pirámides 1-2-4-8), mejorar eficiencia de movimiento y ordenar sesiones sin interferencias.',
  },
  {
    step: '2.º',
    title: 'The Climbing Bible + Practical Exercises (Mobråten & Christophersen)',
    role: 'Visión global + catálogo de ejercicios y movilidad',
    why: 'Consolida niveles de congestión, rutinas de movilidad cadera/hombro y entrenamiento general con pesas y anillas.',
  },
  {
    step: '3.º',
    title: 'The Science of Climbing Training (Sergio Consuegra)',
    role: 'Ciencia aplicada y arquitectura ATR',
    why: 'Explica sistemas energéticos, pérdida de velocidad (VL20), interferencia mTOR/AMPK, periodización por bloques y tapering.',
  },
  {
    step: '4.º',
    title: 'Training for Climbing (Eric Hörst, 3.ª ed.)',
    role: 'Plantillas prácticas (4-3-2-1 / DUP) y prehab',
    why: 'Aporta ciclos semanales concretos, ARC, 4×4 y el capítulo completo de estabilizadores, antagonistas y SMR.',
  },
  {
    step: '5.º',
    title: 'Beastmaking (Ned Feehally)',
    role: 'Multipresa y mantenimiento de manos',
    why: 'Lectura directa para afinar tipos de agarre (regla ±15°), Max Hangs, Repeaters, board y los 10 estiramientos diarios.',
  },
  {
    step: '6.º',
    title: 'Training for the New Alpinism (House & Johnston)',
    role: 'Base aeróbica Z1, fuerza sin fallo y sobreentrenamiento',
    why: 'Clave para entender Zona 1, fuerza máxima al 85–90% sin hipertrofia y detección temprana de fatiga (escala A–F).',
  },
  {
    step: '7.º',
    title: "The Rock Warrior's Way (Arno Ilgner)",
    role: 'Factor mental, caídas y compromiso',
    why: 'Integra respiración deliberada, Soft-Eyes, evaluación objetiva del riesgo y progresión de caídas en 3 etapas.',
  },
];

const EXTRA_BOOKS = [
  { title: 'The Climbing Bible: Managing Injuries', author: 'Stian Christophersen', year: 2024, focus: 'Prevención, ciencia del dolor y rehabilitación específica de dedos, codo y hombro.' },
  { title: 'Unstoppable Force: Strength Training for Climbing', author: 'Steve Bechtel & Charlie Manganiello', year: 2019, focus: 'Fuerza general fuera de pared integrada con la escalada.' },
  { title: 'Logical Progression', author: 'Steve Bechtel', year: 2017, focus: 'Periodización ondulante/no lineal adaptada a la vida real.' },
  { title: 'Climb Injury-Free', author: 'Dr. Jared Vagy', year: 2017, focus: 'Biomecánica y prevención anatómica de lesiones.' },
  { title: 'One Move Too Many', author: 'Thomas Hochholzer & Volker Schöffl', year: 2016, focus: 'Referencia médica sobre poleas, epífisis y tendones.' },
  { title: "The Rock Climber's Exercise Guide", author: 'Eric Hörst', year: 2016, focus: '+140 ejercicios de fuerza general, core, antagonistas y movilidad.' },
  { title: "The Rock Climber's Training Manual", author: 'Michael & Mark Anderson', year: 2014, focus: 'Periodización lineal estricta para proyectos de vía.' },
  { title: 'Training for the Uphill Athlete', author: 'House, Johnston & Jornet', year: 2019, focus: 'Versión concisa de base aeróbica y resistencia muscular.' },
];

export function LibraryView({ library }: Props) {
  const [subTab, setSubTab] = useState<'protocols' | 'injuries' | 'reading'>('protocols');
  const [query, setQuery] = useState('');
  const [domainFilter, setDomainFilter] = useState<string>('all');
  const [consensusFilter, setConsensusFilter] = useState<string>('all');

  const q = query.trim().toLowerCase();
  const filteredProtocols = library.protocolos.filter((p) => {
    if (domainFilter !== 'all' && p.domain !== domainFilter) return false;
    if (consensusFilter !== 'all' && p.consensusDomain !== consensusFilter) return false;
    if (!q) return true;
    return (
      p.name.toLowerCase().includes(q) ||
      p.id.toLowerCase().includes(q) ||
      p.category.toLowerCase().includes(q) ||
      p.intensityPrescription.toLowerCase().includes(q) ||
      p.coachingCues.some((c) => c.toLowerCase().includes(q))
    );
  });

  const injuryRulesList = Object.values(library.reglasLesiones);
  const sourceById = new Map(library.fuentes.map((f) => [f.id, f]));
  const formatSource = (sourceId: string) => {
    const src = sourceById.get(sourceId);
    return src ? `${src.title} (${src.authors})` : sourceId;
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-2">
        <button
          onClick={() => setSubTab('protocols')}
          className={`rounded-md px-3.5 py-2 text-xs font-medium border ${
            subTab === 'protocols'
              ? 'border-slate-900 bg-slate-900 text-white'
              : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
          }`}
        >
          Protocolos v2 ({library.protocolos.length})
        </button>
        <button
          onClick={() => setSubTab('injuries')}
          className={`rounded-md px-3.5 py-2 text-xs font-medium border ${
            subTab === 'injuries'
              ? 'border-slate-900 bg-slate-900 text-white'
              : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
          }`}
        >
          Reglas Clínicas de Lesiones ({injuryRulesList.length})
        </button>
        <button
          onClick={() => setSubTab('reading')}
          className={`rounded-md px-3.5 py-2 text-xs font-medium border ${
            subTab === 'reading'
              ? 'border-slate-900 bg-slate-900 text-white'
              : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
          }`}
        >
          Ruta de Lectura y Libros Actuales
        </button>
      </div>

      {subTab === 'injuries' ? (
        <div className="rounded-lg border border-slate-200 bg-white p-5 space-y-4">
          <div>
            <h1 className="text-lg font-semibold text-slate-900">Reglas Clínicas de Lesiones v2 ({injuryRulesList.length})</h1>
            <p className="text-xs text-slate-500">
              Criterios de dolor máximo, regla 24h de Christophersen, gatillos de descarga y criterios de retorno a la escalada.
            </p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {injuryRulesList.map((r) => (
              <div key={r.injuryType} className="rounded-lg border border-slate-200 p-4 space-y-2 text-xs">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-1.5 font-semibold text-sm text-slate-900">
                    <ShieldAlert className="h-4 w-4 text-amber-600 shrink-0" />
                    {r.label}
                  </div>
                  <span className="rounded bg-amber-50 border border-amber-200 px-2 py-0.5 font-mono text-[11px] text-amber-900 shrink-0">
                    Dolor máx {r.maxAcceptablePainScale0to10}/10
                  </span>
                </div>
                {r.rule24hCheck && (
                  <p className="text-slate-700">
                    <strong>Regla 24h:</strong> {r.rule24hCheck}
                  </p>
                )}
                {r.deloadTrigger && (
                  <p className="text-red-800 bg-red-50 rounded px-2.5 py-1.5">
                    <strong>Gatillo de parada/descarga:</strong> {r.deloadTrigger}
                  </p>
                )}
                {r.returnToClimbCriteria && r.returnToClimbCriteria.length > 0 && (
                  <div>
                    <div className="font-semibold text-slate-700 mb-1">Criterios de retorno:</div>
                    <ul className="list-disc pl-4 space-y-0.5 text-slate-600">
                      {r.returnToClimbCriteria.map((c, i) => (
                        <li key={i}>{c}</li>
                      ))}
                    </ul>
                  </div>
                )}
                <div className="border-t border-slate-100 pt-2 text-[11px] text-slate-500">
                  {r.citations.map((c) => `${formatSource(c.sourceId)} (pp. ${c.pages})`).join(' · ')}
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : subTab === 'reading' ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="rounded-lg border border-slate-200 bg-white p-5 space-y-3">
            <h2 className="text-base font-semibold text-slate-900">Orden recomendado para leer tus 8 libros</h2>
            <p className="text-xs text-slate-500">
              Secuencia óptima para aprender a diseñar tus propios planes desde los cimientos técnicos hasta la periodización y el factor mental.
            </p>
            <div className="space-y-2.5">
              {READING_ORDER.map((item) => (
                <div key={item.step} className="rounded border border-slate-200 p-3 text-xs space-y-1">
                  <div className="font-semibold text-slate-900">
                    <span className="font-mono text-slate-500 mr-1.5">{item.step}</span>
                    {item.title}
                  </div>
                  <div className="text-slate-700 font-medium">{item.role}</div>
                  <div className="text-slate-600">{item.why}</div>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-lg border border-slate-200 bg-white p-5 space-y-3">
            <h2 className="text-base font-semibold text-slate-900">Libros actuales recomendados para ampliar repertorio</h2>
            <p className="text-xs text-slate-500">
              Obras complementarias centradas en rehabilitación moderna de lesiones, fuerza fuera de pared y periodización ondulante.
            </p>
            <div className="space-y-2.5">
              {EXTRA_BOOKS.map((b) => (
                <div key={b.title} className="rounded border border-slate-200 p-3 text-xs space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-900">{b.title}</span>
                    <span className="font-mono text-slate-500">{b.year}</span>
                  </div>
                  <div className="text-slate-600">{b.author}</div>
                  <div className="text-slate-700">{b.focus}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : (
        <>
          <div className="rounded-lg border border-slate-200 bg-white p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h1 className="text-lg font-semibold text-slate-900">Biblioteca de Evidencia Científica (v2)</h1>
                <p className="text-xs text-slate-500">
                  {library.protocolos.length} protocolos auditados · {library.fuentes.length} fuentes (8 libros del proyecto + 13 estudios)
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <div className="relative">
                  <Search className="h-4 w-4 text-slate-400 absolute left-2.5 top-2" />
                  <input
                    type="text"
                    placeholder="Buscar protocolo, carga, cue..."
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    className="rounded border border-slate-300 pl-8 pr-3 py-1.5 text-sm w-56"
                  />
                </div>
                <select
                  value={domainFilter}
                  onChange={(e) => setDomainFilter(e.target.value)}
                  className="rounded border border-slate-300 px-2.5 py-1.5 text-xs"
                >
                  <option value="all">Todos los dominios</option>
                  <option value="climbing">Escalada y Dedos</option>
                  <option value="strength">Fuerza General y Tracción</option>
                  <option value="mobility">Movilidad y Elasticidad</option>
                  <option value="prehab_mental">Prehab, Rehab y Mental</option>
                </select>
                <select
                  value={consensusFilter}
                  onChange={(e) => setConsensusFilter(e.target.value)}
                  className="rounded border border-slate-300 px-2.5 py-1.5 text-xs"
                >
                  <option value="all">Todos los consensos</option>
                  {Object.entries(CONSENSUS_LABELS).map(([k, v]) => (
                    <option key={k} value={k}>{v}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {filteredProtocols.map((p) => (
                <div key={p.id} className="rounded border border-slate-200 p-4 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-sm font-semibold text-slate-900">{p.name}</h3>
                    <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] font-mono text-slate-700 shrink-0">
                      {p.durationMinutes}m · {p.minTier}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1.5 text-[10px] font-medium">
                    <span className="rounded border border-sky-200 bg-sky-50 px-1.5 py-0.5 text-sky-800">
                      {CONSENSUS_LABELS[p.consensusDomain] ?? p.consensusDomain}
                    </span>
                    <span className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-slate-700">
                      {PLACEMENT_LABELS[p.sessionPlacement] ?? p.sessionPlacement}
                    </span>
                    <span
                      className={`rounded border px-1.5 py-0.5 ${
                        p.evidencePriority === 'primary'
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                          : 'border-slate-200 bg-white text-slate-600'
                      }`}
                    >
                      {p.evidencePriority === 'primary' ? 'Consenso primario' : 'Alternativa'}
                    </span>
                    {p.highTendonLoad && (
                      <span className="rounded border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-amber-800">
                        Alta carga tendinosa
                      </span>
                    )}
                    {p.ageRestrictions?.youthForbidden && (
                      <span className="rounded border border-red-200 bg-red-50 px-1.5 py-0.5 text-red-800">
                        Prohibido &lt;{Math.max(16, p.ageRestrictions.minAge)} años
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-700">{p.intensityPrescription}</p>
                  {p.reps && <p className="text-xs text-slate-500">Dosis: {p.sets ? `${p.sets}× ` : ''}{p.reps}</p>}
                  {p.stopCriterion && (
                    <p className="text-[11px] text-amber-900 bg-amber-50/70 rounded px-2 py-1">
                      <strong>Parada:</strong> {p.stopCriterion}
                    </p>
                  )}
                  <div className="border-t border-slate-100 pt-2 text-[11px] text-slate-500 space-y-0.5">
                    {p.citations.map((c, i) => (
                      <div key={i}>
                        <strong className="text-slate-700">{formatSource(c.sourceId)}</strong> · {c.chapter} (pp. {c.pages})
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-lg border border-slate-200 bg-white p-5">
            <h2 className="text-base font-semibold text-slate-900 mb-3">Fuentes Bibliográficas ({library.fuentes.length})</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
              {library.fuentes.map((f) => (
                <div key={f.id} className="rounded border border-slate-200 p-3 flex justify-between gap-3">
                  <div>
                    <div className="font-semibold text-slate-900">{f.title}</div>
                    <div className="text-slate-600">{f.authors} ({f.year}) — {f.publisherOrJournal}</div>
                    <div className="text-slate-500 font-mono mt-0.5">{f.identifier}</div>
                  </div>
                  {f.url && (
                    <a
                      href={f.url}
                      target="_blank"
                      rel="noreferrer"
                      className="text-slate-500 hover:text-slate-900 shrink-0"
                      title="Abrir DOI"
                    >
                      <ExternalLink className="h-4 w-4" />
                    </a>
                  )}
                </div>
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
