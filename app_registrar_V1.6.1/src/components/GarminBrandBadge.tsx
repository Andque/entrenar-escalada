import React from 'react';

export interface GarminBadgeProps {
  className?: string;
  size?: 'sm' | 'md' | 'lg';
  variant?: 'badge' | 'button' | 'icon';
  url?: string;
  onClick?: () => void;
  title?: string;
}

/**
 * Garmin Official Connect IQ / Garmin Brand Assets & Guidelines Component
 * Conforming to:
 * - https://developer.garmin.com/gc-developer-program/overview/
 * - https://developer.garmin.com/brand-guidelines/connect-iq/
 * - https://developer.garmin.com/brand-guidelines/api-brand-guidelines/
 * - Garmin Developer API Brand Guidelines (PDF v6.30.2025)
 *
 * Rules applied from Official PDF:
 * 1. TITLE-LEVEL OR PRIMARY DISPLAYS: Position Garmin attribution directly beneath or adjacent to primary title.
 * 2. SECONDARY SCREENS: Historical/detail views must include Garmin attribution.
 * 3. DOWNSTREAM AND EXPORTED DATA: GPX/CSV must include Garmin attribution.
 * 4. AUTHENTICATING APPS: Use full name "Garmin Connect™", never abbreviate or truncate.
 * 5. Official Garmin Blue: #0071CE (Pantone 2935 C) and brand Delta triangle mark.
 */

/**
 * Authentic Garmin Triangle Delta brand mark
 */
export const GarminTriangleDelta: React.FC<{ className?: string; color?: string }> = ({
  className = 'w-4 h-4',
  color = 'currentColor'
}) => (
  <svg
    viewBox="0 0 48 48"
    fill={color}
    className={className}
    xmlns="http://www.w3.org/2000/svg"
    aria-hidden="true"
  >
    <polygon points="24,4 4,44 44,44" />
  </svg>
);

/**
 * Official Garmin Attribution Line complying with:
 * "TITLE-LEVEL OR PRIMARY DISPLAYS: Position the Garmin attribution directly beneath or adjacent to the primary title or heading"
 * "SECONDARY SCREENS: All uses of Garmin device-sourced data within detailed data views... must include a 'Garmin [device model]' attribution"
 */
export const GarminDeviceAttribution: React.FC<{
  deviceModel?: string;
  className?: string;
  showIcon?: boolean;
}> = ({
  deviceModel,
  className = '',
  showIcon = true
}) => {
  const modelText = deviceModel ? `Garmin ${deviceModel}` : 'Garmin';
  return (
    <div
      className={`inline-flex items-center gap-1.5 text-[11px] font-bold tracking-wide uppercase text-on-surface-variant/90 ${className}`}
      title={`Datos registrados con ${modelText}`}
    >
      {showIcon && (
        <span className="shrink-0 flex items-center justify-center w-3.5 h-3.5 text-[#0071CE]">
          <GarminTriangleDelta className="w-3 h-3" color="#0071CE" />
        </span>
      )}
      <span>{modelText}</span>
    </div>
  );
};

/**
 * Official Garmin Connect™ Badge
 */
export const GarminConnectBadge: React.FC<GarminBadgeProps> = ({
  className = '',
  size = 'md',
  url,
  onClick,
  title = 'Ver en Garmin Connect™'
}) => {
  const sizeClasses = {
    sm: 'px-2.5 py-1 text-[11px] gap-1.5 rounded-lg',
    md: 'px-3 py-1.5 text-xs gap-2 rounded-xl',
    lg: 'px-4 py-2 text-sm gap-2.5 rounded-2xl'
  }[size];

  const content = (
    <span
      className={`inline-flex items-center font-bold tracking-tight bg-[#000000] text-white hover:bg-[#1a1a1a] border border-[#333333] transition-all select-none shadow-xs group ${sizeClasses} ${className} ${
        url || onClick ? 'cursor-pointer active:scale-95 hover:border-[#0071CE]' : ''
      }`}
      title={title}
      aria-label={title}
      onClick={onClick}
    >
      {/* Official Garmin Delta symbol */}
      <span className="shrink-0 flex items-center justify-center">
        <svg
          viewBox="0 0 48 48"
          className={size === 'sm' ? 'w-3.5 h-3.5 text-[#0071CE]' : 'w-4 h-4 text-[#0071CE]'}
          fill="currentColor"
          xmlns="http://www.w3.org/2000/svg"
        >
          <polygon points="24,4 4,44 44,44" />
        </svg>
      </span>

      <span className="font-sans font-black tracking-wider text-[11px] uppercase text-white/95 group-hover:text-white">
        GARMIN <span className="font-normal text-white/80 lowercase tracking-normal">connect™</span>
      </span>

      {url && (
        <span className="material-symbols-outlined text-[13px] text-white/60 group-hover:text-white transition-colors ml-0.5">
          open_in_new
        </span>
      )}
    </span>
  );

  if (url) {
    return (
      <a
        href={url}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-block no-underline"
      >
        {content}
      </a>
    );
  }

  return content;
};
