import { useState } from 'react';
import {
  ALL_BODY_ZONES,
  BODY_ZONE_LABELS,
  type BodyZoneId,
  type MuscleAnalysis,
} from '../lib/exerciseGuidance.ts';

interface DisplayProps {
  mode?: 'display';
  analysis: MuscleAnalysis;
  selectedZones?: never;
  onToggleZone?: never;
  zoneCounts?: never;
}

interface FilterProps {
  mode: 'filter';
  analysis?: never;
  selectedZones: BodyZoneId[];
  onToggleZone: (zone: BodyZoneId) => void;
  zoneCounts?: Partial<Record<BodyZoneId, number>>;
}

type Props = DisplayProps | FilterProps;

const PRIMARY_FILL = '#d97706';
const PRIMARY_STROKE = '#78350f';
const SECONDARY_FILL = '#38bdf8';
const SECONDARY_STROKE = '#0369a1';
const SELECTED_FILL = '#059669';
const SELECTED_STROKE = '#064e3b';
const HOVER_FILL = '#cbd5e1';
const MUSCLE_IDLE_FILL = '#dde4ed';
const MUSCLE_IDLE_STROKE = '#94a3b8';

export function BodyMapSvg(props: Props) {
  const [hoveredZone, setHoveredZone] = useState<BodyZoneId | null>(null);
  const isFilter = props.mode === 'filter';

  if (!isFilter && !props.analysis.hasLocalizedBodyMap) {
    return (
      <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs text-slate-600">
        <strong>Enfoque global / técnico:</strong> los datos de este ejercicio no lo atribuyen a una zona muscular aislada, por lo que no se resaltan músculos concretos en el esquema corporal.
      </div>
    );
  }

  const primSet = new Set<BodyZoneId>(isFilter ? [] : props.analysis.primaryZones);
  const secSet = new Set<BodyZoneId>(isFilter ? [] : props.analysis.secondaryZones);
  const selSet = new Set<BodyZoneId>(isFilter ? props.selectedZones : []);

  const getVisual = (zone: BodyZoneId) => {
    if (isFilter) {
      if (selSet.has(zone)) {
        return { fill: SELECTED_FILL, stroke: SELECTED_STROKE, strokeWidth: 1.5 };
      }
      if (hoveredZone === zone) {
        return { fill: HOVER_FILL, stroke: '#334155', strokeWidth: 1.3 };
      }
      return { fill: MUSCLE_IDLE_FILL, stroke: MUSCLE_IDLE_STROKE, strokeWidth: 0.9 };
    }
    if (primSet.has(zone)) {
      return { fill: PRIMARY_FILL, stroke: PRIMARY_STROKE, strokeWidth: 1.3 };
    }
    if (secSet.has(zone)) {
      return { fill: SECONDARY_FILL, stroke: SECONDARY_STROKE, strokeWidth: 1.1 };
    }
    return { fill: MUSCLE_IDLE_FILL, stroke: MUSCLE_IDLE_STROKE, strokeWidth: 0.8 };
  };

  const zoneProps = (zone: BodyZoneId) => {
    const style = getVisual(zone);
    if (!isFilter) {
      return {
        ...style,
        onMouseEnter: () => setHoveredZone(zone),
        onMouseLeave: () => setHoveredZone(null),
        className: 'transition-colors duration-150',
      };
    }
    return {
      ...style,
      role: 'button' as const,
      tabIndex: 0,
      'aria-label': `Filtrar por ${BODY_ZONE_LABELS[zone]}${
        props.zoneCounts?.[zone] !== undefined ? ` (${props.zoneCounts[zone]} ejercicios)` : ''
      }`,
      'aria-pressed': selSet.has(zone),
      onClick: () => props.onToggleZone(zone),
      onKeyDown: (e: React.KeyboardEvent) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          props.onToggleZone(zone);
        }
      },
      onMouseEnter: () => setHoveredZone(zone),
      onMouseLeave: () => setHoveredZone(null),
      className: 'cursor-pointer transition-colors duration-150 outline-none focus:opacity-90',
    };
  };

  const ariaLabel = isFilter
    ? `Selector visual anatómico de músculos. Seleccionados: ${
        props.selectedZones.length > 0
          ? props.selectedZones.map((z) => BODY_ZONE_LABELS[z]).join(', ')
          : 'ninguno'
      }.`
    : `Mapa anatómico de zonas implicadas. Principales: ${
        props.analysis.primaryZones.map((z) => BODY_ZONE_LABELS[z]).join(', ') || 'ninguna'
      }. Secundarias: ${
        props.analysis.secondaryZones.map((z) => BODY_ZONE_LABELS[z]).join(', ') || 'ninguna'
      }.`;

  const activeTooltipZone = hoveredZone;

  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <span className="font-bold text-slate-800">
          {isFilter ? 'Toca un músculo en el cuerpo para filtrar' : 'Anatomía muscular implicada'}
        </span>
        {isFilter ? (
          <span className="text-[10px] font-medium text-emerald-800">
            {activeTooltipZone
              ? `${BODY_ZONE_LABELS[activeTooltipZone]}${
                  props.zoneCounts?.[activeTooltipZone] !== undefined
                    ? ` (${props.zoneCounts[activeTooltipZone]})`
                    : ''
                }`
              : props.selectedZones.length > 0
                ? `${props.selectedZones.length} zona${props.selectedZones.length > 1 ? 's' : ''} activa${props.selectedZones.length > 1 ? 's' : ''}`
                : 'Frontal y Posterior'}
          </span>
        ) : (
          <div className="flex items-center gap-3 text-[10px] font-medium text-slate-600">
            <span className="inline-flex items-center gap-1">
              <span className="inline-block w-2.5 h-2.5 rounded-xs bg-amber-600 border border-amber-900" />
              Principal
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="inline-block w-2.5 h-2.5 rounded-xs bg-sky-400 border border-sky-700" />
              Secundario
            </span>
          </div>
        )}
      </div>

      {/* SVG anatómico detallado (Frontal izquierda x=100, Posterior derecha x=280) */}
      <svg
        viewBox="0 0 380 278"
        className="w-full max-w-[390px] mx-auto h-auto select-none"
        role="img"
        aria-label={ariaLabel}
      >
        <title>{ariaLabel}</title>

        {/* Etiquetas de vista */}
        <text x="100" y="14" textAnchor="middle" fontSize="10" fill="#475569" fontWeight="700" letterSpacing="0.8">
          VISTA FRONTAL
        </text>
        <text x="280" y="14" textAnchor="middle" fontSize="10" fill="#475569" fontWeight="700" letterSpacing="0.8">
          VISTA POSTERIOR
        </text>
        <line x1="190" y1="22" x2="190" y2="266" stroke="#e2e8f0" strokeWidth="1" strokeDasharray="3 3" />

        {/* ===================== VISTA FRONTAL (eje x=100) ===================== */}
        {/* Silueta anatómica base (cabeza, cuello, rodillas, manos, pies) */}
        <g fill="#f1f5f9" stroke="#cbd5e1" strokeWidth="1.1">
          {/* Cabeza y cuello */}
          <path d="M 90 34 C 90 22 110 22 110 34 C 110 43 106 49 100 50 C 94 49 90 43 90 34 Z" />
          <path d="M 94 49 L 94 58 L 106 58 L 106 49 Z" />
          {/* Rodillas frontales */}
          <ellipse cx="86" cy="197" rx="7.5" ry="6.5" />
          <ellipse cx="114" cy="197" rx="7.5" ry="6.5" />
          {/* Pies base */}
          <path d="M 79 253 L 91 253 L 92 264 C 86 266 78 265 76 262 Z" />
          <path d="M 109 253 L 121 253 L 124 262 C 122 265 114 266 108 264 Z" />
        </g>

        {/* Trapecio superior (vista frontal → upper_back_lats) */}
        <g {...zoneProps('upper_back_lats')}>
          <title>Trapecio y espalda alta</title>
          <path d="M 93 56 C 85 59 77 62 72 66 L 86 67 L 94 59 Z" />
          <path d="M 107 56 C 115 59 123 62 128 66 L 114 67 L 106 59 Z" />
          {/* Dorsal lateral asomando en V bajo axila */}
          <path d="M 75 88 L 79 108 L 83 96 L 80 86 Z" />
          <path d="M 125 88 L 121 108 L 117 96 L 120 86 Z" />
        </g>

        {/* Deltoides anteriores/laterales (shoulders) */}
        <g {...zoneProps('shoulders')}>
          <title>Hombros y deltoides</title>
          <path d="M 73 65 C 63 67 59 76 62 87 C 66 86 71 82 74 75 Z" />
          <path d="M 127 65 C 137 67 141 76 138 87 C 134 86 129 82 126 75 Z" />
        </g>

        {/* Pectoral mayor izquierdo y derecho (chest) */}
        <g {...zoneProps('chest')}>
          <title>Pectoral mayor</title>
          <path d="M 99 66 L 75 67 C 74 76 76 85 83 89 C 90 91 96 89 99 85 Z" />
          <path d="M 101 66 L 125 67 C 126 76 124 85 117 89 C 110 91 104 89 101 85 Z" />
        </g>

        {/* Bíceps braquial (biceps) */}
        <g {...zoneProps('biceps')}>
          <title>Bíceps braquial</title>
          <path d="M 62 88 C 57 98 56 108 60 118 L 69 116 C 72 106 72 95 70 86 Z" />
          <path d="M 138 88 C 143 98 144 108 140 118 L 131 116 C 128 106 128 95 130 86 Z" />
        </g>

        {/* Antebrazos, flexores y dedos (fingers_forearms) */}
        <g {...zoneProps('fingers_forearms')}>
          <title>Dedos y antebrazo (flexores/extensores)</title>
          <path d="M 59 119 C 54 130 51 142 52 153 L 58 154 C 63 144 67 132 69 118 Z" />
          <path d="M 51 154 L 46 167 C 46 171 50 173 53 169 L 58 164 L 58 155 Z" />
          <path d="M 141 119 C 146 130 149 142 148 153 L 142 154 C 137 144 133 132 131 118 Z" />
          <path d="M 149 154 L 154 167 C 154 171 150 173 147 169 L 142 164 L 142 155 Z" />
        </g>

        {/* Abdomen (recto abdominal + oblicuos: core_abs) */}
        <g {...zoneProps('core_abs')}>
          <title>Abdomen y oblicuos</title>
          {/* Recto abdominal con segmentos */}
          <path d="M 88 91 L 99 91 L 99 102 L 88 102 Z" />
          <path d="M 101 91 L 112 91 L 112 102 L 101 102 Z" />
          <path d="M 89 104 L 99 104 L 99 115 L 89 115 Z" />
          <path d="M 101 104 L 111 104 L 111 115 L 101 115 Z" />
          <path d="M 90 117 L 99 117 L 99 131 L 93 131 Z" />
          <path d="M 101 117 L 110 117 L 107 131 L 101 131 Z" />
          {/* Oblicuos externos */}
          <path d="M 81 94 L 87 94 L 88 128 L 80 123 C 79 113 79 103 81 94 Z" />
          <path d="M 119 94 L 113 94 L 112 128 L 120 123 C 121 113 121 103 119 94 Z" />
        </g>

        {/* Cadera / Flexores de cadera (glutes_hips) */}
        <g {...zoneProps('glutes_hips')}>
          <title>Cadera y flexores</title>
          <path d="M 79 125 L 89 132 L 84 146 L 74 142 C 74 135 76 129 79 125 Z" />
          <path d="M 121 125 L 111 132 L 116 146 L 126 142 C 126 135 124 129 121 125 Z" />
        </g>

        {/* Aductores internos del muslo (adductors) */}
        <g {...zoneProps('adductors')}>
          <title>Aductores de cadera</title>
          <path d="M 90 138 L 99 144 L 96 184 L 91 180 Z" />
          <path d="M 110 138 L 101 144 L 104 184 L 109 180 Z" />
        </g>

        {/* Cuádriceps (vasto lateral, recto femoral y vasto medial: quads) */}
        <g {...zoneProps('quads')}>
          <title>Cuádriceps</title>
          {/* Pierna izquierda */}
          <path d="M 75 145 C 71 162 73 178 78 190 L 85 189 L 89 144 Z" />
          <path d="M 89 144 L 85 189 L 93 189 L 93 158 Z" />
          {/* Pierna derecha */}
          <path d="M 125 145 C 129 162 127 178 122 190 L 115 189 L 111 144 Z" />
          <path d="M 111 144 L 115 189 L 107 189 L 107 158 Z" />
        </g>

        {/* Tibiales y gemelo anterior / pies (calves_feet) */}
        <g {...zoneProps('calves_feet')}>
          <title>Tibial anterior, gemelos y pies</title>
          <path d="M 79 205 C 76 220 77 236 80 251 L 90 251 C 92 236 93 220 91 205 Z" />
          <path d="M 121 205 C 124 220 123 236 120 251 L 110 251 C 108 236 107 220 109 205 Z" />
        </g>

        {/* ===================== VISTA POSTERIOR (eje x=280) ===================== */}
        {/* Silueta base posterior */}
        <g fill="#f1f5f9" stroke="#cbd5e1" strokeWidth="1.1">
          <path d="M 270 34 C 270 22 290 22 290 34 C 290 43 286 49 280 50 C 274 49 270 43 270 34 Z" />
          <path d="M 274 49 L 274 56 L 286 56 L 286 49 Z" />
          {/* Hueco poplíteo (tras rodillas) */}
          <ellipse cx="266" cy="197" rx="7" ry="5.5" />
          <ellipse cx="294" cy="197" rx="7" ry="5.5" />
          {/* Talones */}
          <path d="M 260 252 L 271 252 L 271 264 L 259 264 Z" />
          <path d="M 289 252 L 300 252 L 301 264 L 289 264 Z" />
        </g>

        {/* Espalda alta, trapecios, romboides y dorsal ancho (upper_back_lats) */}
        <g {...zoneProps('upper_back_lats')}>
          <title>Dorsal ancho, trapecio y romboides</title>
          {/* Trapecio superior/medio/inferior (diamante anatómico) */}
          <path d="M 273 55 L 287 55 L 303 66 L 293 83 L 280 100 L 267 83 L 257 66 Z" />
          {/* Dorsal ancho izquierdo y derecho en V */}
          <path d="M 255 83 L 266 84 L 278 102 L 271 114 L 260 109 C 256 100 254 91 255 83 Z" />
          <path d="M 305 83 L 294 84 L 282 102 L 289 114 L 300 109 C 304 100 306 91 305 83 Z" />
        </g>

        {/* Deltoides posterior + manguito rotador (shoulders) */}
        <g {...zoneProps('shoulders')}>
          <title>Deltoides posterior y manguito rotador</title>
          <path d="M 255 66 C 244 68 240 77 243 87 C 248 86 253 82 256 76 Z" />
          <path d="M 305 66 C 316 68 320 77 317 87 C 312 86 307 82 304 76 Z" />
        </g>

        {/* Tríceps cabeza larga y lateral (triceps) */}
        <g {...zoneProps('triceps')}>
          <title>Tríceps braquial</title>
          <path d="M 242 88 C 237 98 237 109 241 118 L 250 116 C 253 106 253 95 250 86 Z" />
          <path d="M 318 88 C 323 98 323 109 319 118 L 310 116 C 307 106 307 95 310 86 Z" />
        </g>

        {/* Extensores de antebrazo y dedos posteriores (fingers_forearms) */}
        <g {...zoneProps('fingers_forearms')}>
          <title>Extensores de antebrazo y manos</title>
          <path d="M 240 119 C 235 130 232 142 233 153 L 239 154 C 244 144 248 132 250 118 Z" />
          <path d="M 232 154 L 227 167 C 227 171 231 173 234 169 L 239 164 L 239 155 Z" />
          <path d="M 320 119 C 325 130 328 142 327 153 L 321 154 C 316 144 312 132 310 118 Z" />
          <path d="M 328 154 L 333 167 C 333 171 329 173 326 169 L 321 164 L 321 155 Z" />
        </g>

        {/* Zona lumbar y erectores espinales (lower_back) */}
        <g {...zoneProps('lower_back')}>
          <title>Erectores espinales y zona lumbar</title>
          <path d="M 263 111 L 279 104 L 279 128 L 262 126 Z" />
          <path d="M 297 111 L 281 104 L 281 128 L 298 126 Z" />
        </g>

        {/* Glúteo mayor y medio (glutes_hips) */}
        <g {...zoneProps('glutes_hips')}>
          <title>Glúteo mayor y glúteo medio</title>
          <path d="M 260 127 C 254 135 254 148 261 154 C 268 157 276 154 279 148 L 279 129 Z" />
          <path d="M 300 127 C 306 135 306 148 299 154 C 292 157 284 154 281 148 L 281 129 Z" />
        </g>

        {/* Isquiotibiales (bíceps femoral y semitendinoso: hamstrings) */}
        <g {...zoneProps('hamstrings')}>
          <title>Isquiotibiales</title>
          <path d="M 257 154 C 254 168 256 181 260 191 L 273 191 C 276 180 277 167 276 155 Z" />
          <path d="M 303 154 C 306 168 304 181 300 191 L 287 191 C 284 180 283 167 284 155 Z" />
        </g>

        {/* Gemelos (gastrocnemio medial/lateral) y sóleo (calves_feet) */}
        <g {...zoneProps('calves_feet')}>
          <title>Gemelos, sóleo y tendón de Aquiles</title>
          {/* Pierna izquierda posterior */}
          <path d="M 260 203 C 254 214 256 228 262 235 L 265 251 L 270 251 L 272 234 C 276 226 276 213 272 203 Z" />
          {/* Pierna derecha posterior */}
          <path d="M 300 203 C 306 214 304 228 298 235 L 295 251 L 290 251 L 288 234 C 284 226 284 213 288 203 Z" />
        </g>
      </svg>

      {/* En modo filtro: chips accesibles rápidos debajo de la figura para seleccionar con precisión */}
      {isFilter && (
        <div className="flex flex-wrap gap-1 pt-1 border-t border-slate-200/80">
          {ALL_BODY_ZONES.map((z) => {
            const active = selSet.has(z);
            const count = props.zoneCounts?.[z];
            return (
              <button
                key={z}
                type="button"
                onClick={() => props.onToggleZone(z)}
                className={`rounded-full px-2 py-0.5 text-[10px] font-semibold border transition ${
                  active
                    ? 'border-emerald-700 bg-emerald-600 text-white'
                    : 'border-slate-200 bg-white text-slate-700 hover:border-slate-400'
                }`}
              >
                {BODY_ZONE_LABELS[z]}
                {count !== undefined ? ` (${count})` : ''}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
