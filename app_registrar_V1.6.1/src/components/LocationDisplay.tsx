interface LocationDisplayProps {
  location: {
    sector?: string;
    area?: string;
    town?: string;
    range?: string;
    country?: string;
  };
  className?: string;
  compact?: boolean;
  prominentArea?: boolean;
}

export default function LocationDisplay({ location, className = '', compact = false, prominentArea = false }: LocationDisplayProps) {
  if (!location || (!location.sector && !location.area && !location.town && !location.range && !location.country)) {
    return <span className={`text-on-surface-variant/50 italic ${className}`}>Sin ubicación</span>;
  }

  const { sector, area, town, range, country } = location;

  if (compact) {
    return (
      <div className={`flex flex-col min-w-0 max-w-full overflow-hidden ${className}`}>
        {(sector || (prominentArea && area)) && (
          <span className="font-black text-sm leading-tight text-on-surface mb-0.5 truncate block" title={`${sector || ''}${sector && prominentArea && area ? ' · ' : ''}${prominentArea && area ? area : ''}`}>
            {sector}{sector && prominentArea && area && ' · '}{prominentArea && area}
          </span>
        )}
        <div className="flex items-center gap-x-1 text-[10px] font-bold text-on-surface-variant/70 min-w-0 max-w-full overflow-hidden">
          <span className="truncate block min-w-0">
            {[
              !prominentArea ? area : null,
              town,
              range,
              country
            ].filter(Boolean).join(' · ')}
          </span>
        </div>
      </div>
    );
  }

  return (
    <div className={`flex flex-col ${className}`}>
      {(sector || (prominentArea && area)) && (
        <span className="font-black text-xl leading-tight text-on-surface mb-0.5">
          {sector}{sector && prominentArea && area && ' · '}{prominentArea && area}
        </span>
      )}
      
      <div className="flex flex-col gap-0.5">
        {!prominentArea ? (
          (area || town) && (
            <div className="text-sm font-bold text-on-surface-variant">
              {area}{area && town && <span className="mx-1 opacity-30 font-normal">/</span>}{town}
            </div>
          )
        ) : (
          town && (
            <div className="flex items-center gap-1.5 text-sm font-bold text-on-surface-variant">
              <span>{town}</span>
            </div>
          )
        )}
        
        {(range || country) && (
          <div className="flex items-center gap-1.5 text-xs font-semibold text-on-surface-variant/60 mt-0.5">
            {range && <span>{range}</span>}
            {range && country && <span className="opacity-30">-</span>}
            {country && <span>{country}</span>}
          </div>
        )}
      </div>
    </div>
  );
}
