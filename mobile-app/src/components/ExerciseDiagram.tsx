import type { DiagramType, TimerPreset } from '../types.ts';

interface Props {
  diagramType: DiagramType;
  timerPreset?: TimerPreset;
}

const TITLES: Partial<Record<DiagramType, string>> = {
  grip_half_crimp: 'Biomecánica Semiarqueo (90° ±15°)',
  grip_open_drag: 'Agarre Mano Abierta / Drag (Regla de Lumbricales)',
  grip_full_crimp_warning: 'Control de Arqueo Cerrado y Polea A2',
  grip_pinch_nohang: 'Pinza Activa / Bloque Portátil (No-Hang)',
  scapula_hang_posture: 'Alineación Escapular Activa vs Pasiva',
  footwork_precision_edging: 'Canteo con Puntera vs Adherencia con Talón Bajo',
};

function ArrowDefs() {
  return (
    <defs>
      <marker id="diag-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
        <path d="M 0 1.5 L 8 5 L 0 8.5 z" fill="#0284c7" />
      </marker>
      <marker id="diag-arrow-green" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
        <path d="M 0 1.5 L 8 5 L 0 8.5 z" fill="#059669" />
      </marker>
    </defs>
  );
}

function renderDiagramSvg(type: DiagramType) {
  switch (type) {
    case 'grip_half_crimp':
      return (
        <svg viewBox="0 0 300 116" className="w-full h-28" aria-label="Esquema semiarqueo">
          <ArrowDefs />
          <rect x="18" y="64" width="84" height="28" rx="3" fill="#e2e8f0" stroke="#334155" strokeWidth="2" />
          <text x="60" y="82" textAnchor="middle" fontSize="10" fill="#334155" fontFamily="monospace" fontWeight="700">20 mm</text>
          <path d="M 96 64 L 96 30 L 146 24 L 214 48" fill="none" stroke="#0f172a" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M 106 62 L 106 38 L 138 34" fill="none" stroke="#0284c7" strokeWidth="1.5" strokeDasharray="3 2" />
          <circle cx="96" cy="30" r="5" fill="#f59e0b" stroke="#78350f" strokeWidth="1" />
          <text x="116" y="18" fontSize="10" fill="#0f172a" fontWeight="700">PIP ~90° (±15°)</text>
          <path d="M 150 68 L 204 68" stroke="#0284c7" strokeWidth="1.8" markerEnd="url(#diag-arrow)" />
          <text x="122" y="88" fontSize="10" fill="#475569" fontWeight="600">Pulgar libre (sin montar sobre índice)</text>
        </svg>
      );

    case 'grip_open_drag':
      return (
        <svg viewBox="0 0 300 116" className="w-full h-28" aria-label="Esquema mano abierta">
          <ArrowDefs />
          <rect x="18" y="60" width="88" height="30" rx="4" fill="#e2e8f0" stroke="#334155" strokeWidth="2" />
          <path d="M 96 60 L 126 42 L 176 38 L 244 46" fill="none" stroke="#0f172a" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M 142 54 L 198 54" stroke="#059669" strokeWidth="1.8" markerEnd="url(#diag-arrow-green)" />
          <text x="124" y="25" fontSize="10" fill="#0f172a" fontWeight="700">PIP abierto (~145°–165°)</text>
          <text x="118" y="80" fontSize="9.5" fill="#059669" fontWeight="700">Dedos libres relajados (no enrollar a la palma)</text>
          <text x="118" y="96" fontSize="9.5" fill="#475569">Menor estrés en poleas A2/A4 · Protección lumbrical</text>
        </svg>
      );

    case 'grip_full_crimp_warning':
      return (
        <svg viewBox="0 0 300 116" className="w-full h-28" aria-label="Alerta arqueo cerrado polea A2">
          <rect x="18" y="68" width="70" height="24" rx="2" fill="#fee2e2" stroke="#b91c1c" strokeWidth="2" />
          <path d="M 82 68 L 74 26 L 136 36 L 208 62" fill="none" stroke="#0f172a" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" />
          <rect x="108" y="24" width="12" height="16" rx="2" fill="#dc2626" opacity="0.9" />
          <rect x="92" y="22" width="6" height="18" rx="1" fill="#0284c7" opacity="0.85" />
          <text x="132" y="20" fontSize="10" fill="#b91c1c" fontWeight="700">Polea A2 (3–4x carga en arqueo cerrado)</text>
          <text x="116" y="88" fontSize="10" fill="#334155" fontWeight="600">H-Taping bajo/sobre pliegue PIP · Dolor ≤2/10</text>
        </svg>
      );

    case 'grip_pinch_nohang':
      return (
        <svg viewBox="0 0 300 116" className="w-full h-28" aria-label="Esquema pinza o bloque portátil">
          <ArrowDefs />
          <rect x="112" y="24" width="54" height="44" rx="4" fill="#e2e8f0" stroke="#334155" strokeWidth="2" />
          <path d="M 76 46 L 108 46" stroke="#0284c7" strokeWidth="2.5" markerEnd="url(#diag-arrow)" />
          <path d="M 202 46 L 170 46" stroke="#0284c7" strokeWidth="2.5" markerEnd="url(#diag-arrow)" />
          <line x1="139" y1="68" x2="139" y2="96" stroke="#0f172a" strokeWidth="2.5" strokeDasharray="3 2" />
          <circle cx="139" cy="100" r="8" fill="#334155" />
          <text x="150" y="16" textAnchor="middle" fontSize="10" fill="#0f172a" fontWeight="700">Oposición activa Pulgar ↔ 4 Dedos</text>
          <text x="165" y="102" fontSize="9.5" fill="#475569" fontWeight="600">Muñeca neutra · Carga medida (kg)</text>
        </svg>
      );

    case 'scapula_hang_posture':
      return (
        <svg viewBox="0 0 300 116" className="w-full h-28" aria-label="Postura escapular activa vs pasiva">
          <ArrowDefs />
          <line x1="20" y1="18" x2="280" y2="18" stroke="#334155" strokeWidth="3.5" strokeLinecap="round" />
          <line x1="76" y1="18" x2="76" y2="54" stroke="#94a3b8" strokeWidth="4" />
          <circle cx="76" cy="48" r="10" fill="#cbd5e1" stroke="#64748b" strokeWidth="1.5" />
          <text x="76" y="96" textAnchor="middle" fontSize="10" fill="#dc2626" fontWeight="600">✗ Pasivo (hombros a orejas)</text>
          <line x1="214" y1="18" x2="214" y2="62" stroke="#0f172a" strokeWidth="4" />
          <circle cx="214" cy="40" r="10" fill="#0f172a" />
          <path d="M 196 64 L 214 78 L 232 64" fill="none" stroke="#059669" strokeWidth="2.5" />
          <line x1="214" y1="44" x2="214" y2="74" stroke="#059669" strokeWidth="1.8" markerEnd="url(#diag-arrow-green)" />
          <text x="214" y="96" textAnchor="middle" fontSize="10" fill="#059669" fontWeight="700">✓ Escápula deprimida y atrás</text>
        </svg>
      );

    case 'footwork_precision_edging':
      return (
        <svg viewBox="0 0 300 116" className="w-full h-28" aria-label="Canteo vs Adherencia">
          <ArrowDefs />
          <line x1="58" y1="14" x2="58" y2="96" stroke="#334155" strokeWidth="3" />
          <rect x="58" y="70" width="16" height="8" fill="#cbd5e1" stroke="#334155" />
          <path d="M 74 70 L 122 56 L 127 68 L 70 73 Z" fill="#0f172a" />
          <line x1="94" y1="26" x2="73" y2="66" stroke="#0284c7" strokeWidth="2" markerEnd="url(#diag-arrow)" />
          <text x="82" y="106" textAnchor="middle" fontSize="10" fill="#0f172a" fontWeight="700">Canteo (puntera dedo gordo)</text>

          <line x1="186" y1="18" x2="220" y2="96" stroke="#334155" strokeWidth="3" />
          <path d="M 200 58 L 244 74 L 237 86 L 195 66 Z" fill="#0f172a" />
          <line x1="252" y1="28" x2="212" y2="61" stroke="#059669" strokeWidth="2" markerEnd="url(#diag-arrow-green)" />
          <text x="225" y="106" textAnchor="middle" fontSize="10" fill="#059669" fontWeight="700">Adherencia (talón bajo)</text>
        </svg>
      );

    case 'none':
    default:
      return null;
  }
}

export function ExerciseDiagram({ diagramType, timerPreset }: Props) {
  const showSvg = diagramType !== 'none' && Boolean(TITLES[diagramType]);
  const hasIntervals = Boolean(
    timerPreset &&
      timerPreset.workSeconds > 0 &&
      (timerPreset.restBetweenSetsSeconds > 0 ||
        timerPreset.restBetweenRepsSeconds > 0 ||
        (timerPreset.phases && timerPreset.phases.length > 0))
  );

  if (!showSvg && !hasIntervals) {
    return null;
  }

  return (
    <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 space-y-2">
      {showSvg && (
        <>
          <div className="flex items-center justify-between text-[11px] font-medium text-slate-600">
            <span>{TITLES[diagramType]}</span>
            <span className="font-mono text-slate-400">BIOMECÁNICA</span>
          </div>
          {renderDiagramSvg(diagramType)}
        </>
      )}

      {hasIntervals && timerPreset && (
        <div
          className={`${
            showSvg ? 'border-t border-slate-200 pt-2' : ''
          } flex flex-wrap gap-1.5 text-[11px] font-mono text-slate-700`}
        >
          <span className="rounded bg-slate-900 text-white px-2 py-0.5">
            {timerPreset.sets} series × {timerPreset.repsPerSet} rep
          </span>
          {timerPreset.phases && timerPreset.phases.length > 0 ? (
            timerPreset.phases.map((ph, i) => (
              <span key={i} className="rounded bg-white border border-slate-200 px-2 py-0.5">
                {ph.label}: {ph.seconds}s
              </span>
            ))
          ) : (
            <>
              <span className="rounded bg-white border border-slate-200 px-2 py-0.5">
                Trabajo: {timerPreset.workSeconds}s
              </span>
              {timerPreset.restBetweenRepsSeconds > 0 && (
                <span className="rounded bg-white border border-slate-200 px-2 py-0.5">
                  Micro-pausa: {timerPreset.restBetweenRepsSeconds}s
                </span>
              )}
            </>
          )}
          {timerPreset.restBetweenSetsSeconds > 0 && (
            <span className="rounded bg-white border border-slate-200 px-2 py-0.5">
              Descanso serie: {timerPreset.restBetweenSetsSeconds}s
            </span>
          )}
        </div>
      )}
    </div>
  );
}
