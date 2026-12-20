import { useEffect, useRef, useState, useMemo, useCallback, type MouseEvent as ReactMouseEvent } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { useModalBackHandler } from '../hooks/useModalBackHandler';

interface YearlyActivityHeatmapProps {
  activities: any[];
  selectedYear: number | string;
  onDayClick: (dateStr: string) => void;
  getActivityColor: (type: string) => string;
  getTranslatedType?: (type: string) => string;
  normalizeActivityType?: (type: string) => string;
  language: string;
}

const GROUP_COLORS = {
  escalar: '#DC143C',         // Rojo Carmesí
  hielo_alpinismo: '#00CCFF', // Azul Celeste/Ice
  esqui: '#0033FF',           // Azul Eléctrico
  bicicleta: '#FF6600',       // Naranja
  otros: '#C29235',           // Ocre / Mostaza
} as const;

type HeatmapGroup = keyof typeof GROUP_COLORS;

const CLIMBING_TYPES = new Set(['deportiva', 'clásica', 'clasica', 'bloque', 'psicobloc', 'multilargo', 'artificial']);
const ICE_ALPINISM_TYPES = new Set(['alpinismo', 'hielo', 'dry tooling', 'mixto']);

const CELL_SIZE = 11;
const CELL_GAP = 3.5;
const CELL_STEP = CELL_SIZE + CELL_GAP;
const TOP_MARGIN = 22;
const LEFT_MARGIN = 32;
const RIGHT_MARGIN = 10;
const BOTTOM_MARGIN = 10;
const SVG_HEIGHT = 7 * CELL_STEP + TOP_MARGIN + BOTTOM_MARGIN;
const SVG_WIDTH = 53 * CELL_STEP + LEFT_MARGIN + RIGHT_MARGIN;
const MS_PER_DAY = 1000 * 60 * 60 * 24;

const MONTHS_BY_LANG: Record<string, readonly string[]> = {
  es: ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'],
  fr: ['Jan', 'Fév', 'Mar', 'Avr', 'Mai', 'Jui', 'Jul', 'Aoû', 'Sep', 'Oct', 'Nov', 'Déc'],
  en: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
};

const DAYS_BY_LANG: Record<string, readonly string[]> = {
  es: ['Lun', '', 'Mié', '', 'Vie', '', 'Dom'],
  fr: ['Lun', '', 'Mer', '', 'Ven', '', 'Dim'],
  en: ['Mon', '', 'Wed', '', 'Fri', '', 'Sun'],
};

const getHeatmapGroup = (type: string): HeatmapGroup => {
  const t = (type || '').toLowerCase().trim();
  if (CLIMBING_TYPES.has(t)) return 'escalar';
  if (ICE_ALPINISM_TYPES.has(t)) return 'hielo_alpinismo';
  if (t.includes('esquí') || t.includes('esqui')) return 'esqui';
  if (t === 'bicicleta' || t.includes('bici')) return 'bicicleta';
  return 'otros';
};

const resolveDayCategory = (dayActivities: any[]): HeatmapGroup | null => {
  if (!dayActivities || dayActivities.length === 0) return null;
  const groups = dayActivities.map(a => getHeatmapGroup(a.type));
  if (groups.includes('escalar')) return 'escalar';
  if (groups.includes('hielo_alpinismo')) return 'hielo_alpinismo';
  if (groups.includes('esqui')) return 'esqui';
  if (groups.includes('bicicleta')) return 'bicicleta';
  return 'otros';
};

const categoryTranslations: Record<HeatmapGroup, Record<string, string>> = {
  escalar: {
    es: 'Escalar',
    en: 'Climbing',
    fr: 'Escalade',
  },
  hielo_alpinismo: {
    es: 'Hielo / Alpinismo',
    en: 'Ice / Alpinism',
    fr: 'Glace / Alpinisme',
  },
  esqui: {
    es: 'Esquí',
    en: 'Skiing',
    fr: 'Ski',
  },
  bicicleta: {
    es: 'Bicicleta',
    en: 'Bicycle',
    fr: 'Vélo',
  },
  otros: {
    es: 'Otros',
    en: 'Others',
    fr: 'Autres',
  },
};

const helperTexts: Record<'desktop' | 'mobile', Record<string, string>> = {
  desktop: {
    es: 'Pasa el cursor para ver detalles, haz clic para ver listado',
    en: 'Hover to see details, click to view activities',
    fr: 'Survolez pour voir les détails, cliquez pour voir les activités',
  },
  mobile: {
    es: 'Toca un día con actividad para ver el listado',
    en: 'Tap an active day to view activities',
    fr: 'Touchez un jour actif pour voir les activités',
  },
};

interface HeatmapCell {
  date: string;
  x: number;
  y: number;
  activities: any[];
  count: number;
  category: HeatmapGroup | null;
}

export default function YearlyActivityHeatmap({
  activities,
  selectedYear,
  onDayClick,
  getActivityColor,
  language,
}: YearlyActivityHeatmapProps) {
  const containerRef = useRef<HTMLDivElement>(null);

  const [isTouch, setIsTouch] = useState(false);
  const [hoveredDate, setHoveredDate] = useState<string | null>(null);
  const [tooltip, setTooltip] = useState<{
    x: number;
    y: number;
    visible: boolean;
    date: string;
    count: number;
    activities: any[];
  } | null>(null);

  // Detect touch device on client mount
  useEffect(() => {
    setIsTouch('ontouchstart' in window || navigator.maxTouchPoints > 0);
  }, []);

  // Handle outside click on mobile to dismiss the tooltip
  useEffect(() => {
    if (!isTouch) return;
    const handleOutsideClick = () => {
      setTooltip(null);
    };
    window.addEventListener('click', handleOutsideClick);
    return () => window.removeEventListener('click', handleOutsideClick);
  }, [isTouch]);

  const [showInfo, setShowInfo] = useState(false);
  const infoRef = useRef<HTMLDivElement>(null);

  // Ensure hardware/gesture back buttons close the legend modal on mobile
  useModalBackHandler(showInfo, () => setShowInfo(false), { id: 'heatmap-info-modal' });

  // Handle outside click to dismiss the info legend popup
  useEffect(() => {
    if (!showInfo) return;
    const handleOutsideClick = (event: MouseEvent) => {
      if (infoRef.current && !infoRef.current.contains(event.target as Node)) {
        setShowInfo(false);
      }
    };
    document.addEventListener('click', handleOutsideClick);
    return () => document.removeEventListener('click', handleOutsideClick);
  }, [showInfo]);

  // Determine which year to draw
  const heatmapYear = useMemo(() => {
    if (selectedYear === 'all') {
      let maxYear = -Infinity;
      for (const a of activities) {
        if (a.status === 'Logged' && a.date) {
          const parsed = new Date(a.date).getFullYear();
          if (!Number.isNaN(parsed) && parsed > maxYear) {
            maxYear = parsed;
          }
        }
      }
      return Number.isFinite(maxYear) ? maxYear : new Date().getFullYear();
    }
    return typeof selectedYear === 'number' ? selectedYear : parseInt(selectedYear, 10);
  }, [selectedYear, activities]);

  // Compute grid geometry (cells + month label positions) once per year/activities/language
  const { cells, monthPositions } = useMemo(() => {
    const startDate = new Date(heatmapYear, 0, 1);
    const endDate = new Date(heatmapYear, 11, 31);
    const startMs = startDate.getTime();
    const startDayOfWeek = (startDate.getDay() + 6) % 7; // Monday = 0, Sunday = 6

    const dateMap: Record<string, any[]> = {};
    for (const a of activities) {
      if (a.status === 'Logged' && a.date) {
        try {
          const dateOnly = typeof a.date === 'string'
            ? a.date.split('T')[0]
            : new Date(a.date).toISOString().split('T')[0];
          if (!dateMap[dateOnly]) {
            dateMap[dateOnly] = [];
          }
          dateMap[dateOnly].push(a);
        } catch {
          // Ignore malformed dates
        }
      }
    }

    const builtCells: HeatmapCell[] = [];
    const current = new Date(startDate);
    current.setHours(12, 0, 0, 0);

    while (current <= endDate) {
      const yearStr = current.getFullYear();
      const monthStr = String(current.getMonth() + 1).padStart(2, '0');
      const dayStr = String(current.getDate()).padStart(2, '0');
      const dStr = `${yearStr}-${monthStr}-${dayStr}`;

      const dayActs = dateMap[dStr] || [];
      const diffInDays = Math.floor((current.getTime() - startMs) / MS_PER_DAY);
      const weekIndex = Math.floor((diffInDays + startDayOfWeek) / 7);
      const dayOfWeek = (current.getDay() + 6) % 7;

      builtCells.push({
        date: dStr,
        x: LEFT_MARGIN + weekIndex * CELL_STEP,
        y: TOP_MARGIN + dayOfWeek * CELL_STEP,
        activities: dayActs,
        count: dayActs.length,
        category: resolveDayCategory(dayActs),
      });

      current.setDate(current.getDate() + 1);
    }

    const monthLabels = MONTHS_BY_LANG[language] || MONTHS_BY_LANG.en;
    const months = [];
    for (let m = 0; m < 12; m++) {
      const firstOfMonth = new Date(heatmapYear, m, 1);
      const diffInDays = Math.floor((firstOfMonth.getTime() - startMs) / MS_PER_DAY);
      const weekIndex = Math.floor((diffInDays + startDayOfWeek) / 7);
      months.push({
        x: LEFT_MARGIN + weekIndex * CELL_STEP,
        label: monthLabels[m],
      });
    }

    return { cells: builtCells, monthPositions: months };
  }, [heatmapYear, activities, language]);

  const dayLabels = DAYS_BY_LANG[language] || DAYS_BY_LANG.en;

  // Native localization formatting (noon anchor prevents UTC midnight date shift)
  const formatHeatmapDate = useCallback((dateStr: string, lang: string) => {
    try {
      const date = new Date(dateStr.includes('T') ? dateStr : `${dateStr}T12:00:00`);
      const locale = lang === 'es' ? 'es-ES' : lang === 'fr' ? 'fr-FR' : 'en-US';
      return new Intl.DateTimeFormat(locale, {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      }).format(date);
    } catch {
      return dateStr;
    }
  }, []);

  const getCellTooltipPos = useCallback((el: SVGRectElement) => {
    const rect = el.getBoundingClientRect();
    const parentRect = containerRef.current?.getBoundingClientRect();
    if (!parentRect) return null;
    return {
      x: rect.left - parentRect.left + rect.width / 2,
      y: rect.top - parentRect.top,
    };
  }, []);

  const handleCellMouseEnter = useCallback((e: ReactMouseEvent<SVGRectElement>, cell: HeatmapCell) => {
    if (isTouch) return;
    const pos = getCellTooltipPos(e.currentTarget);
    if (!pos) return;
    setHoveredDate(cell.date);
    setTooltip({
      x: pos.x,
      y: pos.y,
      visible: true,
      date: cell.date,
      count: cell.count,
      activities: cell.activities,
    });
  }, [isTouch, getCellTooltipPos]);

  const handleCellMouseLeave = useCallback(() => {
    if (isTouch) return;
    setHoveredDate(null);
    setTooltip(null);
  }, [isTouch]);

  const handleCellClick = useCallback((e: ReactMouseEvent<SVGRectElement>, cell: HeatmapCell) => {
    e.stopPropagation();
    if (cell.count === 0) return;

    if (isTouch) {
      if (tooltip && tooltip.visible && tooltip.date === cell.date) {
        onDayClick(cell.date);
        setTooltip(null);
      } else {
        const pos = getCellTooltipPos(e.currentTarget);
        if (!pos) return;
        setTooltip({
          x: pos.x,
          y: pos.y,
          visible: true,
          date: cell.date,
          count: cell.count,
          activities: cell.activities,
        });
      }
    } else {
      onDayClick(cell.date);
    }
  }, [isTouch, tooltip, onDayClick, getCellTooltipPos]);

  const activeText = isTouch
    ? helperTexts.mobile[language] || helperTexts.mobile.en
    : helperTexts.desktop[language] || helperTexts.desktop.en;

  return (
    <div ref={containerRef} className="relative w-full">
      {/* Legend/Info trigger wrapper */}
      <div className="flex justify-end mb-3" ref={infoRef}>
        <div className="relative">
          <button
            onClick={(e) => {
              e.stopPropagation();
              setShowInfo(!showInfo);
            }}
            className="flex items-center gap-1.5 text-xs font-bold text-primary hover:bg-primary/10 px-3 py-2 min-h-[40px] rounded-full transition-colors cursor-pointer"
          >
            <span className="material-symbols-outlined text-[18px]">info</span>
            <span>{language === 'es' ? 'Leyenda' : language === 'fr' ? 'Légende' : 'Legend'}</span>
          </button>

          {/* Interactive pop-up overlay */}
          {showInfo && (
            <div
              className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[100] flex items-center justify-center p-4 sm:absolute sm:inset-auto sm:right-0 sm:mt-2 sm:w-64 sm:bg-surface-container-lowest sm:backdrop-blur-none sm:rounded-3xl sm:shadow-xl sm:border sm:border-outline-variant/10 sm:z-50 sm:p-4 sm:max-h-[70dvh] sm:overflow-y-auto sm:block"
              onClick={(e) => {
                if (e.target === e.currentTarget) {
                  setShowInfo(false);
                }
              }}
            >
              <div
                className="bg-surface-container-lowest rounded-3xl w-full max-w-sm p-5 sm:p-0 sm:bg-transparent sm:rounded-none sm:w-auto border border-outline-variant/10 sm:border-none shadow-2xl sm:shadow-none"
                onClick={e => e.stopPropagation()}
              >
                <div className="flex items-center justify-between pb-3 mb-4 border-b border-outline-variant/10 sm:hidden">
                  <h4 className="text-lg font-black text-primary uppercase tracking-tight">
                    {language === 'es' ? 'Información' : language === 'fr' ? 'Information' : 'Information'}
                  </h4>
                  <button
                    onClick={() => setShowInfo(false)}
                    aria-label="Cerrar"
                    className="w-10 h-10 rounded-full bg-surface-container-high/80 hover:bg-surface-container-highest text-on-surface-variant hover:text-on-surface flex items-center justify-center transition-colors active:scale-95 shrink-0 cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-[20px] leading-none">close</span>
                  </button>
                </div>

                {/* Helper Guidance Text */}
                <div className="text-xs font-medium text-on-surface-variant/80 mb-4 pb-3 border-b border-outline-variant/10 flex items-start gap-2 leading-relaxed">
                  <span className="material-symbols-outlined text-sm text-primary shrink-0 mt-0.5">
                    {isTouch ? 'touch_app' : 'info'}
                  </span>
                  <span>{activeText}</span>
                </div>

                <h4 className="text-xs font-black uppercase tracking-widest text-on-surface-variant mb-2">
                  {language === 'es' ? 'Categorías' : language === 'fr' ? 'Catégories' : 'Categories'}
                </h4>
                <div className="grid grid-cols-1 gap-2.5">
                  {(Object.keys(GROUP_COLORS) as HeatmapGroup[]).map(catKey => {
                    const catColor = GROUP_COLORS[catKey];
                    const label = categoryTranslations[catKey]?.[language] || categoryTranslations[catKey]?.en;
                    return (
                      <div key={catKey} className="flex items-center gap-2">
                        <span
                          className="w-3.5 h-3.5 rounded-full border border-white/10 shrink-0"
                          style={{ backgroundColor: catColor }}
                        />
                        <span className="text-xs font-bold text-on-surface-variant/90">{label}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      <div className="overflow-x-auto select-none pb-2 -mx-4 px-4 sm:mx-0 sm:px-0 scrollbar-none">
        <div className="min-w-[760px] max-w-full">
          <svg
            viewBox={`0 0 ${SVG_WIDTH} ${SVG_HEIGHT}`}
            className="w-full h-auto overflow-visible"
            role="img"
            aria-label={`Heatmap ${heatmapYear}`}
          >
            {/* Day-of-week labels */}
            <g className="day-labels">
              {dayLabels.map((label, i) =>
                label ? (
                  <text
                    key={label}
                    x={LEFT_MARGIN - 8}
                    y={TOP_MARGIN + i * CELL_STEP + CELL_SIZE / 2 + 3.5}
                    textAnchor="end"
                    className="font-sans"
                    style={{
                      fontSize: '9px',
                      fontWeight: 700,
                      fill: 'var(--color-on-surface-variant)',
                      opacity: 0.6,
                    }}
                  >
                    {label}
                  </text>
                ) : null
              )}
            </g>

            {/* Month labels */}
            <g className="month-labels">
              {monthPositions.map((mPos, idx) => (
                <text
                  key={`${mPos.label}-${idx}`}
                  x={mPos.x}
                  y={TOP_MARGIN - 8}
                  className="font-sans uppercase tracking-wider"
                  style={{
                    fontSize: '9px',
                    fontWeight: 800,
                    fill: 'var(--color-on-surface-variant)',
                    opacity: 0.85,
                  }}
                >
                  {mPos.label}
                </text>
              ))}
            </g>

            {/* Activity day cells */}
            <g className="cells">
              {cells.map(cell => {
                const isHovered = hoveredDate === cell.date;
                const fill = cell.category
                  ? GROUP_COLORS[cell.category]
                  : 'var(--color-surface-container)';
                const stroke = isHovered
                  ? (cell.category ? GROUP_COLORS[cell.category] : 'var(--color-primary)')
                  : 'var(--alpine-line)';

                return (
                  <rect
                    key={cell.date}
                    x={cell.x}
                    y={cell.y}
                    width={CELL_SIZE}
                    height={CELL_SIZE}
                    rx={2.5}
                    ry={2.5}
                    className="transition-all duration-150 cursor-pointer"
                    style={{
                      fill,
                      stroke,
                      strokeWidth: isHovered ? '1.5px' : '0.5px',
                    }}
                    onMouseEnter={(e) => handleCellMouseEnter(e, cell)}
                    onMouseLeave={handleCellMouseLeave}
                    onClick={(e) => handleCellClick(e, cell)}
                  />
                );
              })}
            </g>
          </svg>
        </div>
      </div>

      {/* Responsive HTML-based Tooltip */}
      <AnimatePresence>
        {tooltip && tooltip.visible && (
          <motion.div
            initial={{ opacity: 0, y: 10, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.95 }}
            transition={{ duration: 0.12 }}
            className={`absolute z-[150] bg-surface-container-highest border border-outline-variant/30 text-on-surface p-3 rounded-2xl shadow-xl text-xs flex flex-col gap-1 -translate-x-1/2 -translate-y-full mb-3 min-w-[200px] max-w-[280px] ${
              isTouch ? 'pointer-events-auto cursor-pointer select-none active:scale-[0.98] transition-transform' : 'pointer-events-none'
            }`}
            style={{ left: tooltip.x, top: tooltip.y }}
            onClick={(e) => {
              if (isTouch && tooltip) {
                e.stopPropagation();
                onDayClick(tooltip.date);
                setTooltip(null);
              }
            }}
          >
            <div className="font-extrabold text-[10px] text-primary uppercase tracking-widest border-b border-white/5 pb-1.5 mb-1.5">
              {formatHeatmapDate(tooltip.date, language)}
            </div>
            <div className="font-bold flex items-center justify-between text-on-surface">
              <span>{language === 'es' ? 'Actividades registrada:' : language === 'fr' ? 'Activités enregistrées :' : 'Activities logged:'}</span>
              <span className="text-primary font-black bg-surface-container-high px-2 py-0.5 rounded-lg">{tooltip.count}</span>
            </div>
            {tooltip.activities && tooltip.activities.length > 0 && (
              <div className="mt-2 flex flex-col gap-1.5 pt-1.5 border-t border-white/5">
                {tooltip.activities.slice(0, 3).map((a: any, i: number) => (
                  <div key={i} className="flex items-center gap-2 truncate text-[11px] text-on-surface-variant font-medium">
                    <span
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{ backgroundColor: getActivityColor(a.type) }}
                    />
                    <span className="truncate flex-1">{a.name}</span>
                    {a.technical?.grade && (
                      <span className="text-[9px] font-bold px-1.5 py-0.2 bg-surface-container rounded-md shrink-0">
                        {a.technical.grade}
                      </span>
                    )}
                  </div>
                ))}
                {tooltip.activities.length > 3 && (
                  <div className="text-[9px] text-on-surface-variant/60 italic pl-4">
                    + {tooltip.activities.length - 3} {language === 'es' ? 'más' : 'more'}
                  </div>
                )}
              </div>
            )}
            {tooltip.count > 0 && (
              <div className="text-[10px] text-primary/90 font-extrabold mt-2 pt-2 border-t border-white/5 text-center flex items-center justify-center gap-1.5">
                <span className="material-symbols-outlined text-[13px] shrink-0">touch_app</span>
                <span>
                  {isTouch
                    ? (language === 'es' ? 'Toca de nuevo para abrir' : language === 'fr' ? 'Toucher à nouveau pour ouvrir' : 'Tap again to open')
                    : (language === 'es' ? 'Haz clic para ver actividades' : language === 'fr' ? 'Cliquer pour voir les activités' : 'Click to view activities')
                  }
                </span>
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
