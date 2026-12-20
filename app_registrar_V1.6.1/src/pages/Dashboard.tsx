import { useState, useEffect, useLayoutEffect, useRef, useMemo, useCallback, memo } from 'react';
import { motion } from 'motion/react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { format, parseISO, startOfMonth, endOfMonth, eachDayOfInterval, getDay, isToday, isSameDay, subMonths, addMonths } from 'date-fns';
import { ImpactStyle } from '@capacitor/haptics';
import { triggerImpact, triggerSelection } from '../utils/haptics';
import { useModalBackHandler } from '../hooks/useModalBackHandler';
import { ACTIVITY_COLORS as DEFAULT_COLORS, shouldDisplayGrade, isValidSent } from '../constants/activityTypes';
import { 
  normalizeActivityType, 
  getActivityColor as getCol, 
  getTranslatedType as getTrans, 
  normalizeSearchString, 
  activityMatchesSearch, 
  resolveActivityType, 
  resolveActivityGrade, 
  resolveActivitySent,
  getActivityIsoDate,
  extractCompanionsFromActivities,
  extractZonesFromActivities,
  extractYearsFromActivities,
  isClimbingOrVerticalType
} from '../utils/activityUtils';
import { ClimbingStyleIconBadges } from '../components/ClimbingStyleBadges';
import { COMPLETED_ACTIVITY_PLACEHOLDER, PLANNED_ACTIVITY_PLACEHOLDER } from '../constants/images';
import LocationDisplay from '../components/LocationDisplay';
import { SafeImage } from '../components/SafeImage';
import { useActivities } from '../contexts/ActivitiesContext';
import { useLanguage } from '../contexts/LanguageContext';
import { writeBatch, doc } from 'firebase/firestore';
import { db } from '../firebase';
import { groupMatadas } from "../utils/matadaUtils";
import { ActivityListSkeleton } from '../components/Skeletons';

interface DashboardCardCarouselProps {
  imageUrl?: string;
  croquisUrl?: string;
  activityName: string;
  placeholderImage: string;
}

export const DashboardCardCarousel = memo(function DashboardCardCarousel({
  imageUrl,
  croquisUrl,
  activityName,
  placeholderImage
}: DashboardCardCarouselProps) {
  const slides = useMemo(() => {
    const list: { url: string; type: 'photo' | 'croquis' }[] = [];
    if (imageUrl) {
      list.push({ url: imageUrl, type: 'photo' });
    }
    if (croquisUrl) {
      list.push({ url: croquisUrl, type: 'croquis' });
    }
    return list;
  }, [imageUrl, croquisUrl]);

  const [activeIndex, setActiveIndex] = useState(0);
  const isDraggingRef = useRef(false);
  const [width, setWidth] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!containerRef.current || slides.length <= 1) return;
    const resizeObserver = new ResizeObserver((entries) => {
      for (let entry of entries) {
        setWidth(entry.contentRect.width);
      }
    });
    resizeObserver.observe(containerRef.current);
    return () => resizeObserver.disconnect();
  }, [slides.length]);

  if (slides.length === 0) {
    return (
      <img 
        src={placeholderImage} 
        alt="Placeholder" 
        className="w-full h-full object-cover opacity-80 group-hover:scale-105 transition-transform duration-[350ms]" 
        referrerPolicy="no-referrer" 
        loading="lazy" 
      />
    );
  }

  if (slides.length === 1) {
    const slide = slides[0];
    const isPhoto = slide.type === 'photo';
    if (isPhoto) {
      return (
        <SafeImage
          src={slide.url}
          alt={activityName}
          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-[350ms]"
          transformations="w_1200,q_auto:good,f_auto"
        />
      );
    }
    
    return (
      <SafeImage 
        src={slide.url} 
        alt={activityName} 
        className="w-full h-full object-contain p-2 bg-surface-container-lowest group-hover:scale-105 transition-transform duration-[350ms]"
        disableOptimization={true}
      />
    );
  }

  return (
    <div ref={containerRef} className="relative w-full h-full select-none overflow-hidden">
      <motion.div
        className="flex h-full w-full cursor-grab active:cursor-grabbing"
        drag={slides.length > 1 ? "x" : false}
        dragConstraints={{ left: -((slides.length - 1) * width), right: 0 }}
        dragElastic={0.25}
        animate={{ x: -activeIndex * width }}
        transition={{ type: "spring", stiffness: 280, damping: 28 }}
        onDragStart={() => {
          isDraggingRef.current = true;
        }}
        onDragEnd={(e, info) => {
          const threshold = 40;
          const velocity = info.velocity.x;
          if (info.offset.x < -threshold || velocity < -200) {
            setActiveIndex(prev => Math.min(slides.length - 1, prev + 1));
          } else if (info.offset.x > threshold || velocity > 200) {
            setActiveIndex(prev => Math.max(0, prev - 1));
          }
          setTimeout(() => {
            isDraggingRef.current = false;
          }, 100);
        }}
      >
        {slides.map((slide, index) => (
          <div
            key={index}
            className="w-full h-full shrink-0 select-none flex items-center justify-center relative overflow-hidden"
            onClick={(e) => {
              if (isDraggingRef.current) {
                e.preventDefault();
                e.stopPropagation();
              }
            }}
          >
            {slide.type === 'photo' ? (
              <SafeImage
                src={slide.url}
                alt={`${activityName} - Slide ${index + 1}`}
                className="w-full h-full object-cover pointer-events-none select-none group-hover:scale-105 transition-transform duration-[350ms]"
                transformations="w_1200,q_auto:good,f_auto"
              />
            ) : (
              <SafeImage
                src={slide.url}
                alt={`${activityName} - Slide ${index + 1}`}
                className="w-full h-full object-contain p-4 bg-surface-container-lowest pointer-events-none select-none group-hover:scale-105 transition-transform duration-[350ms]"
                disableOptimization={true}
              />
            )}
          </div>
        ))}
      </motion.div>

      {/* Dots Indicator */}
      <div className="absolute bottom-2 left-1/2 -translate-x-1/2 z-10 flex gap-1 bg-black/30 backdrop-blur-md px-2 py-1 rounded-full">
        {slides.map((_, i) => (
          <button
            key={i}
            type="button"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              setActiveIndex(i);
            }}
            className={`w-1.5 h-1.5 rounded-full transition-all duration-200 ${i === activeIndex ? 'bg-white scale-110' : 'bg-white/45'}`}
          />
        ))}
      </div>
    </div>
  );
});

const getLocalizedMonth = (date: Date, lang: string) => {
  const locale = lang === 'es' ? 'es-ES' : lang === 'fr' ? 'fr-FR' : 'en-US';
  const monthName = new Intl.DateTimeFormat(locale, { month: 'long' }).format(date);
  const year = date.getFullYear();
  return monthName.charAt(0).toUpperCase() + monthName.slice(1) + ' ' + year;
};

export default function Dashboard() {
  const { activities: allActivities, settings, loading } = useActivities();
  const { t, language } = useLanguage();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  
  const [isCreatingMatada, setIsCreatingMatada] = useState(false);
  const [selectedForMatada, setSelectedForMatada] = useState<string[]>([]);
  const [newMatadaName, setNewMatadaName] = useState('');
  const [matadaNameError, setMatadaNameError] = useState<string | null>(null);
  const [editingMatada, setEditingMatada] = useState(false);
  const [tempMatadaName, setTempMatadaName] = useState('');
  
  const activities = useMemo(() => {
    return allActivities.filter(a => a.status === 'Logged').sort((a, b) => {
      if (!a.date || !b.date) return 0;
      const dateCompare = b.date.localeCompare(a.date);
      if (dateCompare !== 0) return dateCompare;
      const aCreated = a.createdAt || '';
      const bCreated = b.createdAt || '';
      return bCreated.localeCompare(aCreated);
    });
  }, [allActivities]);

  const [enabledDefaultTypes, setEnabledDefaultTypes] = useState<string[]>(DEFAULT_COLORS ? Object.keys(DEFAULT_COLORS) : []);
  const [customTypes, setCustomTypes] = useState<{ id: string, name: string, color: string }[]>([]);
  const [showLegend, setShowLegend] = useState(false);
  const [currentMonth, setCurrentMonth] = useState(() => {
    const d = searchParams.get('date');
    if (d) {
      const parsed = parseISO(d);
      if (!isNaN(parsed.getTime())) return parsed;
    }
    const saved = sessionStorage.getItem('dashboard-selected-month');
    if (saved) {
      const parsed = parseISO(saved);
      if (!isNaN(parsed.getTime())) return parsed;
    }
    return new Date();
  });

  useEffect(() => {
    sessionStorage.setItem('dashboard-selected-month', currentMonth.toISOString());
  }, [currentMonth]);
  const [visibleCount, setVisibleCount] = useState(() => {
    const saved = sessionStorage.getItem('dashboard-visible-count');
    return saved ? parseInt(saved, 10) : 20;
  });
  const [selectedDay, setSelectedDay] = useState<Date | null>(() => {
    const d = searchParams.get('date');
    if (d) {
      const parsed = parseISO(d);
      if (!isNaN(parsed.getTime())) return parsed;
    }
    return null;
  });
  const [searchQuery, setSearchQuery] = useState(() => sessionStorage.getItem('dash-searchQuery') || '');

  // Combined Filters state
  const [filterPartner, setFilterPartner] = useState(() => sessionStorage.getItem('dash-filterPartner') || '');
  const [filterZone, setFilterZone] = useState(() => sessionStorage.getItem('dash-filterZone') || '');
  const [filterDateFrom, setFilterDateFrom] = useState(() => sessionStorage.getItem('dash-dateFrom') || '');
  const [filterDateTo, setFilterDateTo] = useState(() => sessionStorage.getItem('dash-dateTo') || '');
  const [filterYear, setFilterYear] = useState<string>(() => sessionStorage.getItem('dash-filterYear') || '');
  const [showFilters, setShowFilters] = useState(false);

  useEffect(() => {
    sessionStorage.setItem('dash-filterPartner', filterPartner);
  }, [filterPartner]);

  useEffect(() => {
    sessionStorage.setItem('dash-filterZone', filterZone);
  }, [filterZone]);

  useEffect(() => {
    sessionStorage.setItem('dash-dateFrom', filterDateFrom);
  }, [filterDateFrom]);

  useEffect(() => {
    sessionStorage.setItem('dash-dateTo', filterDateTo);
  }, [filterDateTo]);

  useEffect(() => {
    sessionStorage.setItem('dash-filterYear', filterYear);
  }, [filterYear]);

  const activeFiltersCount = useMemo(() => {
    let count = 0;
    if (filterPartner) count++;
    if (filterZone) count++;
    if (filterDateFrom || filterDateTo) count++;
    if (filterYear) count++;
    return count;
  }, [filterPartner, filterZone, filterDateFrom, filterDateTo, filterYear]);

  const applyQuickTimePreset = useCallback((preset: 'all' | 'thisYear' | 'thisMonth' | 'last30Days') => {
    const today = new Date();
    const todayStr = format(today, 'yyyy-MM-dd');
    if (preset === 'all') {
      setFilterYear('');
      setFilterDateFrom('');
      setFilterDateTo('');
      sessionStorage.removeItem('dash-filterYear');
      sessionStorage.removeItem('dash-dateFrom');
      sessionStorage.removeItem('dash-dateTo');
    } else if (preset === 'thisYear') {
      const yr = today.getFullYear().toString();
      setFilterYear(yr);
      setFilterDateFrom(`${yr}-01-01`);
      setFilterDateTo(`${yr}-12-31`);
    } else if (preset === 'thisMonth') {
      setFilterYear('');
      const start = format(startOfMonth(today), 'yyyy-MM-dd');
      const end = format(endOfMonth(today), 'yyyy-MM-dd');
      setFilterDateFrom(start);
      setFilterDateTo(end);
    } else if (preset === 'last30Days') {
      setFilterYear('');
      const past30 = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 30);
      setFilterDateFrom(format(past30, 'yyyy-MM-dd'));
      setFilterDateTo(todayStr);
    }
  }, []);

  const activeTimePreset = useMemo<'all' | 'thisYear' | 'thisMonth' | 'last30Days' | null>(() => {
    const today = new Date();
    const todayStr = format(today, 'yyyy-MM-dd');
    const yr = today.getFullYear().toString();
    const startM = format(startOfMonth(today), 'yyyy-MM-dd');
    const endM = format(endOfMonth(today), 'yyyy-MM-dd');
    const past30Str = format(new Date(today.getFullYear(), today.getMonth(), today.getDate() - 30), 'yyyy-MM-dd');

    if (!filterYear && !filterDateFrom && !filterDateTo) return 'all';
    if (filterYear === yr && filterDateFrom === `${yr}-01-01` && filterDateTo === `${yr}-12-31`) return 'thisYear';
    if (!filterYear && filterDateFrom === startM && filterDateTo === endM) return 'thisMonth';
    if (!filterYear && filterDateFrom === past30Str && filterDateTo === todayStr) return 'last30Days';
    return null;
  }, [filterYear, filterDateFrom, filterDateTo]);

  const handleClearFilters = useCallback(() => {
    setFilterPartner('');
    setFilterZone('');
    setFilterDateFrom('');
    setFilterDateTo('');
    setFilterYear('');
    sessionStorage.removeItem('dash-filterPartner');
    sessionStorage.removeItem('dash-filterZone');
    sessionStorage.removeItem('dash-dateFrom');
    sessionStorage.removeItem('dash-dateTo');
    sessionStorage.removeItem('dash-filterYear');
  }, []);

  const handleSelectYear = useCallback((yr: string) => {
    if (filterYear === yr) {
      setFilterYear('');
      setFilterDateFrom('');
      setFilterDateTo('');
    } else {
      setFilterYear(yr);
      setFilterDateFrom(`${yr}-01-01`);
      setFilterDateTo(`${yr}-12-31`);
    }
  }, [filterYear]);

  const sentinelRef = useRef<HTMLDivElement>(null);


  useEffect(() => {
    sessionStorage.setItem('dash-searchQuery', searchQuery);
  }, [searchQuery]);

  // Sync URL search parameters to selectedDay state
  useEffect(() => {
    const d = searchParams.get('date');
    if (d) {
      const parsed = parseISO(d);
      if (!isNaN(parsed.getTime())) {
        if (!selectedDay || !isSameDay(selectedDay, parsed)) {
          setSelectedDay(parsed);
        }
        return;
      }
    }
    if (selectedDay !== null) {
      setSelectedDay(null);
    }
  }, [searchParams]);

  // Sync selectedDay state to URL search parameters
  useEffect(() => {
    if (selectedDay !== null) {
      const formattedDate = format(selectedDay, 'yyyy-MM-dd');
      if (searchParams.get('date') !== formattedDate) {
        setSearchParams({ date: formattedDate }, { replace: !!searchParams.get('date') });
      }
    } else {
      setIsCreatingMatada(false);
      setSelectedForMatada([]);
      setNewMatadaName('');
      setEditingMatada(false);
      setTempMatadaName('');
      if (searchParams.get('date')) {
        const returnTo = searchParams.get('returnTo');
        if (returnTo) {
          navigate(returnTo, { replace: true });
        } else {
          setSearchParams({}, { replace: true });
        }
      }
    }
  }, [selectedDay, searchParams, setSearchParams, navigate]);

  const saveMatada = async () => {
    if (selectedForMatada.length < 1) return;
    const finalName = newMatadaName.trim();
    if (!finalName) {
      setMatadaNameError(t('matadaNameAlert'));
      return;
    }
    setMatadaNameError(null);
    try {
      sessionStorage.setItem('user-initiated-write', 'true');
      window.dispatchEvent(new CustomEvent('user-initiated-write'));
      const batch = writeBatch(db);
      selectedForMatada.forEach(id => {
        batch.update(doc(db, 'activities', id), { 
          isMatada: true,
          matadaName: finalName,
          updatedAt: new Date().toISOString()
        });
      });
      await batch.commit();
      setIsCreatingMatada(false);
      setSelectedForMatada([]);
      setNewMatadaName('');
      setMatadaNameError(null);
    } catch (error) {
      console.error('Error saving matada', error);
    }
  };

  const updateExistingMatadaName = async (dayActivities: any[]) => {
    try {
      sessionStorage.setItem('user-initiated-write', 'true');
      window.dispatchEvent(new CustomEvent('user-initiated-write'));
      const batch = writeBatch(db);
      const newName = tempMatadaName.trim();
      dayActivities.forEach(a => {
        if (a.isMatada) {
          batch.update(doc(db, 'activities', a.id), {
            matadaName: newName || null,
            isMatada: newName ? true : false,
            updatedAt: new Date().toISOString()
          });
        }
      });
      await batch.commit();
      setEditingMatada(false);
    } catch (error) {
      console.error('Error updating existing matada name', error);
    }
  };

  const legendRef = useRef<HTMLDivElement>(null);
  const modalRef = useRef<HTMLDivElement>(null);

  // Guarantee mobile back gesture/button closes modals first without navigating away
  useModalBackHandler(selectedDay !== null, () => setSelectedDay(null), { id: 'dashboard-day-modal', dialogRef: modalRef, skipHistoryPush: true });
  useModalBackHandler(showLegend, () => setShowLegend(false), { id: 'dashboard-legend-modal' });

  useEffect(() => {
    if (settings) {
      if (settings.enabledDefaultTypes) {
        const normalized = Array.from(new Set((settings.enabledDefaultTypes as string[]).map(t => normalizeActivityType(t))));
        setEnabledDefaultTypes(normalized);
      }
      if (settings.customTypes) {
        const normalized = (settings.customTypes as any[]).map(ct => ({
          ...ct,
          name: normalizeActivityType(ct.name)
        }));
        setCustomTypes(normalized);
      }
    }
  }, [settings]);

  useLayoutEffect(() => {
    if (activities.length > 0) {
      const scrollPos = sessionStorage.getItem('dashboard-scroll');
      if (scrollPos) {
        window.scrollTo({
          top: parseInt(scrollPos, 10),
          behavior: 'instant'
        });
        sessionStorage.removeItem('dashboard-scroll');
        sessionStorage.removeItem('dashboard-visible-count');
      }
    }
  }, [activities.length]);

  const handleActivityClick = useCallback(() => {
    triggerImpact(ImpactStyle.Light);
    sessionStorage.setItem('dashboard-scroll', window.scrollY.toString());
    sessionStorage.setItem('dashboard-visible-count', visibleCount.toString());
  }, [visibleCount]);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (legendRef.current && !legendRef.current.contains(event.target as Node)) {
        setShowLegend(false);
      }
      if (modalRef.current && !modalRef.current.contains(event.target as Node)) {
        setSelectedDay(null);
      }
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key !== 'Escape') return;
      if (showLegend) {
        setShowLegend(false);
      } else if (isCreatingMatada) {
        setIsCreatingMatada(false);
      } else if (selectedDay !== null) {
        setSelectedDay(null);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [showLegend, isCreatingMatada, selectedDay]);

  const getActivityColor = useCallback((type: string) => {
    return getCol(type, customTypes, settings?.customColors || {});
  }, [customTypes, settings?.customColors]);

  const getTranslatedType = useCallback((type: string) => {
    return getTrans(type, t, customTypes);
  }, [customTypes, t]);

  // Calendar logic
  const monthStart = startOfMonth(currentMonth);
  const monthEnd = endOfMonth(monthStart);
  const startDate = monthStart;
  const endDate = monthEnd;
  const daysInMonth = eachDayOfInterval({ start: startDate, end: endDate });
  const startDayOfWeek = (getDay(monthStart) + 6) % 7; // 0 is Monday

  // Generate blank days for the start of the month
  const blanks = Array.from({ length: startDayOfWeek }, (_, i) => i);

  const prevMonth = useCallback(() => setCurrentMonth(subMonths(currentMonth, 1)), [currentMonth]);
  const nextMonth = useCallback(() => setCurrentMonth(addMonths(currentMonth, 1)), [currentMonth]);

  const getDateObject = useCallback((dateVal: any) => {
    if (!dateVal) return null;
    if (typeof dateVal === 'string') {
      if (dateVal.length === 10 && dateVal.includes('-')) {
        const parts = dateVal.split('-');
        if (parts.length === 3) {
          const y = parseInt(parts[0], 10);
          const m = parseInt(parts[1], 10) - 1;
          const d = parseInt(parts[2], 10);
          if (!isNaN(y) && !isNaN(m) && !isNaN(d)) {
            return new Date(y, m, d);
          }
        }
      }
      return parseISO(dateVal);
    }
    if (typeof dateVal.toDate === 'function') return dateVal.toDate();
    return new Date(dateVal);
  }, []);

  const enabledTypesSet = useMemo(() => {
    const set = new Set<string>(enabledDefaultTypes);
    customTypes.forEach(ct => {
      if (ct?.name) set.add(ct.name);
    });
    return set;
  }, [enabledDefaultTypes, customTypes]);

  // Group activities of current month by date string (YYYY-MM-DD) for O(1) calendar lookups
  const activitiesByDateMap = useMemo(() => {
    const map: Record<string, typeof activities> = {};
    activities.forEach(a => {
      if (!a.date) return;
      const aDate = getDateObject(a.date);
      if (!aDate) return;
      
      const effType = resolveActivityType(a, customTypes);
      const normType = normalizeActivityType(effType, customTypes);
      const isTypeEnabled = enabledTypesSet.has(a.type) || enabledTypesSet.has(effType) || enabledTypesSet.has(normType) || enabledTypesSet.has('Other');
      if (!isTypeEnabled) return;
      const dateStr = format(aDate, 'yyyy-MM-dd');
      if (!map[dateStr]) map[dateStr] = [];
      map[dateStr].push(a);
      // Handle multi-day activities (fill all dates between start and end date)
      if (a.endDate) {
        const eDate = getDateObject(a.endDate);
        if (eDate) {
          let current = new Date(aDate.getFullYear(), aDate.getMonth(), aDate.getDate() + 1);
          const end = new Date(eDate.getFullYear(), eDate.getMonth(), eDate.getDate());
          while (current <= end) {
            const currentStr = format(current, 'yyyy-MM-dd');
            if (!map[currentStr]) map[currentStr] = [];
            if (!map[currentStr].some(x => x.id === a.id)) {
              map[currentStr].push(a);
            }
            current.setDate(current.getDate() + 1);
          }
        }
      }
    });

    // Explicitly sort activities of each day by createdAt ascending (order of addition)
    Object.keys(map).forEach(dateStr => {
      map[dateStr].sort((a, b) => {
        const aCreated = a.createdAt || '';
        const bCreated = b.createdAt || '';
        return aCreated.localeCompare(bCreated);
      });
    });

    return map;
  }, [activities, customTypes, enabledTypesSet, getDateObject]);

  const getActivitiesForDay = useCallback((day: Date) => {
    const dateStr = format(day, 'yyyy-MM-dd');
    return activitiesByDateMap[dateStr] || [];
  }, [activitiesByDateMap]);

  const selectedDayActivities = selectedDay ? getActivitiesForDay(selectedDay) : undefined;
  const selectedDayHasMatada = selectedDayActivities?.some(activity => activity.isMatada) ?? false;
  const allMatadaEvents = useMemo(
    () => selectedDayHasMatada ? groupMatadas(activities) : [],
    [activities, selectedDayHasMatada],
  );
  const selectedMatadaEvent = useMemo(() => {
    if (!selectedDayActivities || allMatadaEvents.length === 0) return undefined;
    const activityIds = new Set(selectedDayActivities.map(activity => activity.id));
    return allMatadaEvents.find(event => event.acts.some(activity => activityIds.has(activity.id)));
  }, [allMatadaEvents, selectedDayActivities]);

  const activityTypes = useMemo(() => {
    return [...enabledDefaultTypes, ...customTypes.map(ct => ct.name)].sort((a, b) => {
      if (a === 'Other') return 1;
      if (b === 'Other') return -1;
      return getTranslatedType(a).localeCompare(getTranslatedType(b));
    });
  }, [enabledDefaultTypes, customTypes, getTranslatedType]);

  const PLACEHOLDER_IMAGE = COMPLETED_ACTIVITY_PLACEHOLDER;
  const CALENDAR_PLACEHOLDER_IMAGE = PLANNED_ACTIVITY_PLACEHOLDER;

  // Extract companions, zones and years for combined filter selectors
  const availablePartners = useMemo(() => extractCompanionsFromActivities(activities), [activities]);
  const availableZones = useMemo(() => extractZonesFromActivities(activities), [activities]);
  const availableYears = useMemo(() => extractYearsFromActivities(activities), [activities]);

  const filteredActivities = useMemo(() => {
    let result = activities.filter(a => {
      const effType = resolveActivityType(a, customTypes);
      const normType = normalizeActivityType(effType, customTypes);
      return enabledTypesSet.has(a.type) || enabledTypesSet.has(effType) || enabledTypesSet.has(normType) || enabledTypesSet.has('Other');
    });

    // 1. Filter by companion / partner
    if (filterPartner) {
      const pNorm = normalizeSearchString(filterPartner);
      result = result.filter(a => {
        const partnersStr = [a.partners, a.ropePartners].filter(Boolean).join(' ');
        return normalizeSearchString(partnersStr).includes(pNorm);
      });
    }

    // 2. Filter by zone / location / crag
    if (filterZone) {
      const zNorm = normalizeSearchString(filterZone);
      result = result.filter(a => {
        const locParts: string[] = [];
        if (typeof a.location === 'string') locParts.push(a.location);
        else if (a.location && typeof a.location === 'object') {
          Object.values(a.location).forEach(v => typeof v === 'string' && locParts.push(v));
        }
        if (a.sector) locParts.push(a.sector);
        if (a.area) locParts.push(a.area);
        if (a.range) locParts.push(a.range);
        if (a.town) locParts.push(a.town);
        return normalizeSearchString(locParts.join(' ')).includes(zNorm);
      });
    }

    // 3. Filter by date range (from / to)
    if (filterDateFrom || filterDateTo) {
      result = result.filter(a => {
        const actDate = getActivityIsoDate(a);
        if (!actDate) return false;
        if (filterDateFrom && actDate < filterDateFrom) return false;
        if (filterDateTo && actDate > filterDateTo) return false;
        return true;
      });
    }
    
    // 4. Global search query (supports combined queries e.g. "Chamonix con David en 2024")
    if (searchQuery.trim()) {
      result = result.filter(a => activityMatchesSearch(a, searchQuery));
    }
    
    return result;
  }, [activities, enabledTypesSet, filterPartner, filterZone, filterDateFrom, filterDateTo, searchQuery, customTypes]);

  // Reset visibleCount when any filter or query changes
  useEffect(() => {
    setVisibleCount(24);
  }, [searchQuery, filterPartner, filterZone, filterDateFrom, filterDateTo, filterYear, enabledTypesSet]);

  // Infinite scroll observer for virtualized list performance on mobile
  useEffect(() => {
    if (visibleCount >= filteredActivities.length) return;
    const sentinel = sentinelRef.current;
    if (!sentinel) return;

    const observer = new IntersectionObserver((entries) => {
      if (entries[0].isIntersecting) {
        setVisibleCount(prev => Math.min(prev + 24, filteredActivities.length));
      }
    }, {
      root: null,
      rootMargin: '600px', // Prefetch next batch smoothly before user hits the bottom
      threshold: 0.05
    });

    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [visibleCount, filteredActivities.length]);

  const visibleActivities = useMemo(() => {
    return filteredActivities.slice(0, visibleCount);
  }, [filteredActivities, visibleCount]);



  return (
    <div className="pb-12">

      <section className="alpine-page-heading mobile-page-heading">
        <h1 className="screen-title text-on-surface">{t('yourAscents')}</h1>
      </section>

      <section className="alpine-panel journal-calendar mb-6">
        <div className="flex items-center justify-between gap-2 mb-3">
          <div className="flex items-center justify-between flex-1 min-w-0 sm:flex-none sm:w-[320px] gap-1.5">
            <h3 className="text-lg sm:text-2xl font-bold text-on-surface capitalize truncate pr-1 select-none">
              {getLocalizedMonth(currentMonth, language)}
            </h3>
            <div className="flex items-center gap-0.5 bg-surface-container-low border border-outline-variant/30 rounded-xl p-0.5 shrink-0">
              <button 
                onClick={() => {
                  triggerImpact('light');
                  prevMonth();
                }} 
                aria-label={language === 'es' ? 'Mes anterior' : 'Previous month'}
                className="p-2 min-w-[44px] min-h-[44px] hover:bg-primary/10 active:scale-95 rounded-full transition-all flex items-center justify-center text-primary hover:text-primary-dark focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none"
                title={language === 'es' ? 'Mes anterior' : 'Previous month'}
              >
                <span className="material-symbols-outlined text-xl font-bold">chevron_left</span>
              </button>
              <button 
                onClick={() => {
                  triggerImpact('light');
                  nextMonth();
                }} 
                aria-label={language === 'es' ? 'Mes siguiente' : 'Next month'}
                className="p-2 min-w-[44px] min-h-[44px] hover:bg-primary/10 active:scale-95 rounded-full transition-all flex items-center justify-center text-primary hover:text-primary-dark focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none"
                title={language === 'es' ? 'Mes siguiente' : 'Next month'}
              >
                <span className="material-symbols-outlined text-xl font-bold">chevron_right</span>
              </button>
            </div>
          </div>
          <div className="flex items-center shrink-0">
            <div className="relative" ref={legendRef}>
              <button 
                type="button"
                aria-expanded={showLegend}
                aria-label={t('legend')}
                title={t('legend')}
                onClick={() => setShowLegend(!showLegend)}
                className="flex items-center justify-center gap-1 text-[11px] font-semibold text-on-surface-variant hover:text-primary hover:bg-primary/10 w-8 h-8 sm:w-auto sm:h-auto sm:px-2 sm:py-1 rounded-full transition-colors"
              >
                <span className="material-symbols-outlined text-[15px]">info</span>
                <span className="hidden sm:inline">{t('legend')}</span>
              </button>
              {showLegend && (
                <div 
                  className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[100] flex items-center justify-center p-4 sm:absolute sm:inset-auto sm:right-0 sm:mt-2 sm:w-64 sm:bg-surface-container-lowest sm:backdrop-blur-none sm:rounded-3xl sm:shadow-xl sm:border sm:border-outline-variant/10 sm:z-50 sm:p-4 sm:max-h-[70dvh] sm:overflow-y-auto sm:block pointer-events-auto"
                  onClick={(e) => {
                    if (e.target === e.currentTarget) {
                      setShowLegend(false);
                    }
                  }}
                >
                  <div 
                    onClick={(e) => e.stopPropagation()}
                    className="bg-surface-container-lowest rounded-3xl w-full max-w-sm p-5 sm:p-0 sm:bg-transparent sm:rounded-none sm:w-auto border border-outline-variant/10 sm:border-none shadow-2xl sm:shadow-none"
                  >
                    <div className="flex items-center justify-between pb-3 mb-4 border-b border-outline-variant/10 sm:hidden">
                      <h4 className="text-lg font-black text-primary uppercase tracking-tight">{t('activityTypes')}</h4>
                      <button onClick={() => setShowLegend(false)} aria-label="Cerrar" className="w-10 h-10 rounded-full bg-surface-container-high/80 hover:bg-surface-container-highest text-on-surface-variant hover:text-on-surface flex items-center justify-center transition-colors active:scale-95 shrink-0 cursor-pointer">
                        <span className="material-symbols-outlined text-[20px] leading-none">close</span>
                      </button>
                    </div>
                    <h4 className="hidden sm:block text-xs font-black uppercase tracking-widest text-on-surface-variant mb-3 border-b border-outline-variant/10 pb-2">{t('activityTypes')}</h4>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-y-3 sm:gap-y-2 gap-x-4">
                      {activityTypes.map(type => (
                        <div key={type} className="flex items-center gap-3 sm:gap-2">
                          <span className="w-3 h-3 sm:w-2.5 sm:h-2.5 rounded-full shrink-0" style={{ backgroundColor: getActivityColor(type) }}></span>
                          <span className="text-xs sm:text-[10px] font-bold text-on-surface uppercase tracking-wider truncate">{getTranslatedType(type)}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
        <div className="alpine-calendar grid grid-cols-7 border-t border-l">
          {(language === 'es' ? ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'] : language === 'fr' ? ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'] : ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']).map(day => (
            <div key={day} className="journal-weekday border-r border-b border-outline-variant/10">{day}</div>
          ))}
          {blanks.map(blank => (
            <div key={`blank-${blank}`} className="alpine-calendar-cell border-r border-b border-outline-variant/20 bg-surface-container-low/55"></div>
          ))}
          {daysInMonth.map(day => {
            const dayActivities = getActivitiesForDay(day);
            const isCurrentDay = isToday(day);
            const hasMatada = dayActivities.some(a => a.isMatada);
            return (
              <button
                type="button"
                key={day.toString()}
                aria-current={isCurrentDay ? "date" : undefined}
                aria-label={day.toLocaleDateString(language, { dateStyle: "full" })} 
                onClick={() => setSelectedDay(day)}
                className={`alpine-calendar-cell relative border-r border-b flex flex-col gap-1 cursor-pointer transition-colors ${
                  hasMatada ? 'bg-yellow-500/10 hover:bg-yellow-500/20 border-yellow-500/30' :
                  isCurrentDay ? 'bg-primary/10 dark:bg-primary/20 border-outline-variant/10' : 
                  'border-outline-variant/10 hover:bg-surface-container-low'
                }`}
              >
                {hasMatada && (
                  <span className="absolute inset-0 ring-1 ring-inset ring-yellow-500/50 pointer-events-none" aria-hidden="true" />
                )}
                {isCurrentDay ? (
                  <span className="flex items-center justify-center w-6 h-6 rounded-full bg-primary text-on-primary text-xs font-bold">{format(day, 'd')}</span>
                ) : (
                  <span className={`text-xs font-bold ${hasMatada ? 'text-yellow-700 dark:text-yellow-500' : 'text-on-surface'}`}>{format(day, 'd')}</span>
                )}
                <span className="alpine-calendar-strip mt-auto flex w-full flex-col">
                  {dayActivities.map((act, idx) => (
                    <span 
                      key={`act-${idx}`} 
                      className="w-full h-1.5 sm:h-5 rounded-sm flex items-center px-1.5 overflow-hidden relative" 
                      style={{ backgroundColor: getActivityColor(act.type) }} 
                      title={act.name}
                    >
                      <span className="hidden sm:block text-[9px] font-bold truncate text-on-primary">
                        {act.type} {act.isMatada && <span className="material-symbols-outlined text-[10px] ml-0.5 inline align-text-bottom text-white/80">bolt</span>}
                      </span>
                    </span>
                  ))}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {selectedDay && (
        <div 
          className="fixed inset-0 bg-black/55 z-[100] flex items-center justify-center p-4 pointer-events-auto"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setSelectedDay(null);
            }
          }}
        >
          <div 
            ref={modalRef}
            role="dialog" aria-modal="true" aria-labelledby="selected-day-title" tabIndex={-1}
            onClick={(e) => e.stopPropagation()}
            className="bg-surface-container-lowest rounded-3xl w-full max-w-md max-h-[88dvh] flex flex-col overflow-hidden shadow-md animate-in fade-in duration-150 border border-outline-variant/30"
          >
            <div className="px-5 py-4 border-b border-outline-variant/10 flex flex-col gap-3 bg-surface-container-lowest shrink-0">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h4 id="selected-day-title" className="text-lg sm:text-xl font-bold text-on-surface tracking-tight capitalize leading-snug">{selectedDay.toLocaleDateString(language, { weekday: 'long', day: 'numeric', month: 'long' })}</h4>
                  <p className="text-[11px] sm:text-xs font-bold text-on-surface-variant uppercase tracking-widest mt-0.5">{t('activitiesForDay')}</p>
                </div>
                <button onClick={() => setSelectedDay(null)} aria-label="Cerrar" className="w-10 h-10 rounded-full bg-surface-container-high/80 hover:bg-surface-container-highest text-on-surface-variant hover:text-on-surface flex items-center justify-center transition-colors active:scale-95 shrink-0 cursor-pointer">
                  <span className="material-symbols-outlined text-[20px] leading-none">close</span>
                </button>
              </div>
              {(isCreatingMatada || getActivitiesForDay(selectedDay).length > 0) && (
                <div className="flex items-center gap-2">
                  {isCreatingMatada ? (
                    <div className="flex items-center gap-2">
                      <button onClick={saveMatada} className="bg-gradient-to-r from-yellow-500 to-yellow-600 hover:from-yellow-400 hover:to-yellow-500 text-yellow-950 font-bold px-3 py-2 min-h-[38px] rounded-lg text-xs tracking-wide shadow-sm">{t('saveActivity')}</button>
                      <button onClick={() => { setIsCreatingMatada(false); setSelectedForMatada([]); }} className="bg-surface-container-high hover:bg-surface-container-highest px-3 py-2 min-h-[38px] rounded-lg text-xs font-bold text-on-surface transition-colors">{language === 'es' ? 'Cancelar' : language === 'fr' ? 'Annuler' : 'Cancel'}</button>
                    </div>
                  ) : (
                    <button onClick={() => {
                      setIsCreatingMatada(true);
                      setSelectedForMatada(getActivitiesForDay(selectedDay).map(a => a.id));
                    }} className="flex items-center gap-1 text-amber-700 dark:text-yellow-400 hover:opacity-90 font-bold text-[10px] uppercase tracking-widest px-2.5 py-2 min-h-[36px] rounded-lg bg-yellow-500/12 hover:bg-yellow-500/20 transition-colors border border-yellow-500/25">
                      <span className="material-symbols-outlined text-[15px]">bolt</span>
                      {t('createMatada')}
                    </button>
                  )}
                </div>
              )}
            </div>
            <div className="p-5 space-y-4 flex-1 min-h-0 overflow-y-auto w-full pb-[max(1.25rem,env(safe-area-inset-bottom,0px))]">
              {(() => {
                const prevDate = new Date(selectedDay); prevDate.setDate(prevDate.getDate() - 1);
                const nextDate = new Date(selectedDay); nextDate.setDate(nextDate.getDate() + 1);
                const prevActs = getActivitiesForDay(prevDate);
                const nextActs = getActivitiesForDay(nextDate);
                const names = new Set<string>();
                prevActs.forEach(a => { if (a.isMatada && a.matadaName) names.add(a.matadaName); });
                nextActs.forEach(a => { if (a.isMatada && a.matadaName) names.add(a.matadaName); });
                const suggestedMatadaNames = Array.from(names);

                return isCreatingMatada ? (
                  <div className="mb-2">
                    <label className="text-[10px] uppercase tracking-[0.15em] font-extrabold text-on-surface-variant/70 mb-1.5 block">{t('matadaNameRequired')}</label>
                    <input 
                      type="text" 
                      placeholder={t('matadaPlaceholder')} 
                      value={newMatadaName}
                      onChange={(e) => {
                        setNewMatadaName(e.target.value);
                        if (matadaNameError) setMatadaNameError(null);
                      }}
                      className={`w-full bg-surface-container-low border rounded-xl px-4 py-2 text-sm font-bold text-on-surface focus:outline-none focus:ring-2 transition-all shadow-sm animate-in slide-in-from-top-2 duration-150 ${
                        matadaNameError
                          ? 'border-error focus:ring-error/40'
                          : 'border-outline-variant/25 focus:ring-yellow-500/50'
                      }`}
                    />
                    {matadaNameError && (
                      <p role="alert" className="mt-1.5 text-xs font-semibold text-error flex items-center gap-1">
                        <span className="material-symbols-outlined text-sm">error</span>
                        <span>{matadaNameError}</span>
                      </p>
                    )}
                    {suggestedMatadaNames.length > 0 && (
                      <div className="mt-2 flex flex-wrap gap-2">
                        {suggestedMatadaNames.map(name => (
                          <button
                            key={name}
                            onClick={() => {
                              setNewMatadaName(name);
                              if (matadaNameError) setMatadaNameError(null);
                            }}
                            className="bg-yellow-500/10 hover:bg-yellow-500/20 text-yellow-600 dark:text-yellow-500 border border-yellow-500/20 px-2.5 py-1 rounded-lg text-[10px] font-bold transition-colors"
                          >
                            + {name}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                ) : null;
              })()}
              {(() => {
                const dayActivities = getActivitiesForDay(selectedDay);
                let matadas = dayActivities.filter(a => a.isMatada);
                if (matadas.length < 1 || isCreatingMatada) return null;

                const currentMatadaEvent = selectedMatadaEvent;
                
                if (currentMatadaEvent && currentMatadaEvent.acts.length > 0) {
                  matadas = currentMatadaEvent.acts;
                }

                let bikeKm = 0;
                let bikeElev = 0;
                let bikeCount = 0;
                let hikeKm = 0;
                let hikeElev = 0;
                let hikeCount = 0;
                let climbElev = 0;
                let climbCount = 0;
                let maxGrade = '';
                const grades: string[] = [];
                const otherCategoryMap: Record<string, { type: string; km: number; elev: number; count: number }> = {};

                matadas.forEach(a => {
                  const t = normalizeActivityType(a.type);
                  if (t === 'Bicicleta') {
                    bikeCount++;
                    bikeKm += a.performance?.distanceKm || 0;
                    bikeElev += a.performance?.elevationGainM || 0;
                  } else if (t === 'Andar' || t === 'Approach') {
                    hikeCount++;
                    hikeKm += a.performance?.distanceKm || 0;
                    hikeElev += a.performance?.elevationGainM || 0;
                  } else if (['Clásica', 'Deportiva', 'Multilargo', 'Bloque', 'Psicobloc', 'Artificial', 'Hielo', 'Dry tooling', 'Mixto', 'Vía ferrata'].includes(t)) {
                    climbCount++;
                    climbElev += a.performance?.elevationGainM || 0;
                    if (a.technical?.grade && a.technical.grade !== '-') {
                      grades.push(a.technical.grade);
                    }
                  } else {
                    if (!otherCategoryMap[t]) {
                      otherCategoryMap[t] = { type: t, km: 0, elev: 0, count: 0 };
                    }
                    otherCategoryMap[t].count++;
                    otherCategoryMap[t].km += a.performance?.distanceKm || 0;
                    otherCategoryMap[t].elev += a.performance?.elevationGainM || 0;
                  }
                });
                
                grades.sort();
                if (grades.length > 0) maxGrade = grades[grades.length - 1];

                const existingMatadaName = matadas.find(a => a.matadaName)?.matadaName || '';

                interface SummaryCardItem {
                  id: string;
                  title: string;
                  primary: string;
                  unit?: string;
                  secondary?: string | null;
                  isGrade?: boolean;
                }

                const summaryCards: SummaryCardItem[] = [];

                if (bikeCount > 0) {
                  summaryCards.push({
                    id: 'bike',
                    title: language === 'es' ? 'Bici' : language === 'fr' ? 'Vélo' : 'Bike',
                    primary: bikeKm > 0 ? bikeKm.toFixed(1) : `${bikeCount}`,
                    unit: bikeKm > 0 ? 'km' : (language === 'es' ? 'act' : 'acts'),
                    secondary: bikeElev > 0 ? `${bikeElev}m+` : null
                  });
                }

                if (hikeCount > 0) {
                  summaryCards.push({
                    id: 'hike',
                    title: language === 'es' ? 'Andar' : language === 'fr' ? 'Marche' : 'Hike',
                    primary: hikeKm > 0 ? hikeKm.toFixed(1) : `${hikeCount}`,
                    unit: hikeKm > 0 ? 'km' : (language === 'es' ? 'act' : 'acts'),
                    secondary: hikeElev > 0 ? `${hikeElev}m+` : null
                  });
                }

                if (climbCount > 0 || grades.length > 0 || climbElev > 0) {
                  summaryCards.push({
                    id: 'climb',
                    title: language === 'es' ? 'Escalada' : language === 'fr' ? 'Escalade' : 'Climbing',
                    primary: maxGrade || (climbCount > 0 ? `${climbCount}` : '-'),
                    unit: maxGrade ? '' : (language === 'es' ? 'vías' : 'routes'),
                    secondary: climbElev > 0 ? `${climbElev}m+` : null,
                    isGrade: !!maxGrade
                  });
                }

                Object.values(otherCategoryMap).forEach(other => {
                  summaryCards.push({
                    id: other.type,
                    title: other.type,
                    primary: other.km > 0 ? other.km.toFixed(1) : `${other.count}`,
                    unit: other.km > 0 ? 'km' : (language === 'es' ? 'act' : 'acts'),
                    secondary: other.elev > 0 ? `${other.elev}m+` : null
                  });
                });

                return (
                  <div className="bg-gradient-to-br from-yellow-500/10 to-transparent border border-yellow-500/10 rounded-2xl p-4 flex flex-col gap-3">
                    <div className="flex items-center justify-between gap-2">
                      {editingMatada ? (
                        <div className="flex items-center gap-2 w-full animate-in fade-in duration-150">
                          <input 
                            type="text"
                            value={tempMatadaName}
                            onChange={(e) => setTempMatadaName(e.target.value)}
                            placeholder={t('nameEmptyDelete')}
                            className="bg-surface-container-lowest border border-outline-variant/25 rounded-xl px-3 py-1 text-xs font-bold text-on-surface focus:outline-none focus:ring-2 focus:ring-yellow-500/50 flex-grow"
                            autoFocus
                          />
                          <button 
                            onClick={() => updateExistingMatadaName(dayActivities)}
                            className="bg-yellow-500 hover:bg-yellow-400 text-yellow-950 font-black px-2.5 py-1 rounded-lg text-xs tracking-wide"
                          >
                            OK
                          </button>
                          <button 
                            onClick={() => setEditingMatada(false)}
                            className="bg-surface-container-high hover:bg-surface-container-highest px-2.5 py-1 rounded-lg text-xs font-bold text-on-surface"
                          >
                            ✕
                          </button>
                        </div>
                      ) : (
                        <div className="flex items-center justify-between w-full group animate-in fade-in duration-150">
                          <div className="flex items-center gap-2">
                            <div className="w-6 h-6 rounded-lg bg-gradient-to-br from-yellow-400 to-yellow-600 flex items-center justify-center text-yellow-950 shadow-sm">
                              <span className="material-symbols-outlined text-[14px]">bolt</span>
                            </div>
                            <h5 className="font-bold text-yellow-700 dark:text-yellow-500 text-sm tracking-tight truncate max-w-[200px]">
                              {existingMatadaName || t('combinedActivity')}
                            </h5>
                          </div>
                          <button 
                            onClick={() => {
                              setEditingMatada(true);
                              setTempMatadaName(existingMatadaName);
                            }}
                            className="text-on-surface-variant hover:text-on-surface opacity-60 hover:opacity-100 transition-opacity p-1 hover:bg-surface-container-high rounded-md flex items-center"
                            title={t('editName')}
                          >
                            <span className="material-symbols-outlined text-sm">edit</span>
                          </button>
                        </div>
                      )}
                    </div>
                    {summaryCards.length > 0 && (
                      <div className={`grid gap-2 ${
                        summaryCards.length === 1 ? 'grid-cols-1' :
                        summaryCards.length === 2 ? 'grid-cols-2' :
                        summaryCards.length === 3 ? 'grid-cols-3' :
                        'grid-cols-2 sm:grid-cols-4'
                      }`}>
                        {summaryCards.map(card => (
                          <div key={card.id} className="bg-surface-container-lowest/50 p-2.5 rounded-xl flex flex-col justify-center items-center border border-outline-variant/20">
                            <span className="text-[9px] font-bold text-on-surface-variant uppercase tracking-widest block mb-0.5">{card.title}</span>
                            <div className="flex items-baseline gap-1">
                              <span className={`font-black ${card.isGrade ? 'text-primary text-xl' : 'text-on-surface text-lg'}`}>{card.primary}</span>
                              {card.unit && <span className="text-[10px] font-bold text-on-surface-variant">{card.unit}</span>}
                            </div>
                            {card.secondary && <div className="text-[10px] font-bold text-tertiary">{card.secondary}</div>}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })()}
              
              {(() => {
                const dayActivities = getActivitiesForDay(selectedDay);
                if (isCreatingMatada) {
                  return dayActivities.map(activity => {
                    const isChecked = selectedForMatada.includes(activity.id);
                    return (
                    <button
                      type="button"
                      key={`create-${activity.id}`}
                      aria-pressed={isChecked}
                      className="w-full text-left flex items-center gap-4 p-4 rounded-3xl bg-surface-container-low hover:bg-surface-container-high transition-all border border-outline-variant/20 shadow-sm cursor-pointer mb-2 focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none"
                      onClick={() => {
                        triggerSelection();
                        if (isChecked) {
                          setSelectedForMatada(prev => prev.filter(id => id !== activity.id));
                        } else {
                          setSelectedForMatada(prev => [...prev, activity.id]);
                        }
                      }}
                    >
                      <span
                        aria-hidden="true"
                        className={`w-5 h-5 rounded border flex items-center justify-center ml-2 shrink-0 transition-colors ${
                          isChecked
                            ? 'bg-yellow-500 border-yellow-500 text-yellow-950'
                            : 'border-outline-variant/40 bg-surface-container-lowest'
                        }`}
                      >
                        {isChecked && <span className="material-symbols-outlined text-[15px] font-bold">check</span>}
                      </span>
                      <div className="w-12 h-12 rounded-xl overflow-hidden flex-shrink-0 bg-surface-container-highest flex items-center justify-center">
                        {activity.imageUrl ? (
                          <SafeImage src={activity.imageUrl} alt={activity.name} className="w-full h-full object-cover" transformations="w_192,c_limit,q_auto:best,f_auto" enableBlurUp={false} />
                        ) : (
                          <img src={CALENDAR_PLACEHOLDER_IMAGE} alt="Placeholder" className="w-full h-full object-cover opacity-80" referrerPolicy="no-referrer" />
                        )}
                      </div>
                      <div className="flex-grow min-w-0">
                        <div className="flex items-center gap-2 mb-0.5">
                          <span className="w-2 h-2 rounded-full" style={{ backgroundColor: getActivityColor(activity.type) }}></span>
                          <span className="text-[10px] font-black uppercase tracking-widest text-on-surface-variant">{getTranslatedType(activity.type)}</span>
                        </div>
                        <h5 className="font-bold text-on-surface truncate">{activity.name}</h5>
                      </div>
                    </button>
                    );
                  });
                }

                const hasMatadaInDay = dayActivities.some(a => a.isMatada);
                let actsToRender = [...dayActivities];
                let groupedByDay = false;
                
                if (hasMatadaInDay) {
                  const currentMatadaEvent = selectedMatadaEvent;
                  if (currentMatadaEvent && currentMatadaEvent.acts.length > 0) {
                    actsToRender = currentMatadaEvent.acts;
                    if (currentMatadaEvent.startDate !== currentMatadaEvent.endDate) {
                      groupedByDay = true;
                    }
                  }
                }

                if (!groupedByDay) {
                  return actsToRender.map(activity => {
                    const effectiveType = resolveActivityType(activity, customTypes);
                    const effectiveGrade = resolveActivityGrade(activity);
                    const effectiveSent = resolveActivitySent(activity);
                    const showGrade = shouldDisplayGrade(effectiveType, effectiveGrade);

                    return (
                    <Link 
                      key={activity.id} 
                      to={`/activity/${activity.id}`} 
                      onClick={() => {
                        const persistence = localStorage.getItem('popupPersistence') !== 'false';
                        if (!persistence) {
                          const url = new URL(window.location.href);
                          url.searchParams.delete('date');
                          window.history.replaceState(null, '', url.pathname + url.search);
                        }
                      }}
                      viewTransition
                      style={{ viewTransitionName: `activity-card-${activity.id}` }}
                      className="flex items-center gap-4 p-4 rounded-3xl bg-surface-container-low hover:bg-surface-container-high transition-all border border-outline-variant/20 group shadow-sm mb-2"
                    >
                  <div className="w-12 h-12 rounded-xl overflow-hidden flex-shrink-0 bg-surface-container-highest flex items-center justify-center">
                        {activity.imageUrl ? (
                          <SafeImage src={activity.imageUrl} alt={activity.name} className="w-full h-full object-cover" transformations="w_192,c_limit,q_auto:best,f_auto" enableBlurUp={false} />
                        ) : (
                          <img src={CALENDAR_PLACEHOLDER_IMAGE} alt="Placeholder" className="w-full h-full object-cover opacity-80" referrerPolicy="no-referrer" />
                        )}
                      </div>
                      <div className="flex-grow min-w-0">
                        <div className="flex items-center gap-2 mb-0.5 min-w-0 flex-nowrap overflow-hidden">
                          {activity.isMatada ? (
                            <span className="w-2 h-2 rounded-full bg-yellow-500 shrink-0"></span>
                          ) : (
                            <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: getActivityColor(effectiveType) }}></span>
                          )}
                          
                          <span className={`text-[9px] min-[400px]:text-[10px] sm:text-xs flex items-center gap-0.5 font-black uppercase tracking-wider shrink-0 max-w-[100px] min-[400px]:max-w-[140px] sm:max-w-none ${activity.isMatada ? 'text-yellow-600 dark:text-yellow-500' : 'text-on-surface-variant'}`}>
                            <span className="truncate">{getTranslatedType(effectiveType)}</span>
                            {activity.isMatada && <span className="material-symbols-outlined text-[10px] sm:text-xs shrink-0">bolt</span>}
                          </span>
                          <ClimbingStyleIconBadges activity={activity} size="xs" maxVisible="auto" className="min-w-0" />
                          {activity.isPendingOffline && (
                            <span className="inline-flex items-center gap-0.5 text-[9px] font-bold text-amber-600 dark:text-amber-400 bg-amber-500/10 border border-amber-500/20 px-1 py-0.2 rounded shrink-0">
                              <span className="material-symbols-outlined text-[10px] animate-pulse">cloud_sync</span>
                              <span>Pendiente de sincronizar</span>
                            </span>
                          )}
                        </div>
                        <h5 className="font-bold text-on-surface truncate">{activity.name}</h5>
                      </div>
                      {showGrade && effectiveGrade && (
                        <div className="shrink-0 px-1.5 py-0.5 sm:px-2 sm:py-1 bg-primary/10 rounded-lg text-[10px] sm:text-xs font-black text-primary border border-primary/20 flex items-center gap-1">
                          <span>{effectiveGrade}</span>
                          {isValidSent(effectiveSent) && (
                            <span 
                              className="material-symbols-outlined text-[13px] sm:text-[14px] text-emerald-600/80 dark:text-emerald-400/80 shrink-0 select-none"
                              style={{ fontVariationSettings: '"FILL" 1' }}
                              title={`Actividad encadenada: ${effectiveSent}`}
                              aria-label={`Actividad encadenada: ${effectiveSent}`}
                            >
                              check_circle
                            </span>
                          )}
                        </div>
                      )}
                      <span className="material-symbols-outlined text-outline/40 group-hover:text-primary transition-colors">arrow_forward</span>
                    </Link>
                  );
                });
                }

                // Grouped by day
                const actsByDate: Record<string, any[]> = {};
                actsToRender.forEach(act => {
                  const d = act.date ? (typeof act.date === 'string' ? act.date.split('T')[0] : new Date(act.date).toISOString().split('T')[0]) : 'unknown';
                  if (!actsByDate[d]) actsByDate[d] = [];
                  actsByDate[d].push(act);
                });
                
                const sortedDates = Object.keys(actsByDate).sort();
                
                return sortedDates.map((dateStr, index) => (
                  <div key={dateStr} className="mb-4">
                    <h6 className="text-xs font-black uppercase tracking-widest text-yellow-600 dark:text-yellow-500 mb-2 pl-2">
                      Día {index + 1}: {format(parseISO(dateStr), 'dd MMM')}
                    </h6>
                    {actsByDate[dateStr].map(activity => {
                      const effectiveType = resolveActivityType(activity, customTypes);
                      const effectiveGrade = resolveActivityGrade(activity);
                      const effectiveSent = resolveActivitySent(activity);
                      const showGrade = shouldDisplayGrade(effectiveType, effectiveGrade);

                      return (
                      <Link 
                        key={activity.id} 
                        to={`/activity/${activity.id}`}
                        onClick={() => {
                          const persistence = localStorage.getItem('popupPersistence') !== 'false';
                          if (!persistence) {
                            const url = new URL(window.location.href);
                            url.searchParams.delete('date');
                            window.history.replaceState(null, '', url.pathname + url.search);
                          }
                        }}
                        viewTransition
                        style={{ viewTransitionName: `activity-card-${activity.id}` }}
                        className="flex items-center gap-4 p-4 rounded-3xl bg-surface-container-low hover:bg-surface-container-high transition-all border border-outline-variant/20 group shadow-sm mb-2"
                      >
                        <div className="w-12 h-12 rounded-xl overflow-hidden flex-shrink-0 bg-surface-container-highest flex items-center justify-center">
                          {activity.imageUrl ? (
                            <SafeImage src={activity.imageUrl} alt={activity.name} className="w-full h-full object-cover" transformations="w_192,c_limit,q_auto:best,f_auto" enableBlurUp={false} />
                          ) : (
                            <img src={CALENDAR_PLACEHOLDER_IMAGE} alt="Placeholder" className="w-full h-full object-cover opacity-80" referrerPolicy="no-referrer" />
                          )}
                        </div>
                        <div className="flex-grow min-w-0">
                          <div className="flex items-center gap-2 mb-0.5 min-w-0 flex-nowrap overflow-hidden">
                            {activity.isMatada ? (
                              <span className="w-2 h-2 rounded-full bg-yellow-500 shrink-0"></span>
                            ) : (
                              <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: getActivityColor(effectiveType) }}></span>
                            )}
                            
                            <span className={`text-[9px] min-[400px]:text-[10px] sm:text-xs flex items-center gap-0.5 font-black uppercase tracking-wider shrink-0 max-w-[100px] min-[400px]:max-w-[140px] sm:max-w-none ${activity.isMatada ? 'text-yellow-600 dark:text-yellow-500' : 'text-on-surface-variant'}`}>
                              <span className="truncate">{getTranslatedType(effectiveType)}</span>
                              {activity.isMatada && <span className="material-symbols-outlined text-[10px] sm:text-xs shrink-0">bolt</span>}
                            </span>
                            <ClimbingStyleIconBadges activity={activity} size="xs" maxVisible="auto" className="min-w-0" />
                            {activity.isPendingOffline && (
                              <span className="inline-flex items-center gap-0.5 text-[9px] font-bold text-amber-600 dark:text-amber-400 bg-amber-500/10 border border-amber-500/20 px-1 py-0.2 rounded shrink-0">
                                <span className="material-symbols-outlined text-[10px] animate-pulse">cloud_sync</span>
                                <span>Pendiente de sincronizar</span>
                              </span>
                            )}
                          </div>
                          <h5 className="font-bold text-on-surface truncate">{activity.name}</h5>
                        </div>
                        {showGrade && effectiveGrade && (
                          <div className="shrink-0 px-1.5 py-0.5 sm:px-2 sm:py-1 bg-primary/10 rounded-lg text-[10px] sm:text-xs font-black text-primary border border-primary/20 flex items-center gap-1">
                            <span>{effectiveGrade}</span>
                            {isValidSent(effectiveSent) && (
                              <span 
                                className="material-symbols-outlined text-[13px] sm:text-[14px] text-emerald-600/80 dark:text-emerald-400/80 shrink-0 select-none"
                                style={{ fontVariationSettings: '"FILL" 1' }}
                                title={`Actividad encadenada: ${effectiveSent}`}
                                aria-label={`Actividad encadenada: ${effectiveSent}`}
                              >
                                check_circle
                              </span>
                            )}
                          </div>
                        )}
                      <span className="material-symbols-outlined text-outline/40 group-hover:text-primary transition-colors">arrow_forward</span>
                    </Link>
                    );
                    })}
                  </div>
                ));
              })()}

              
              <Link 
                to={`/log?date=${format(selectedDay, 'yyyy-MM-dd')}`}
                className="w-full flex items-center justify-center gap-2 bg-primary text-on-primary font-bold py-3 px-4 rounded-xl hover:opacity-90 transition-opacity mt-4"
              >
                <span className="material-symbols-outlined">add</span>
                {t('logActivity', 'Log Activity')}
              </Link>
            </div>
          </div>
        </div>
      )}

      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <h3 className="text-base sm:text-xl font-extrabold text-on-surface flex items-center gap-1.5 sm:gap-2 leading-tight">
              <span className="material-symbols-outlined text-[20px] shrink-0">history</span>
              <span>{t('recentActivities')}</span>
            </h3>
            {(activeFiltersCount > 0 || searchQuery.trim().length > 0) && (
              <span className="text-xs font-bold text-primary tabular-nums shrink-0" aria-live="polite">
                ({filteredActivities.length})
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={() => setShowFilters(prev => !prev)}
            aria-label={t('combinedFilters')}
            aria-expanded={showFilters}
            className={`flex items-center gap-1.5 px-3 py-1.5 alpine-control rounded-xl border text-xs font-bold transition-all shrink-0 select-none ${
              (activeFiltersCount + (searchQuery ? 1 : 0)) > 0 || showFilters
                ? 'bg-primary text-on-primary border-primary shadow-sm'
                : 'bg-surface-container-low text-on-surface-variant hover:text-on-surface border-outline-variant/25 shadow-sm'
            }`}
          >
            <span className="material-symbols-outlined text-[17px]">tune</span>
            <span>{language === 'es' ? 'Buscar y filtrar' : language === 'fr' ? 'Rechercher et filtrer' : 'Search & filter'}</span>
            {(activeFiltersCount + (searchQuery ? 1 : 0)) > 0 && (
              <span className="w-4 h-4 rounded-full bg-white text-primary text-[10px] font-black flex items-center justify-center shadow-xs tabular-nums">
                {activeFiltersCount + (searchQuery ? 1 : 0)}
              </span>
            )}
            <span className={`material-symbols-outlined text-[16px] transition-transform duration-200 ${showFilters ? 'rotate-180' : ''}`}>
              expand_more
            </span>
          </button>
        </div>

        {/* Expandable Search & Combined Filters Panel (collapsed by default) */}
        {showFilters && (
          <div className="mobile-filter-panel space-y-3.5">
            {/* Search Input */}
            <div className="flex items-center gap-2 bg-surface-container-lowest rounded-2xl border border-outline-variant/25 px-3.5 py-2.5 shadow-sm focus-within:ring-1 focus-within:ring-primary/50 focus-within:border-primary/50 transition-all">
              <span className="material-symbols-outlined text-[20px] text-primary/75 shrink-0">search</span>
              <input
                type="text"
                aria-label={t('searchPlaceholderExample')}
                placeholder={t('searchPlaceholderExample')}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="bg-transparent border-none outline-none text-xs w-full text-on-surface placeholder:text-on-surface-variant/40 font-medium"
              />
              {searchQuery && (
                <button 
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label={t('clearSearch', 'Limpiar búsqueda')}
                  className="mobile-icon-control"
                >
                  <span className="material-symbols-outlined text-[16px]">close</span>
                </button>
              )}
            </div>

            <div className="flex items-center justify-between border-b border-outline-variant/20 pb-2.5">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-primary text-lg">filter_alt</span>
                <h4 className="text-sm font-bold text-on-surface">{t('combinedFilters')}</h4>
                {filteredActivities.length !== activities.length && (
                  <span className="text-xs text-primary font-bold tabular-nums">
                    · {filteredActivities.length} {language === 'es' ? 'resultados' : language === 'fr' ? 'résultats' : 'results'}
                  </span>
                )}
              </div>
              {(activeFiltersCount > 0 || searchQuery) && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    handleClearFilters();
                  }}
                  className="min-h-[40px] px-2 text-xs text-tertiary hover:text-tertiary/80 font-semibold flex items-center gap-1 transition-colors"
                >
                  <span className="material-symbols-outlined text-sm">restart_alt</span>
                  {t('clearFilters')}
                </button>
              )}
            </div>

            {/* Quick Time Presets */}
            <div className="flex items-center gap-1.5 flex-wrap pb-1">
              <span className="text-[10px] font-extrabold text-on-surface-variant uppercase tracking-wider mr-1">
                Filtro rápido:
              </span>
              <button
                type="button"
                aria-pressed={activeTimePreset === 'all'}
                onClick={() => applyQuickTimePreset('all')}
                className={`min-h-[38px] px-3 py-1 rounded-xl text-xs font-bold transition-all border ${
                  activeTimePreset === 'all'
                    ? 'bg-primary text-on-primary border-primary shadow-xs'
                    : 'bg-surface-container-lowest text-on-surface-variant border-outline-variant/20 hover:bg-surface-container-high'
                }`}
              >
                {t('allTime')}
              </button>
              <button
                type="button"
                aria-pressed={activeTimePreset === 'thisYear'}
                onClick={() => applyQuickTimePreset('thisYear')}
                className={`min-h-[38px] px-3 py-1 rounded-xl text-xs font-bold transition-all border ${
                  activeTimePreset === 'thisYear'
                    ? 'bg-primary text-on-primary border-primary shadow-xs'
                    : 'bg-surface-container-lowest text-on-surface-variant border-outline-variant/20 hover:bg-surface-container-high'
                }`}
              >
                {t('thisYear')}
              </button>
              <button
                type="button"
                aria-pressed={activeTimePreset === 'thisMonth'}
                onClick={() => applyQuickTimePreset('thisMonth')}
                className={`min-h-[38px] px-3 py-1 rounded-xl text-xs font-bold transition-all border ${
                  activeTimePreset === 'thisMonth'
                    ? 'bg-primary text-on-primary border-primary shadow-xs'
                    : 'bg-surface-container-lowest text-on-surface-variant border-outline-variant/20 hover:bg-surface-container-high'
                }`}
              >
                {t('thisMonth')}
              </button>
              <button
                type="button"
                aria-pressed={activeTimePreset === 'last30Days'}
                onClick={() => applyQuickTimePreset('last30Days')}
                className={`min-h-[38px] px-3 py-1 rounded-xl text-xs font-bold transition-all border ${
                  activeTimePreset === 'last30Days'
                    ? 'bg-primary text-on-primary border-primary shadow-xs'
                    : 'bg-surface-container-lowest text-on-surface-variant border-outline-variant/20 hover:bg-surface-container-high'
                }`}
              >
                {t('last30Days')}
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
              {/* Partner Filter */}
              <div className="space-y-1.5">
                <label className="text-[11px] font-bold text-on-surface-variant uppercase tracking-wider flex items-center gap-1">
                  <span className="material-symbols-outlined text-sm text-primary">person</span>
                  {t('filterByPartner')}
                </label>
                <select
                  value={filterPartner}
                  onChange={(e) => setFilterPartner(e.target.value)}
                  className="w-full min-h-[44px] bg-surface-container-lowest border border-outline-variant/25 rounded-xl px-3 py-2 text-xs text-on-surface font-medium focus:ring-1 focus:ring-primary focus:border-primary outline-none"
                >
                  <option value="">{t('allPartners')}</option>
                  {availablePartners.map(p => (
                    <option key={p.name} value={p.name}>
                      {p.name} ({p.count})
                    </option>
                  ))}
                </select>
              </div>

              {/* Zone / Area Filter */}
              <div className="space-y-1.5">
                <label className="text-[11px] font-bold text-on-surface-variant uppercase tracking-wider flex items-center gap-1">
                  <span className="material-symbols-outlined text-sm text-primary">location_on</span>
                  {t('filterByZone')}
                </label>
                <select
                  value={filterZone}
                  onChange={(e) => setFilterZone(e.target.value)}
                  className="w-full min-h-[44px] bg-surface-container-lowest border border-outline-variant/25 rounded-xl px-3 py-2 text-xs text-on-surface font-medium focus:ring-1 focus:ring-primary focus:border-primary outline-none"
                >
                  <option value="">{t('allZones')}</option>
                  {availableZones.map(z => (
                    <option key={z.name} value={z.name}>
                      {z.name} ({z.count})
                    </option>
                  ))}
                </select>
              </div>

              {/* Date Range Filter */}
              <div className="space-y-1.5">
                <label className="text-[11px] font-bold text-on-surface-variant uppercase tracking-wider flex items-center gap-1">
                  <span className="material-symbols-outlined text-sm text-primary">calendar_month</span>
                  {t('filterByDateRange')}
                </label>
                <div className="grid grid-cols-1 min-[420px]:grid-cols-2 gap-2">
                  <input
                    type="date"
                    value={filterDateFrom}
                    onChange={(e) => {
                      setFilterDateFrom(e.target.value);
                      setFilterYear('');
                    }}
                    className="w-full min-h-[44px] bg-surface-container-lowest border border-outline-variant/25 rounded-xl px-2 py-1.5 text-[11px] text-on-surface font-medium focus:ring-1 focus:ring-primary outline-none"
                    title={t('dateFrom')}
                  />
                  <input
                    type="date"
                    value={filterDateTo}
                    onChange={(e) => {
                      setFilterDateTo(e.target.value);
                      setFilterYear('');
                    }}
                    className="w-full min-h-[44px] bg-surface-container-lowest border border-outline-variant/25 rounded-xl px-2 py-1.5 text-[11px] text-on-surface font-medium focus:ring-1 focus:ring-primary outline-none"
                    title={t('dateTo')}
                  />
                </div>
              </div>
            </div>

            {/* Quick Year Selection */}
            {availableYears.length > 0 && (
              <div className="pt-2 border-t border-outline-variant/20 flex items-center gap-1.5 flex-wrap">
                <span className="text-[11px] font-bold text-on-surface-variant mr-1">
                  {t('quickYears')}:
                </span>
                <button
                  type="button"
                  onClick={() => handleSelectYear('')}
                  className={`min-h-[36px] px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all ${
                    !filterYear && !filterDateFrom && !filterDateTo
                      ? 'bg-primary text-on-primary shadow-xs'
                      : 'bg-surface-container-lowest text-on-surface-variant hover:text-on-surface'
                  }`}
                >
                  {t('allYears')}
                </button>
                {availableYears.map(yr => {
                  const yrStr = String(yr);
                  const isSelected = filterYear === yrStr;
                  return (
                    <button
                      key={yr}
                      type="button"
                      onClick={() => handleSelectYear(yrStr)}
                      className={`min-h-[36px] px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all tabular-nums ${
                        isSelected
                          ? 'bg-primary text-on-primary shadow-xs'
                          : 'bg-surface-container-lowest text-on-surface-variant hover:text-on-surface'
                      }`}
                    >
                      {yr}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Active Filter Chips */}
        {activeFiltersCount > 0 && (
          <div className="flex items-center gap-2 flex-wrap pt-1">
            <span className="text-[11px] font-bold text-on-surface-variant/70 uppercase tracking-wider">
              {t('activeFilters')}:
            </span>
            {filterPartner && (
              <button
                type="button"
                onClick={() => setFilterPartner('')}
                className="inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1 rounded-xl bg-primary/10 hover:bg-primary/15 text-primary text-xs font-semibold border border-primary/20 transition-colors"
                aria-label={`${t('filterByPartner')}: ${filterPartner}`}
              >
                <span className="material-symbols-outlined text-[14px]">person</span>
                <span>{filterPartner}</span>
                <span className="material-symbols-outlined text-[14px]">close</span>
              </button>
            )}
            {filterZone && (
              <button
                type="button"
                onClick={() => setFilterZone('')}
                className="inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1 rounded-xl bg-primary/10 hover:bg-primary/15 text-primary text-xs font-semibold border border-primary/20 transition-colors"
                aria-label={`${t('filterByZone')}: ${filterZone}`}
              >
                <span className="material-symbols-outlined text-[14px]">location_on</span>
                <span>{filterZone}</span>
                <span className="material-symbols-outlined text-[14px]">close</span>
              </button>
            )}
            {(filterDateFrom || filterDateTo || filterYear) && (
              <button
                type="button"
                onClick={() => {
                  setFilterYear('');
                  setFilterDateFrom('');
                  setFilterDateTo('');
                }}
                className="inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1 rounded-xl bg-primary/10 hover:bg-primary/15 text-primary text-xs font-semibold border border-primary/20 transition-colors tabular-nums"
              >
                <span className="material-symbols-outlined text-[14px]">calendar_month</span>
                <span>{filterYear ? filterYear : `${filterDateFrom || '...'} → ${filterDateTo || '...'}`}</span>
                <span className="material-symbols-outlined text-[14px]">close</span>
              </button>
            )}
            {!showFilters && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  handleClearFilters();
                }}
                className="min-h-[38px] px-2 text-xs text-tertiary underline font-semibold hover:opacity-80"
              >
                {t('clearFilters')}
              </button>
            )}
          </div>
        )}

        {loading && activities.length === 0 ? (
          <ActivityListSkeleton count={6} />
        ) : activities.length === 0 ? (
          <div className="bg-surface-container-lowest rounded-3xl p-8 sm:p-10 text-center border border-outline-variant/20 flex flex-col items-center justify-center">
            <div className="w-14 h-14 rounded-2xl bg-surface-container-low border border-outline-variant/15 flex items-center justify-center text-on-surface-variant/60 mb-3">
              <span className="material-symbols-outlined text-3xl">landscape</span>
            </div>
            <p className="text-on-surface font-bold text-sm">{t('noActivitiesLogged')}</p>
            <p className="text-xs text-on-surface-variant/80 mt-1 max-w-xs leading-relaxed">
              {language === 'es'
                ? 'Empieza tu cuaderno registrando tu primera salida, vía o cima con desnivel, grado y fotos.'
                : language === 'fr'
                ? 'Commencez votre carnet en enregistrant votre première sortie, voie ou sommet.'
                : 'Start your logbook by logging your first climb, route, or summit.'}
            </p>
            <Link
              to="/log"
              onClick={() => triggerImpact('light')}
              className="mt-4 min-h-[44px] px-4 py-2.5 bg-primary text-on-primary font-bold text-xs rounded-xl hover:brightness-105 active:scale-[0.98] transition-all flex items-center gap-1.5"
            >
              <span className="material-symbols-outlined text-base">add</span>
              <span>{t('logActivity')}</span>
            </Link>
          </div>
        ) : filteredActivities.length === 0 ? (
          <div className="bg-surface-container-lowest rounded-3xl p-8 sm:p-10 text-center border border-outline-variant/20 flex flex-col items-center justify-center">
            <div className="w-14 h-14 rounded-2xl bg-surface-container-low border border-outline-variant/15 flex items-center justify-center text-on-surface-variant/60 mb-3">
              <span className="material-symbols-outlined text-3xl">search_off</span>
            </div>
            <p className="text-on-surface font-bold text-sm">{t('noSearchResults', 'No se encontraron actividades')}</p>
            <p className="text-xs text-on-surface-variant/80 mt-1 max-w-xs leading-relaxed">
              {language === 'es'
                ? 'Ninguna salida coincide con tu búsqueda o filtros actuales.'
                : language === 'fr'
                ? 'Aucune sortie ne correspond à votre recherche ou vos filtres actuels.'
                : 'No logged activities match your current search or filters.'}
            </p>
            <button
              type="button"
              onClick={() => {
                triggerImpact('light');
                setSearchQuery('');
                handleClearFilters();
              }}
              className="mt-4 min-h-[44px] px-4 py-2.5 bg-surface-container-high hover:bg-surface-container-highest text-primary font-bold text-xs rounded-xl transition-colors flex items-center gap-1.5 cursor-pointer"
            >
              <span className="material-symbols-outlined text-base">filter_alt_off</span>
              <span>{t('clearFilters')}</span>
            </button>
          </div>
        ) : (
          <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 animate-in fade-in duration-200">
            {visibleActivities.map(activity => {
              const effectiveType = resolveActivityType(activity, customTypes);
              const effectiveGrade = resolveActivityGrade(activity);
              const effectiveSent = resolveActivitySent(activity);
              const showGrade = shouldDisplayGrade(effectiveType, effectiveGrade);
              const isClimbing = isClimbingOrVerticalType(effectiveType, customTypes);
              const rawPitches = activity.technical?.pitches ?? (activity as any).pitches;
              const hasMultiplePitches = rawPitches != null && rawPitches !== '' && rawPitches !== '-' && Number(rawPitches) > 1;
              const elevationGain = Number(activity.performance?.elevationGainM ?? (activity as any).elevationGainM ?? 0);

              return (
              <Link 
                key={activity.id} 
                to={`/activity/${activity.id}`} 
                viewTransition
                style={{ 
                  viewTransitionName: `activity-card-${activity.id}`
                }}
                onClick={handleActivityClick}
                className="alpine-panel alpine-link-panel group flex flex-col overflow-hidden hover:border-primary transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none"
              >
                <div className="relative aspect-[2/1] w-full overflow-hidden bg-surface-container-high flex items-center justify-center">
                  <DashboardCardCarousel 
                    imageUrl={activity.imageUrl}
                    croquisUrl={activity.croquisUrl}
                    activityName={activity.name}
                    placeholderImage={PLACEHOLDER_IMAGE}
                  />
                  {activity.isMatada ? (
                    <div className="absolute top-3 left-3 z-10 flex items-center gap-0.5 text-yellow-950 bg-yellow-400 text-[9px] font-black px-2.5 py-1 rounded-lg uppercase tracking-widest shadow-sm">
                      {getTranslatedType(effectiveType)} <span className="material-symbols-outlined text-[12px]">bolt</span>
                    </div>
                  ) : (
                    <div className="absolute top-3 left-3 z-10 text-white text-[9px] font-black px-2.5 py-1 rounded-lg uppercase tracking-widest shadow-sm" style={{ backgroundColor: getActivityColor(effectiveType) }}>
                      {getTranslatedType(effectiveType)}
                    </div>
                  )}
                  {showGrade && effectiveGrade && (
                    <div className="absolute top-3 right-3 z-10 bg-background/90 backdrop-blur-sm px-2.5 py-1 rounded-lg text-[10px] font-black uppercase tracking-widest text-primary shadow-sm border border-outline-variant/10 flex items-center gap-1">
                      <span>{effectiveGrade}</span>
                      {isValidSent(effectiveSent) && (
                        <span 
                          className="material-symbols-outlined text-[13px] sm:text-[14px] text-emerald-600/80 dark:text-emerald-400/80 shrink-0 select-none"
                          style={{ fontVariationSettings: '"FILL" 1' }}
                          title={`Actividad encadenada: ${effectiveSent}`}
                          aria-label={`Actividad encadenada: ${effectiveSent}`}
                        >
                          check_circle
                        </span>
                      )}
                    </div>
                  )}
                </div>
                
                <div className="p-4 sm:p-5 flex flex-col flex-grow">
                  <div className="flex justify-between items-start mb-2">
                    <div className="min-w-0 pr-2">
                      <h4 className="text-lg font-black text-primary truncate leading-tight">{activity.name}</h4>
                      {activity.isPendingOffline && (
                        <div className="inline-flex items-center gap-1 text-[10px] font-bold text-amber-600 dark:text-amber-400 bg-amber-500/10 border border-amber-500/20 px-1.5 py-0.5 rounded mt-1 shrink-0">
                          <span className="material-symbols-outlined text-[12px] animate-pulse">cloud_sync</span>
                          <span>Pendiente de sincronizar</span>
                        </div>
                      )}
                    </div>
                    <time className="text-xs font-semibold text-on-surface-variant/75 tabular-nums shrink-0 mt-0.5">
                      {activity.date ? (
                        typeof activity.date === 'string' 
                          ? format(parseISO(activity.date), 'dd/MM/yyyy') 
                          : (typeof activity.date.toDate === 'function'
                              ? format(activity.date.toDate(), 'dd/MM/yyyy')
                              : format(new Date(activity.date), 'dd/MM/yyyy'))
                      ) : ''}
                    </time>
                  </div>

                  <div className="text-on-surface-variant flex items-start gap-1 text-xs mb-2 min-h-[2.25rem] min-w-0 overflow-hidden">
                    <span className="material-symbols-outlined text-sm mt-0.5 shrink-0">location_on</span>
                    <div className="min-w-0 flex-1 overflow-hidden">
                      <LocationDisplay location={activity.location} compact prominentArea={true} />
                    </div>
                  </div>

                  <div className="mb-2.5 overflow-hidden">
                    <ClimbingStyleIconBadges activity={activity} size="sm" maxVisible="auto" className="w-full" />
                  </div>

                  <div className="mt-auto pt-3 border-t border-outline-variant/15 flex items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-bold text-on-surface-variant tabular-nums min-w-0">
                      {(isClimbing || hasMultiplePitches) ? (
                        <>
                          {elevationGain > 0 && (
                            <span className="inline-flex items-center gap-1 text-secondary">
                              <span className="material-symbols-outlined text-[15px]">trending_up</span>
                              <span>{elevationGain} m</span>
                            </span>
                          )}
                          {hasMultiplePitches && (
                            <span className="inline-flex items-center gap-1">
                              {elevationGain > 0 && <span aria-hidden="true" className="text-outline-variant">·</span>}
                              <span className="material-symbols-outlined text-[15px]">height</span>
                              <span>{rawPitches} {t('pitches') || 'largos'}</span>
                            </span>
                          )}
                          {activity.performance?.movingTimeSec > 0 && (
                            <span className="inline-flex items-center gap-1">
                              {(elevationGain > 0 || hasMultiplePitches) && <span aria-hidden="true" className="text-outline-variant">·</span>}
                              <span className="material-symbols-outlined text-[15px]">timer</span>
                              <span>{Math.floor(activity.performance.movingTimeSec / 60)} min</span>
                            </span>
                          )}
                        </>
                      ) : (
                        <>
                          {!isClimbing && activity.performance?.distanceKm > 0 && (
                            <span className="inline-flex items-center gap-1 text-primary">
                              <span className="material-symbols-outlined text-[15px]">route</span>
                              <span>{activity.performance.distanceKm} km</span>
                            </span>
                          )}
                          {elevationGain > 0 && (
                            <span className="inline-flex items-center gap-1 text-secondary">
                              {(!isClimbing && activity.performance?.distanceKm > 0) && <span aria-hidden="true" className="text-outline-variant">·</span>}
                              <span className="material-symbols-outlined text-[15px]">trending_up</span>
                              <span>{elevationGain} m</span>
                            </span>
                          )}
                          {activity.performance?.averageSpeedKmh > 0 && (
                            <span className="inline-flex items-center gap-1 text-tertiary">
                              {((!isClimbing && activity.performance?.distanceKm > 0) || elevationGain > 0) && <span aria-hidden="true" className="text-outline-variant">·</span>}
                              <span className="material-symbols-outlined text-[15px]">speed</span>
                              <span>{activity.performance.averageSpeedKmh} km/h</span>
                            </span>
                          )}
                          {activity.performance?.movingTimeSec > 0 && (
                            <span className="inline-flex items-center gap-1">
                              {((!isClimbing && activity.performance?.distanceKm > 0) || elevationGain > 0 || activity.performance?.averageSpeedKmh > 0) && <span aria-hidden="true" className="text-outline-variant">·</span>}
                              <span className="material-symbols-outlined text-[15px]">timer</span>
                              <span>{Math.floor(activity.performance.movingTimeSec / 60)} min</span>
                            </span>
                          )}
                        </>
                      )}
                    </div>
                    <div className="w-8 h-8 rounded-full bg-surface-container flex items-center justify-center text-primary group-hover:bg-primary group-hover:text-on-primary transition-all shrink-0">
                      <span className="material-symbols-outlined text-sm">arrow_forward</span>
                    </div>
                  </div>
                </div>
              </Link>
              );
            })}
          </div>
            {visibleCount < filteredActivities.length && (
              <div 
                ref={sentinelRef}
                className="flex flex-col items-center justify-center py-8 gap-2.5 text-on-surface-variant/70"
              >
                <div className="w-6 h-6 border-2 border-primary/20 border-t-primary rounded-full animate-spin" />
                <span className="text-xs font-semibold tracking-wide">
                  {t('loadingMoreActivities')}
                </span>
                <button 
                  onClick={() => setVisibleCount(prev => Math.min(prev + 24, filteredActivities.length))}
                  className="text-xs text-primary underline font-medium opacity-70 hover:opacity-100 transition-opacity mt-1 min-h-[44px] flex items-center px-4 focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none"
                >
                  {t('loadMore')}
                </button>
              </div>
            )}

            {filteredActivities.length > 24 && visibleCount >= filteredActivities.length && (
              <div className="flex items-center justify-center py-8 text-on-surface-variant/50 text-xs font-medium gap-2">
                <span className="material-symbols-outlined text-sm text-primary/60">check_circle</span>
                <span>{t('allActivitiesLoaded').replace('{count}', String(filteredActivities.length))}</span>
              </div>
            )}
          </>
        )}
      </div>

      {!(showFilters || showLegend || selectedDay !== null) && (
        <button 
          type="button"
          onClick={() => {
            triggerImpact(ImpactStyle.Medium);
            navigate('/log');
          }}
          aria-label={t('logActivity', 'Registrar actividad')}
          className="fixed bottom-[calc(5.75rem+env(safe-area-inset-bottom,0px))] right-5 sm:right-6 w-14 h-14 min-w-[56px] min-h-[56px] bg-gradient-to-br from-primary to-primary-container text-on-primary rounded-2xl shadow-xl flex items-center justify-center group hover:opacity-90 transition-all z-40 active:scale-90 duration-200 ease-out focus-visible:ring-4 focus-visible:ring-primary/40 focus-visible:outline-none"
        >
          <span className="material-symbols-outlined text-2xl">add</span>
        </button>
      )}
    </div>
  );
}
