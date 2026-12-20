import { useState, useMemo, useLayoutEffect, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { useLanguage } from '../contexts/LanguageContext';
import { format, parseISO } from 'date-fns';
import { useNavigate, useNavigationType } from 'react-router-dom';
import { isClimbingOrVerticalType } from '../utils/activityUtils';
import { ActivityIcon } from '../components/ActivityIcon';
import LocationDisplay from '../components/LocationDisplay';
import { getActivityDistance, getActivityElevation } from '../services/statsService';
import { useModalBackHandler } from '../hooks/useModalBackHandler';
import { SafeImage } from '../components/SafeImage';
import { isValidSent, isGradeActivity } from '../constants/activityTypes';

const GRADE_PALETTE = [
  '#ef4444', '#f97316', '#f59e0b', '#84cc16', '#22c55e', '#06b6d4', 
  '#3b82f6', '#6366f1', '#a855f7', '#ec4899', '#14b8a6', '#eab308'
];

const getGradeScore = (grade: string) => {
  if (!grade) return 0;
  
  let parts = grade.toUpperCase().trim().split('/');
  
  let lastNumStr = "0";
  let lastLetterStr = "";
  
  const parsePart = (p: string) => {
    let s = p.trim();
    
    // Check if it's an Alpine grade (F, P, PD, AD, D, MD, TD, ED, ABO)
    let alpineMatch = s.match(/^(ABO|ED|MD|TD|AD|PD|D|P|F)(\+|-)?$/);
    if (alpineMatch) {
      const prefix = alpineMatch[1];
      const sign = alpineMatch[2] || '';
      const alpineOrder = ['F', 'P', 'PD', 'AD', 'D', 'MD', 'TD', 'ED', 'ABO'];
      const index = alpineOrder.indexOf(prefix);
      if (index !== -1) {
        let score = (index + 1) * 1000;
        if (sign === '+') score += 300;
        if (sign === '-') score -= 300;
        return { type: 'free', score };
      }
    }
    
    // Check if it's purely artificial
    if (s.match(/^A[0-9EX]/)) {
        let artScore = 0;
        if (s.includes('0')) artScore = 10;
        else if (s.includes('1')) artScore = 20;
        else if (s.includes('2')) artScore = 30;
        else if (s.includes('3')) artScore = 40;
        else if (s.includes('E') || s.includes('X')) artScore = 50;
        return { type: 'art', score: artScore };
    }
    
    let romanMatch = s.match(/^(VIII|VII|VI|IV|V|III|II|I)(\+|-)?$/);
    if (romanMatch) {
      const r = romanMatch[1];
      const sign = romanMatch[2] || '';
      let n = '1';
      if (r === 'VIII') n = '8';
      else if (r === 'VII') n = '7';
      else if (r === 'VI') n = '6';
      else if (r === 'IV') n = '4';
      else if (r === 'V') n = '5';
      else if (r === 'III') n = '3';
      else if (r === 'II') n = '2';
      else if (r === 'I') n = '1';
      s = n + sign;
    }
    
    let match = s.match(/(\d+)(.*)/);
    let numStr = match ? match[1] : lastNumStr;
    let suf = match ? match[2] : s;
    
    if (suf === '+' || suf === '-') {
       suf = lastLetterStr + suf;
    }
    
    lastNumStr = numStr;
    const letterMatch = suf.match(/[A-Z]/);
    if (letterMatch) {
       lastLetterStr = letterMatch[0];
    }
    
    if (!numStr || numStr === "0") return { type: 'unknown', score: 0 };
    
    let score = parseInt(numStr) * 1000;
    if (suf.includes('A')) score += 100;
    else if (suf.includes('B')) score += 200;
    else if (suf.includes('C')) score += 300;
    
    if (suf.includes('+')) score += 50;
    if (suf.includes('-')) score -= 50;
    
    return { type: 'free', score };
  };
  
  let freeScores: number[] = [];
  let artScores: number[] = [];
  
  for (let p of parts) {
    let res = parsePart(p);
    if (res.type === 'free' && res.score > 0) freeScores.push(res.score);
    if (res.type === 'art' && res.score > 0) artScores.push(res.score);
  }
  
  if (freeScores.length > 0) {
    return freeScores.reduce((a,b) => a+b, 0) / freeScores.length;
  } else if (artScores.length > 0) {
    return artScores.reduce((a,b) => a+b, 0) / artScores.length;
  }
  
  return 0;
};

export default function TypeStats({ type, activities, color, onBack }: { type: string, activities: any[], color: string, onBack: () => void }) {
  const { t, language } = useLanguage();
  const navigate = useNavigate();

  const navType = useNavigationType();
  const [selectedGrade, setSelectedGrade] = useState<string | null>(null);
  const [hoveredGrade, setHoveredGrade] = useState<string | null>(null);

  // Ensure hardware/gesture back button closes the grade modal instead of navigating away
  useModalBackHandler(selectedGrade !== null, () => setSelectedGrade(null), { id: 'type-stats-grade-modal' });

  useLayoutEffect(() => {
    const scrollPos = sessionStorage.getItem('type-stats-scroll');
    if (scrollPos) {
      window.scrollTo({
        top: parseInt(scrollPos, 10),
        behavior: 'instant' as any
      });
      sessionStorage.removeItem('type-stats-scroll');
    } else if (navType !== 'POP') {
      window.scrollTo(0, 0);
    }
  }, [navType]);

  const stats = useMemo(() => {
    let distance = 0;
    let elevation = 0;
    let totalSpeed = 0;
    let entriesWithSpeed = 0;
    const uniqueDates = new Set();
    const grades: Record<string, { total: number; redpoint: number; flash: number; onsight: number }> = {};

    activities.forEach(data => {
      if (data.date) uniqueDates.add(data.date.split('T')[0]);
      let distKm = getActivityDistance(data);
      let elevM = getActivityElevation(data);
      let speed = data.performance?.averageSpeedKmh || 0;

      if (speed > 0) {
        totalSpeed += speed;
        entriesWithSpeed++;
      }
      
      distance += distKm;
      elevation += elevM;
      
      let includeInPieChart = true;
      const isDeportiva = data.type === 'Deportiva';
      const isDryTooling = data.type === 'Dry tooling';
      const isClasica1Pitch = data.type === 'Clásica' && (data.technical?.pitches === '1' || data.technical?.pitches === 1);
      const isBloque = data.type === 'Bloque';
      const isPsicobloc = data.type === 'Psicobloc';
      const isAlpinismo = data.type === 'Alpinismo';
      
      if (isDeportiva || isDryTooling || isClasica1Pitch || isPsicobloc || isBloque || isAlpinismo) {
        const sent = data.technical?.sent?.toLowerCase();
        if (sent !== 'redpoint' && sent !== 'flash' && sent !== 'onsight') {
          includeInPieChart = false;
        }
      }

      if (includeInPieChart && data.technical?.grade) {
        const grade = data.technical.grade;
        const sentType = data.technical.sent?.toLowerCase();
        if (!grades[grade]) {
          grades[grade] = { total: 0, redpoint: 0, flash: 0, onsight: 0 };
        }
        grades[grade].total += 1;
        if (sentType === 'redpoint') grades[grade].redpoint += 1;
        if (sentType === 'flash') grades[grade].flash += 1;
        if (sentType === 'onsight') grades[grade].onsight += 1;
      }
    });

    return {
      totalDays: uniqueDates.size,
      totalDistance: Math.round(distance * 10) / 10,
      totalElevation: elevation,
      averageSpeed: entriesWithSpeed > 0 ? Math.round((totalSpeed / entriesWithSpeed) * 10) / 10 : 0,
      grades
    };
  }, [activities]);

  const gradeEntries = useMemo(() => {
    return Object.entries(stats.grades).sort((a, b) => {
      return getGradeScore(b[0]) - getGradeScore(a[0]);
    });
  }, [stats.grades]);

  const totalGrades = useMemo(() => {
    return gradeEntries.reduce((sum, [_, val]) => sum + (val as any).total, 0);
  }, [gradeEntries]);

  const sortedActivities = useMemo(() => {
    return [...activities].sort((a, b) => {
      if (!a.date || !b.date) return 0;
      const dateCompare = new Date(b.date).getTime() - new Date(a.date).getTime();
      if (dateCompare !== 0) return dateCompare;
      const aCreated = a.createdAt || '';
      const bCreated = b.createdAt || '';
      return aCreated.localeCompare(bCreated);
    });
  }, [activities]);

  const gradeColors = GRADE_PALETTE;

  const selectedGradeActivities = useMemo(() => {
    if (!selectedGrade) return [];
    return sortedActivities.filter(a => {
      if (a.technical?.grade !== selectedGrade) return false;

      const isDeportiva = a.type === 'Deportiva';
      const isDryTooling = a.type === 'Dry tooling';
      const isClasica1Pitch = a.type === 'Clásica' && (a.technical?.pitches === '1' || a.technical?.pitches === 1);
      const isBloque = a.type === 'Bloque';
      const isPsicobloc = a.type === 'Psicobloc';
      const isAlpinismo = a.type === 'Alpinismo';
      
      let includeInPieChart = true;
      
      if (isDeportiva || isDryTooling || isClasica1Pitch || isPsicobloc || isBloque || isAlpinismo) {
        const sent = a.technical?.sent?.toLowerCase();
        if (sent !== 'redpoint' && sent !== 'flash' && sent !== 'onsight') {
          includeInPieChart = false;
        }
      }

      return includeInPieChart;
    });
  }, [selectedGrade, sortedActivities]);

  const numberLocale = language === 'es' ? 'es-ES' : language === 'fr' ? 'fr-FR' : 'en-US';
  const formatInt = useCallback((val: number) => new Intl.NumberFormat(numberLocale, { maximumFractionDigits: 0 }).format(val), [numberLocale]);
  const formatDec = useCallback((val: number) => new Intl.NumberFormat(numberLocale, { minimumFractionDigits: 0, maximumFractionDigits: 1 }).format(val), [numberLocale]);

  useEffect(() => {
    if (!selectedGrade) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSelectedGrade(null);
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [selectedGrade]);

  const showDistanceKpi = !isClimbingOrVerticalType(type);
  const showSpeedKpi = type === 'Bicicleta' && stats.averageSpeed > 0;
  const kpiCount = 2 + (showDistanceKpi ? 1 : 0) + (showSpeedKpi ? 1 : 0);
  const kpiGridColsClass = kpiCount >= 4 ? 'md:grid-cols-4' : kpiCount === 3 ? 'md:grid-cols-3' : 'md:grid-cols-2';

  return (
    <>
    <motion.div 
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.15, ease: "easeOut" }}
      className="space-y-8 pb-[calc(3rem+env(safe-area-inset-bottom))]"
    >
      <div className={`type-metric-overview grid grid-cols-2 ${kpiGridColsClass}`}>
        <div className="alpine-panel p-4 sm:p-5 flex items-center gap-3 w-full relative overflow-hidden">
          <div className="w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 shadow-inner" style={{ backgroundColor: `${color}1A`, color }}>
            <span className="material-symbols-outlined">calendar_month</span>
          </div>
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-on-surface-variant mb-0.5">{t('totalDays')}</p>
            <p className="text-2xl font-black text-on-surface font-headline">{formatInt(stats.totalDays)}</p>
          </div>
        </div>

        {showDistanceKpi && (
          <div className="alpine-panel p-4 sm:p-5 flex items-center gap-3 w-full relative overflow-hidden">
            <div className="w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 shadow-inner" style={{ backgroundColor: `${color}1A`, color }}>
              <span className="material-symbols-outlined">route</span>
            </div>
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-on-surface-variant mb-0.5">{t('distanceKm')}</p>
              <p className="text-2xl font-black text-on-surface font-headline">{formatDec(stats.totalDistance)}</p>
            </div>
          </div>
        )}

        <div className="alpine-panel p-4 sm:p-5 flex items-center gap-3 w-full relative overflow-hidden">
          <div className="w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 shadow-inner" style={{ backgroundColor: `${color}1A`, color }}>
            <span className="material-symbols-outlined">trending_up</span>
          </div>
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-on-surface-variant mb-0.5">{t('totalVertical')}</p>
            <p className="text-2xl font-black text-on-surface font-headline">{formatInt(stats.totalElevation)}</p>
          </div>
        </div>

        {showSpeedKpi && (
          <div className="alpine-panel p-4 sm:p-5 flex items-center gap-3 w-full relative overflow-hidden">
            <div className="w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 shadow-inner" style={{ backgroundColor: `${color}1A`, color }}>
              <span className="material-symbols-outlined">speed</span>
            </div>
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-on-surface-variant mb-0.5">{t('averageSpeed')}</p>
              <p className="text-2xl font-black text-on-surface font-headline">{formatDec(stats.averageSpeed)} <span className="text-sm font-bold text-on-surface-variant">km/h</span></p>
            </div>
          </div>
        )}
      </div>

      {gradeEntries.length > 1 && (
        <section className="alpine-panel p-4 sm:p-8 mb-6 relative overflow-hidden">
          
          <div className="mb-6 flex items-center justify-between">
            <div>
              <h2 className="screen-title alpine-page-heading text-on-surface">
                {language === 'es' ? 'Grados' : language === 'fr' ? 'Degrés' : 'Grades'}
              </h2>
            </div>
          </div>
          
          <div className="flex flex-col lg:flex-row items-center justify-center gap-10 lg:gap-14">
            <div className="relative flex items-center justify-center shrink-0">
              
              <svg viewBox="0 0 100 100" className="w-[180px] h-[180px] sm:w-[220px] sm:h-[220px] -rotate-90 select-none relative z-10">
                {/* Background Track */}
                <circle
                  cx="50"
                  cy="50"
                  r="38"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={4.5}
                  className="text-on-surface-variant/5"
                />
                
                {/* Active Segments */}
                {(() => {
                  let accumulatedDistance = 0;
                  const radius = 38;
                  const strokeWidth = 5.5;
                  const circumference = 2 * Math.PI * radius; // ~238.76
                  
                  return gradeEntries.map(([key, value], index) => {
                    const countData = value as any;
                    const percentage = countData.total / totalGrades;
                    const strokeLength = percentage * circumference;
                    
                    const strokeOffset = -accumulatedDistance;
                    accumulatedDistance += strokeLength;
                    
                    const isHovered = hoveredGrade === key;
                    const isAnyHovered = hoveredGrade !== null;
                    const isOtherHovered = isAnyHovered && !isHovered;
                    const color = gradeColors[index % gradeColors.length];
                    
                    return (
                      <circle
                        key={key}
                        cx="50"
                        cy="50"
                        r={radius}
                        fill="none"
                        stroke={color}
                        strokeWidth={isHovered ? strokeWidth + 2 : strokeWidth}
                        strokeDasharray={`${strokeLength} ${circumference}`}
                        strokeDashoffset={strokeOffset}
                        strokeLinecap="butt"
                        className="transition-all duration-300 cursor-pointer origin-center"
                        style={{
                          opacity: isOtherHovered ? 0.35 : 1,
                          filter: isHovered ? `drop-shadow(0px 3px 6px ${color}50)` : 'none'
                        }}
                        onMouseEnter={() => setHoveredGrade(key)}
                        onMouseLeave={() => setHoveredGrade(null)}
                        onClick={() => setSelectedGrade(key)}
                      />
                    );
                  });
                })()}
              </svg>
              
              {/* Inner content display */}
              <div className="absolute bg-surface-container-lowest border border-white/5 w-[134px] h-[134px] sm:w-[164px] sm:h-[164px] rounded-full flex flex-col items-center justify-center shadow-xl z-20 overflow-hidden">
                {/* Thin inner dashboard instrument ring */}
                <div className="absolute inset-1.5 sm:inset-2 border border-dashed border-on-surface-variant/10 rounded-full pointer-events-none" />
                
                <div className="px-2 sm:px-4 text-center pointer-events-none select-none relative z-10 w-full">
                  <AnimatePresence mode="wait">
                    {hoveredGrade ? (
                      <motion.div
                        key={hoveredGrade}
                        initial={{ opacity: 0, y: 8, scale: 0.95 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: -8, scale: 0.95 }}
                        transition={{ duration: 0.18 }}
                        className="flex flex-col items-center justify-center w-full"
                      >
                        <span className="material-symbols-outlined text-base mb-0.5 sm:mb-1" style={{ color: gradeColors[gradeEntries.findIndex(([k]) => k === hoveredGrade) % gradeColors.length] }}>
                          grade
                        </span>
                        <span className="text-xl sm:text-2xl font-black text-on-surface font-headline leading-none mb-1">
                          {hoveredGrade}
                        </span>
                        <span className="text-xs font-bold text-on-surface-variant/80 uppercase tracking-wider">
                          {stats.grades[hoveredGrade]?.total} {stats.grades[hoveredGrade]?.total === 1 ? 'Actividad' : 'Actividades'}
                        </span>
                        <span className="text-[10px] font-extrabold uppercase tracking-widest mt-0.5 sm:mt-1" style={{ color: gradeColors[gradeEntries.findIndex(([k]) => k === hoveredGrade) % gradeColors.length] }}>
                          {Math.round((stats.grades[hoveredGrade]?.total / totalGrades) * 100)}%
                        </span>
                      </motion.div>
                    ) : (
                      <motion.div
                        key="total"
                        initial={{ opacity: 0, y: -8, scale: 0.95 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: 8, scale: 0.95 }}
                        transition={{ duration: 0.18 }}
                        className="flex flex-col items-center justify-center w-full"
                      >
                        <span className="material-symbols-outlined text-on-surface-variant/40 text-lg sm:text-xl mb-0.5 sm:mb-1">star</span>
                        <span className="text-[10px] font-black uppercase tracking-wider text-on-surface-variant/70">
                          {language === 'es' ? 'Grados' : language === 'fr' ? 'Degrés' : 'Grades'}
                        </span>
                        <span className="text-2xl sm:text-3xl font-black text-primary font-headline leading-none mt-0.5 sm:mt-1">
                          {totalGrades}
                        </span>
                        <span className="text-[9px] sm:text-[10px] font-bold text-on-surface-variant/50 uppercase tracking-widest mt-0.5">
                          {language === 'es' ? 'Vías/Bloques' : language === 'fr' ? 'Voies/Blocs' : 'Routes/Boulders'}
                        </span>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 w-full">
              {gradeEntries.map(([key, value], index) => {
                const countData = value as any;
                const isHovered = hoveredGrade === key;
                return (
                  <div 
                    key={`${key}-${index}`} 
                    onClick={() => setSelectedGrade(key)}
                    onMouseEnter={() => setHoveredGrade(key)}
                    onMouseLeave={() => setHoveredGrade(null)}
                    className={`flex flex-col gap-2 p-3 sm:p-4 bg-surface-container-lowest rounded-2xl border cursor-pointer transition-all hover:shadow-md hover:-translate-y-0.5 active:scale-[0.98] relative overflow-hidden ${
                      isHovered ? 'border-primary ring-2 ring-primary/10' : 'border-outline-variant/10 shadow-sm'
                    }`}
                  >
                    <div className="absolute top-0 left-0 w-1.5 h-full" style={{ backgroundColor: gradeColors[index % gradeColors.length] }}></div>
                    <div className="pl-2 flex flex-col justify-between items-start w-full gap-2">
                      <div className="flex justify-between w-full items-start">
                        <div>
                          <p className="text-xl sm:text-2xl font-black text-on-surface tracking-tight leading-none mb-1">{key}</p>
                          <p className="text-xs font-bold text-on-surface-variant uppercase tracking-wider">
                            {countData.total} {countData.total === 1 ? 'actividad' : 'actividades'} • {Math.round((countData.total / totalGrades) * 100)}%
                          </p>
                        </div>
                      </div>
                      
                      <div className="flex flex-wrap gap-1 text-xs font-bold w-full uppercase tracking-wider">
                         {countData.onsight > 0 && (
                             <span className="text-emerald-700 bg-emerald-500/10 px-2 py-1 rounded-md border border-emerald-500/20">
                                A Vista {countData.onsight > 1 ? `(${countData.onsight})` : ''}
                             </span>
                         )}
                         {countData.flash > 0 && (
                             <span className="text-amber-700 bg-amber-500/10 px-2 py-1 rounded-md border border-amber-500/20">
                                Flash {countData.flash > 1 ? `(${countData.flash})` : ''}
                             </span>
                         )}
                         {countData.redpoint > 0 && (
                             <span className="text-rose-700 bg-rose-500/10 px-2 py-1 rounded-md border border-rose-500/20">
                                Redpoint {countData.redpoint > 1 ? `(${countData.redpoint})` : ''}
                             </span>
                         )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      )}

      <section>
        <h3 className="text-xl font-black text-primary mb-4 uppercase tracking-tight">{t('recentActivities')}</h3>
        <div className="space-y-3.5">
          {sortedActivities.map((activity, index) => (
            <div 
              key={activity.id || `activity-${index}`} 
              onClick={() => {
                sessionStorage.setItem('type-stats-scroll', window.scrollY.toString());
                const persistence = localStorage.getItem('popupPersistence') !== 'false';
                if (!persistence) {
                  const url = new URL(window.location.href);
                  url.searchParams.delete('type');
                  window.history.replaceState(null, '', url.pathname + url.search);
                }
                navigate(`/activity/${activity.id}`);
              }}
              className="group bg-surface-container-lowest border border-outline-variant/10 rounded-[22px] overflow-hidden shadow-xs flex items-stretch p-3.5 gap-3.5 hover:shadow-md active:scale-[0.99] transition-all duration-150 cursor-pointer relative border-l-[6px]"
              style={{ borderLeftColor: color }}
            >
              {/* Left Column: Thumb Photo */}
              <div className="w-16 h-16 rounded-xl overflow-hidden shrink-0 bg-surface-container border border-outline-variant/10 flex items-center justify-center relative shadow-inner-sm">
                {activity.imageUrl ? (
                  <SafeImage src={activity.imageUrl} alt={activity.name} className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-[350ms]" transformations="w_200,q_auto,f_auto" />
                ) : <ActivityIcon type={type} size="38px" className="animate-fade-in text-outline/45" style={{ color: color }} />}
              </div>

              {/* Middle Column: Detailed climbing info */}
              <div className="flex-1 min-w-0 flex flex-col justify-between">
                <div>
                  <div className="flex gap-1.5 items-center flex-wrap mb-1">
                    <span className="text-[9px] font-black uppercase tracking-wider px-2 py-0.5 rounded-md bg-surface-container-high text-on-surface-variant">
                      {activity.date ? (
                        typeof activity.date === 'string' 
                          ? format(parseISO(activity.date), 'dd/MM/yyyy') 
                          : (typeof activity.date.toDate === 'function'
                              ? format(activity.date.toDate(), 'dd/MM/yyyy')
                              : format(new Date(activity.date), 'dd/MM/yyyy'))
                      ) : ''}
                    </span>
                    {isValidSent(activity.technical?.sent) ? (
                      <span 
                        className="inline-flex items-center gap-1 text-[9px] font-black uppercase tracking-wider px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30 shadow-2xs"
                        title={language === 'es' ? `Encadenada: ${activity.technical.sent}` : `Sent: ${activity.technical.sent}`}
                      >
                        <span className="material-symbols-outlined text-[11px] shrink-0" style={{ fontVariationSettings: '"FILL" 1' }}>
                          check_circle
                        </span>
                        <span>{activity.technical.sent}</span>
                      </span>
                    ) : isGradeActivity(activity.type || type) ? (
                      <span 
                        className="inline-flex items-center gap-1 text-[9px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md bg-surface-container-high/80 text-on-surface-variant/75 border border-outline-variant/15"
                        title={language === 'es' ? 'No encadenada' : 'Not sent'}
                      >
                        <span className="material-symbols-outlined text-[11px] shrink-0 text-on-surface-variant/50">
                          radio_button_unchecked
                        </span>
                        <span>{language === 'es' ? 'No encadenado' : language === 'fr' ? 'Non enchaîné' : 'Not sent'}</span>
                      </span>
                    ) : null}
                    {activity.technical?.attempts && activity.technical.attempts !== '0' && activity.technical.attempts !== '-' && (
                      <span 
                        className="text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded-md bg-surface-container-highest text-on-surface-variant/80"
                        title={language === 'es' ? `${activity.technical.attempts} intentos/pegues` : `${activity.technical.attempts} attempts`}
                      >
                        {activity.technical.attempts} {Number(activity.technical.attempts) === 1 ? (language === 'es' ? 'pegue' : 'att') : (language === 'es' ? 'pegues' : 'atts')}
                      </span>
                    )}
                    {activity.technical?.style && (
                      <span className="bg-surface-container-highest text-on-surface-variant text-[9px] font-extrabold uppercase tracking-wider px-1.5 py-0.5 rounded-md">
                        {activity.technical.style}
                      </span>
                    )}
                  </div>

                  <div className="flex gap-2 items-start justify-between">
                    <h4 className="text-sm font-black text-on-surface group-hover:text-primary transition-colors leading-snug truncate">
                      {activity.name}
                    </h4>
                    {activity.technical?.grade && (
                      <span className="bg-primary text-on-primary px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider shrink-0 shadow-sm inline-flex items-center gap-1">
                        <span>{activity.technical.grade}</span>
                        {isValidSent(activity.technical?.sent) && (
                          <span 
                            className="material-symbols-outlined text-[11px] text-emerald-300 dark:text-emerald-300 shrink-0 select-none"
                            style={{ fontVariationSettings: '"FILL" 1' }}
                            title={language === 'es' ? `Encadenada (${activity.technical.sent})` : `Sent (${activity.technical.sent})`}
                          >
                            check_circle
                          </span>
                        )}
                      </span>
                    )}
                  </div>

                  <div className="mt-1 text-on-surface-variant/85 text-xs font-semibold">
                    <LocationDisplay location={activity.location} compact={true} />
                  </div>
                </div>
              </div>

              {/* Right Column: Click indicator */}
              <div className="flex items-center shrink-0 pl-1">
                <span className="material-symbols-outlined text-on-surface-variant/20 group-hover:text-primary/50 group-hover:translate-x-0.5 transition-all text-lg">
                  chevron_right
                </span>
              </div>
            </div>
          ))}
        </div>
      </section>
    </motion.div>

    <AnimatePresence>
      {selectedGrade && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 bg-black/60 backdrop-blur-sm"
            onClick={() => setSelectedGrade(null)}
          />
          <motion.div 
            initial={{ opacity: 0, scale: 0.95, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 20 }}
            className="relative bg-surface-container-low rounded-3xl overflow-hidden shadow-2xl border border-outline-variant/10 w-full max-w-md max-h-[85dvh] flex flex-col"
          >
            <div className="px-5 py-4 border-b border-outline-variant/10 flex items-center justify-between bg-surface-container-highest/50 gap-3">
              <h3 className="text-xl font-black text-on-surface uppercase tracking-tight flex items-center gap-2 min-w-0">
                {selectedGrade}
                <span className="text-sm font-bold text-on-surface-variant bg-surface-container-high px-2 py-0.5 rounded-md">
                  {selectedGradeActivities.length} {t('activities')}
                </span>
              </h3>
              <button 
                onClick={() => setSelectedGrade(null)} 
                aria-label="Cerrar"
                className="w-10 h-10 rounded-full bg-surface-container-high/80 hover:bg-surface-container-highest text-on-surface-variant hover:text-on-surface flex items-center justify-center transition-colors active:scale-95 shrink-0 cursor-pointer"
              >
                <span className="material-symbols-outlined text-[20px] leading-none">close</span>
              </button>
            </div>
            
            <div className="overflow-y-auto p-5 space-y-3.5">
              {selectedGradeActivities.map((activity, index) => (
                <div 
                  key={activity.id || `grade-act-${index}`} 
                  onClick={() => {
                    sessionStorage.setItem('type-stats-scroll', window.scrollY.toString());
                    const persistence = localStorage.getItem('popupPersistence') !== 'false';
                    if (!persistence) {
                      const url = new URL(window.location.href);
                      url.searchParams.delete('type');
                      window.history.replaceState(null, '', url.pathname + url.search);
                    }
                    navigate(`/activity/${activity.id}`);
                  }}
                  className="group bg-surface-container-lowest border border-outline-variant/10 rounded-[22px] overflow-hidden shadow-xs flex items-stretch p-3.5 gap-3.5 hover:shadow-md active:scale-[0.99] transition-all duration-150 cursor-pointer relative border-l-[6px]"
                  style={{ borderLeftColor: color }}
                >
                  {/* Left Column: Thumb Photo */}
                  <div className="w-16 h-16 rounded-xl overflow-hidden shrink-0 bg-surface-container border border-outline-variant/10 flex items-center justify-center relative shadow-inner-sm">
                    {activity.imageUrl ? (
                      <SafeImage src={activity.imageUrl} alt={activity.name} className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-[350ms]" transformations="w_200,q_auto,f_auto" />
                    ) : <ActivityIcon type={type} size="38px" className="animate-fade-in text-outline/45" style={{ color: color }} />}
                  </div>

                  {/* Middle Column: Detailed climbing info */}
                  <div className="flex-1 min-w-0 flex flex-col justify-between">
                    <div>
                      <div className="flex gap-1.5 items-center flex-wrap mb-1">
                        <span className="text-[9px] font-black uppercase tracking-wider px-2 py-0.5 rounded-md bg-surface-container-high text-on-surface-variant">
                          {activity.date ? (
                            typeof activity.date === 'string' 
                              ? format(parseISO(activity.date), 'dd/MM/yyyy') 
                              : (typeof activity.date.toDate === 'function'
                                  ? format(activity.date.toDate(), 'dd/MM/yyyy')
                                  : format(new Date(activity.date), 'dd/MM/yyyy'))
                          ) : ''}
                        </span>
                        {isValidSent(activity.technical?.sent) ? (
                          <span 
                            className="inline-flex items-center gap-1 text-[9px] font-black uppercase tracking-wider px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30 shadow-2xs"
                            title={language === 'es' ? `Encadenada: ${activity.technical.sent}` : `Sent: ${activity.technical.sent}`}
                          >
                            <span className="material-symbols-outlined text-[11px] shrink-0" style={{ fontVariationSettings: '"FILL" 1' }}>
                              check_circle
                            </span>
                            <span>{activity.technical.sent}</span>
                          </span>
                        ) : isGradeActivity(activity.type || type) ? (
                          <span 
                            className="inline-flex items-center gap-1 text-[9px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md bg-surface-container-high/80 text-on-surface-variant/75 border border-outline-variant/15"
                            title={language === 'es' ? 'No encadenada' : 'Not sent'}
                          >
                            <span className="material-symbols-outlined text-[11px] shrink-0 text-on-surface-variant/50">
                              radio_button_unchecked
                            </span>
                            <span>{language === 'es' ? 'No encadenado' : language === 'fr' ? 'Non enchaîné' : 'Not sent'}</span>
                          </span>
                        ) : null}
                        {activity.technical?.attempts && activity.technical.attempts !== '0' && activity.technical.attempts !== '-' && (
                          <span 
                            className="text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded-md bg-surface-container-highest text-on-surface-variant/80"
                            title={language === 'es' ? `${activity.technical.attempts} intentos/pegues` : `${activity.technical.attempts} attempts`}
                          >
                            {activity.technical.attempts} {Number(activity.technical.attempts) === 1 ? (language === 'es' ? 'pegue' : 'att') : (language === 'es' ? 'pegues' : 'atts')}
                          </span>
                        )}
                        {activity.technical?.style && (
                          <span className="bg-surface-container-highest text-on-surface-variant text-[9px] font-extrabold uppercase tracking-wider px-1.5 py-0.5 rounded-md">
                            {activity.technical.style}
                          </span>
                        )}
                      </div>

                      <div className="flex gap-2 items-start justify-between">
                        <h4 className="text-sm font-black text-on-surface group-hover:text-primary transition-colors leading-snug truncate">
                          {activity.name}
                        </h4>
                        {(activity.technical?.grade || selectedGrade) && (
                          <span className="bg-primary text-on-primary px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider shrink-0 shadow-sm inline-flex items-center gap-1">
                            <span>{activity.technical?.grade || selectedGrade}</span>
                            {isValidSent(activity.technical?.sent) && (
                              <span 
                                className="material-symbols-outlined text-[11px] text-emerald-300 dark:text-emerald-300 shrink-0 select-none"
                                style={{ fontVariationSettings: '"FILL" 1' }}
                                title={language === 'es' ? `Encadenada (${activity.technical.sent})` : `Sent (${activity.technical.sent})`}
                              >
                                check_circle
                              </span>
                            )}
                          </span>
                        )}
                      </div>

                      <div className="mt-1 text-on-surface-variant/85 text-xs font-semibold">
                        <LocationDisplay location={activity.location} compact={true} />
                      </div>
                    </div>
                  </div>

                  {/* Right Column: Click indicator */}
                  <div className="flex items-center shrink-0 pl-1">
                    <span className="material-symbols-outlined text-on-surface-variant/20 group-hover:text-primary/50 group-hover:translate-x-0.5 transition-all text-lg">
                      chevron_right
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
    </>
  );
}
