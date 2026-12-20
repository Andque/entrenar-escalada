import React, { useState, useMemo, useEffect, useRef } from 'react';
import { 
  ClimbingStyleTag, 
  detectClimbingStyles, 
  getAllStyleDefinitions, 
  getStyleDefinitionById,
  isStyleDetectionEnabled
} from '../utils/climbingStyleUtils';
import { ClimbingStyleSvgIcon } from './ClimbingStyleIcons';

// COMPACT ICON-ONLY BADGES FOR CARDS (DASHBOARD, PLANNED, MAP, FRIENDS)
export interface ClimbingStyleIconBadgesProps {
  activity?: any;
  styles?: ClimbingStyleTag[];
  maxVisible?: number | 'auto';
  className?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg';
}

export const ClimbingStyleIconBadges: React.FC<ClimbingStyleIconBadgesProps> = ({
  activity,
  styles: propsStyles,
  maxVisible = 'auto',
  className = '',
  size = 'sm'
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [containerWidth, setContainerWidth] = useState<number>(0);

  useEffect(() => {
    if (!containerRef.current) return;
    const el = containerRef.current;
    
    const updateWidth = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0) {
        setContainerWidth(rect.width);
      }
    };
    
    updateWidth();

    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const width = entry.contentRect.width;
        if (width > 0) {
          setContainerWidth(width);
        }
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const styles = useMemo(() => {
    if (propsStyles) return propsStyles;
    if (activity) return detectClimbingStyles(activity);
    return [];
  }, [activity, propsStyles]);

  if (!styles || styles.length === 0) return null;

  const sizeClasses = {
    xs: 'w-5.5 h-5.5 rounded-lg',
    sm: 'w-7 h-7 rounded-xl',
    md: 'w-8 h-8 rounded-xl',
    lg: 'w-10 h-10 rounded-xl'
  }[size];

  const svgSizes = {
    xs: 'w-3.5 h-3.5',
    sm: 'w-4 h-4',
    md: 'w-5 h-5',
    lg: 'w-6 h-6'
  }[size];

  const extraBadgeClasses = {
    xs: 'h-5.5 px-1.5 rounded-lg text-[9px]',
    sm: 'h-7 px-2 rounded-xl text-[10px]',
    md: 'h-8 px-2.5 rounded-xl text-xs',
    lg: 'h-10 px-3 rounded-xl text-sm'
  }[size];

  const badgePixelWidth = {
    xs: 22,
    sm: 28,
    md: 32,
    lg: 40
  }[size];

  const gapPx = 6;
  const plusPixelWidth = badgePixelWidth;

  const computedMaxVisible = useMemo(() => {
    if (typeof maxVisible === 'number') return maxVisible;
    if (containerWidth <= 0) {
      if (typeof window !== 'undefined') {
        const w = window.innerWidth;
        if (w < 360) return 2;
        if (w < 480) return 3;
        if (w < 768) return 4;
        return 5;
      }
      return 3;
    }

    const totalWidthAll = styles.length * badgePixelWidth + (styles.length - 1) * gapPx;
    if (totalWidthAll <= containerWidth) {
      return styles.length;
    }

    const availableForBadges = containerWidth - plusPixelWidth - gapPx;
    const fit = Math.floor((availableForBadges + gapPx) / (badgePixelWidth + gapPx));
    return Math.max(1, fit);
  }, [maxVisible, containerWidth, styles.length, badgePixelWidth, plusPixelWidth, gapPx]);

  const visibleStyles = styles.slice(0, computedMaxVisible);
  const extraCount = styles.length - computedMaxVisible;

  return (
    <div 
      ref={containerRef}
      className={`inline-flex flex-nowrap items-center gap-1.5 shrink-0 overflow-hidden max-w-full ${className}`}
    >
      {visibleStyles.map((tag) => (
        <span
          key={tag.id}
          title={tag.label}
          className={`inline-flex items-center justify-center border shadow-2xs transition-transform hover:scale-105 shrink-0 overflow-hidden select-none ${sizeClasses} ${tag.bgClass} ${tag.textClass} ${tag.borderClass}`}
        >
          <ClimbingStyleSvgIcon id={tag.id} className={`${svgSizes} select-none`} />
        </span>
      ))}
      {extraCount > 0 && (
        <span
          title={styles.slice(computedMaxVisible).map(s => s.label).join(', ')}
          className={`inline-flex items-center justify-center font-black text-on-surface-variant/90 bg-surface-container-high border border-outline-variant/30 shrink-0 leading-none select-none ${extraBadgeClasses}`}
        >
          +{extraCount}
        </span>
      )}
    </div>
  );
};

// FULL BADGES WITH ICON FOR DETAIL VIEWS (DYNAMIC SINGLE-LINE)
export interface ClimbingStyleFullBadgesProps {
  activity?: any;
  styles?: ClimbingStyleTag[];
  className?: string;
  alwaysIconOnly?: boolean;
  maxVisible?: number | 'auto';
}

export const ClimbingStyleFullBadges: React.FC<ClimbingStyleFullBadgesProps> = ({
  activity,
  styles: propsStyles,
  className = '',
  alwaysIconOnly = true,
  maxVisible = 'auto'
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [containerWidth, setContainerWidth] = useState<number>(0);

  useEffect(() => {
    if (!containerRef.current) return;
    const el = containerRef.current;
    
    const updateWidth = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0) {
        setContainerWidth(rect.width);
      }
    };

    updateWidth();

    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const width = entry.contentRect.width;
        if (width > 0) {
          setContainerWidth(width);
        }
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const styles = useMemo(() => {
    if (propsStyles) return propsStyles;
    if (activity) return detectClimbingStyles(activity);
    return [];
  }, [activity, propsStyles]);

  if (!styles || styles.length === 0) return null;

  const isSmallScreen = typeof window !== 'undefined' && window.innerWidth < 440;
  const badgeWidth = alwaysIconOnly ? (isSmallScreen ? 36 : 40) : (isSmallScreen ? 110 : 130);
  const plusWidth = alwaysIconOnly ? (isSmallScreen ? 36 : 40) : (isSmallScreen ? 52 : 60);
  const gapPx = 8; // gap-2

  const computedLimit = useMemo(() => {
    if (typeof maxVisible === 'number') return maxVisible;
    if (containerWidth <= 0) {
      if (typeof window !== 'undefined') {
        const w = window.innerWidth;
        if (w < 360) return 5;
        if (w < 440) return 6;
        if (w < 640) return 8;
        if (w < 768) return 10;
        if (w < 1024) return 13;
        return 18;
      }
      return 6;
    }

    const totalWidthAll = styles.length * badgeWidth + (styles.length - 1) * gapPx;
    if (totalWidthAll <= containerWidth) {
      return styles.length;
    }

    const availableForBadges = containerWidth - plusWidth - gapPx;
    const fit = Math.floor((availableForBadges + gapPx) / (badgeWidth + gapPx));
    return Math.max(1, fit);
  }, [maxVisible, containerWidth, styles.length, badgeWidth, plusWidth, gapPx]);

  const visibleStyles = styles.slice(0, computedLimit);
  const hiddenCount = styles.length - computedLimit;

  return (
    <div 
      ref={containerRef}
      className={`flex flex-nowrap items-center gap-2 overflow-hidden w-full max-w-full ${className}`}
    >
      {visibleStyles.map((tag) => (
        <span
          key={tag.id}
          title={tag.label}
          className={`inline-flex items-center justify-center rounded-xl border shadow-2xs shrink-0 select-none ${
            alwaysIconOnly
              ? 'w-9 h-9 sm:w-10 sm:h-10'
              : 'h-9 sm:h-10 px-3 gap-2'
          } ${tag.bgClass} ${tag.textClass} ${tag.borderClass}`}
        >
          <ClimbingStyleSvgIcon
            id={tag.id}
            className={`${alwaysIconOnly ? 'w-5 h-5 sm:w-5.5 sm:h-5.5' : 'w-4.5 h-4.5 sm:w-5 sm:h-5'} shrink-0 select-none`}
          />
          {!alwaysIconOnly && (
            <span className="text-[11px] sm:text-xs font-black uppercase tracking-wider select-none truncate">
              {tag.label}
            </span>
          )}
        </span>
      ))}

      {hiddenCount > 0 && (
        <span
          className={`inline-flex items-center justify-center rounded-xl border font-black text-xs uppercase tracking-wider shadow-2xs bg-surface-container-high text-primary border-outline-variant/30 shrink-0 select-none ${
            alwaysIconOnly ? 'w-9 h-9 sm:w-10 sm:h-10' : 'h-9 sm:h-10 px-3 gap-1'
          }`}
          title={styles.slice(computedLimit).map(s => s.label).join(', ')}
        >
          <span>+{hiddenCount}</span>
        </span>
      )}
    </div>
  );
};


// INTERACTIVE STYLE TAG SELECTOR FOR LOG/EDIT ACTIVITY
export interface ClimbingStyleSelectorProps {
  comment: string;
  selectedStyleIds: string[];
  onChange: (newIds: string[]) => void;
  language?: string;
}

export const ClimbingStyleSelector: React.FC<ClimbingStyleSelectorProps> = ({
  comment,
  selectedStyleIds,
  onChange,
  language = 'es'
}) => {
  const [showAllPicker, setShowAllPicker] = useState(false);
  const allDefinitions = useMemo(() => getAllStyleDefinitions(), []);
  const detectionEnabled = useMemo(() => isStyleDetectionEnabled(), []);

  // Compute automatically detected styles from the comment
  const detectedStyles = useMemo(() => {
    if (!comment || !comment.trim() || !detectionEnabled) return [];
    return detectClimbingStyles(comment);
  }, [comment, detectionEnabled]);

  // Keep track of user manual overrides vs auto-detected
  const [userToggledOff, setUserToggledOff] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (detectedStyles.length === 0) return;
    
    // Check if any detected style is not in selectedStyleIds and not explicitly toggled off
    const newDetectedIds = detectedStyles.map(s => s.id).filter(id => !userToggledOff.has(id));
    const merged = Array.from(new Set([...selectedStyleIds, ...newDetectedIds]));
    
    if (merged.length !== selectedStyleIds.length) {
      onChange(merged);
    }
  }, [detectedStyles, userToggledOff, selectedStyleIds, onChange]);

  const toggleTag = (styleId: string) => {
    if (selectedStyleIds.includes(styleId)) {
      // Remove tag
      setUserToggledOff(prev => new Set(prev).add(styleId));
      onChange(selectedStyleIds.filter(id => id !== styleId));
    } else {
      // Add tag
      setUserToggledOff(prev => {
        const next = new Set(prev);
        next.delete(styleId);
        return next;
      });
      onChange([...selectedStyleIds, styleId]);
    }
  };

  // Only display tags that are either detected in the text OR currently selected by the user
  const visibleStyleIds = useMemo(() => {
    const ids = new Set<string>(selectedStyleIds);
    detectedStyles.forEach(s => ids.add(s.id));
    return Array.from(ids);
  }, [selectedStyleIds, detectedStyles]);

  if (visibleStyleIds.length === 0 && !showAllPicker) {
    return (
      <div className="mt-2.5 flex items-center justify-between text-xs text-on-surface-variant/70">
        <span className="text-[11px] font-medium italic">
          {detectionEnabled
            ? (language === 'es' 
                ? 'Escribe en las notas para detectar estilos automáticamente (ej. fisura, diedro, expuesta...)' 
                : 'Type in notes to auto-detect climbing styles (e.g. crack, dihedral, exposed...)')
            : (language === 'es' ? 'Detección automática desactivada en ajustes' : 'Auto-detection disabled in settings')}
        </span>
        <button
          type="button"
          onClick={() => setShowAllPicker(true)}
          className="text-primary text-[11px] font-extrabold hover:underline flex items-center gap-0.5 ml-2 shrink-0"
        >
          <span className="material-symbols-outlined text-[13px]">add</span>
          <span>{language === 'es' ? 'Añadir estilo' : 'Add style'}</span>
        </button>
      </div>
    );
  }

  return (
    <div className="mt-3 pt-3 border-t border-outline-variant/10 space-y-2">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-1.5">
          <span className="text-[10px] font-extrabold uppercase tracking-widest text-on-surface-variant/80 flex items-center gap-1">
            <span className="material-symbols-outlined text-xs text-primary">sell</span>
            {language === 'es' ? 'Estilos de escalada (Toca para activar/desactivar)' : 'Climbing Styles (Tap to toggle)'}
          </span>
          {selectedStyleIds.length > 0 && (
            <span className="text-[10px] font-black px-1.5 py-0.5 rounded-md bg-primary/15 text-primary border border-primary/25">
              {selectedStyleIds.length}
            </span>
          )}
        </div>
        
        <button
          type="button"
          onClick={() => setShowAllPicker(prev => !prev)}
          className="text-primary text-[10px] font-extrabold hover:underline flex items-center gap-0.5"
        >
          <span className="material-symbols-outlined text-[12px]">
            {showAllPicker ? 'expand_less' : 'add'}
          </span>
          <span>
            {showAllPicker 
              ? (language === 'es' ? 'Ocultar catálogo' : 'Hide catalog') 
              : (language === 'es' ? '+ Ver todos' : '+ See all')}
          </span>
        </button>
      </div>

      {/* Visible Active/Detected Tags */}
      <div className="flex flex-wrap gap-2 items-center">
        {visibleStyleIds.map(id => {
          const def = getStyleDefinitionById(id);
          if (!def) return null;
          const isSelected = selectedStyleIds.includes(id);

          return (
            <button
              key={id}
              type="button"
              onClick={() => toggleTag(id)}
              className={`inline-flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition-all border shadow-2xs active:scale-95 ${
                isSelected
                  ? `${def.bgClass} ${def.textClass} ${def.borderClass} ring-1 ring-primary/30`
                  : 'bg-surface-container-high/60 text-on-surface-variant/50 border-outline-variant/20 line-through opacity-60 hover:opacity-100 hover:no-underline'
              }`}
            >
              <ClimbingStyleSvgIcon id={id} className="w-5 h-5 shrink-0 select-none" />
              <span>{def.label}</span>
              <span className="material-symbols-outlined text-[13px] ml-0.5">
                {isSelected ? 'check' : 'add'}
              </span>
            </button>
          );
        })}
      </div>

      {/* Expanded Catalog of all styles */}
      {showAllPicker && (
        <div className="mt-2.5 p-3.5 rounded-2xl bg-surface-container-low border border-outline-variant/15 space-y-2.5 animate-fadeIn">
          <p className="text-[10px] font-bold text-on-surface-variant/70 uppercase tracking-wider">
            {language === 'es' ? 'Catálogo de estilos disponibles:' : 'Available climbing styles:'}
          </p>
          <div className="flex flex-wrap gap-2">
            {allDefinitions.map(def => {
              const isSelected = selectedStyleIds.includes(def.id);
              return (
                <button
                  key={def.id}
                  type="button"
                  onClick={() => toggleTag(def.id)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-[11px] sm:text-xs font-bold uppercase transition-all border ${
                    isSelected
                      ? `${def.bgClass} ${def.textClass} ${def.borderClass} font-black shadow-2xs`
                      : 'bg-surface-container-lowest text-on-surface-variant/70 border-outline-variant/15 hover:bg-surface-container-high'
                  }`}
                >
                  <ClimbingStyleSvgIcon id={def.id} className="w-4 h-4 shrink-0 select-none" />
                  <span>{def.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};

