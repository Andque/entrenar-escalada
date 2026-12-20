import React from 'react';

export interface ClimbingStyleSvgProps {
  className?: string;
  size?: number | string;
}

/**
 * Highly representative, climbing-specific vector icons for styles and features.
 * Designed on a 24x24 grid with crisp lines and authentic climbing silhouettes.
 */

// 1. FISURA (Crack / Finger & Hand Crack)
export const SvgFisura: React.FC<ClimbingStyleSvgProps> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 24 24" fill="currentColor" className={className}>
    <path d="M3 2h4v20H3V2zm14 0h4v20h-4V2zm-8 6a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v8a1 1 0 0 1-1 1H10a1 1 0 0 1-1-1V8z"/>
  </svg>
);

// 2. OFFWIDTH (Wide Crack)
export const SvgOffwidth: React.FC<ClimbingStyleSvgProps> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 24 24" fill="currentColor" className={className}>
    <path d="M2 2h3v20H2V2zm17 0h3v20h-3V2zM7 5a1 1 0 0 1 1-1h3a1 1 0 0 1 1 1v6a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1V5zm5 8a1 1 0 0 1 1-1h3a1 1 0 0 1 1 1v6a1 1 0 0 1-1 1h-3a1 1 0 0 1-1-1v-6z"/>
  </svg>
);

// 3. CHIMENEA (Chimney / Classic Stemming Slot)
export const SvgChimenea: React.FC<ClimbingStyleSvgProps> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 24 24" fill="currentColor" className={className}>
    <path d="M2 2h4v20H2V2zm16 0h4v20h-4V2zM10 7.5L6.5 12 10 16.5V14h4v2.5l3.5-4.5L14 7.5V10h-4V7.5z"/>
  </svg>
);

// 4. BAVARESA (Layback / Dülfer)
export const SvgBavaresa: React.FC<ClimbingStyleSvgProps> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <path d="M7 3v18" />
    <path d="M7 4l9 8-9 8" />
  </svg>
);

// 5. DIEDRO (Dihedral / Inside 90° Corner): Two rock faces meeting at an internal corner angle with isometric perspective
export const SvgDiedro: React.FC<ClimbingStyleSvgProps> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
    {/* Central dihedral spine */}
    <path d="M12 2v20" strokeWidth="2.4" />
    {/* Left dihedral wall (angled isometric plane) */}
    <path d="M3 5.5L12 2v20L3 18.5z" fill="currentColor" fillOpacity="0.25" strokeWidth="1.8" />
    {/* Right dihedral wall */}
    <path d="M21 5.5L12 2v20l9-3.5z" fill="currentColor" fillOpacity="0.08" strokeWidth="1.8" />
    {/* 90-degree corner angle indicator inside */}
    <path d="M8.5 12.5l3.5-1.5 3.5 1.5" strokeWidth="1.6" strokeLinecap="round" />
  </svg>
);

// 6. ADHERENCIA (Slab Smearing / Friction): Climbing shoe sole smearing on a sloping rock slab with friction rays
export const SvgAdherencia: React.FC<ClimbingStyleSvgProps> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
    {/* Sloping slab baseline */}
    <path d="M2 19L20 7" strokeWidth="2.4" strokeLinecap="round" />
    {/* Rock mass below */}
    <path d="M2 19L20 7v13H2z" fill="currentColor" fillOpacity="0.18" strokeWidth="0" />
    {/* Climbing shoe smearing on slab */}
    <path d="M9 14.3l3-2.5 4 1-1.5 2.8-5.5-.3z" fill="currentColor" fillOpacity="0.6" strokeWidth="1.8" strokeLinejoin="round" />
    {/* Friction grip vibration rays */}
    <path d="M7 11l-2-2M11 8l-1.5-2.5M16 6l-1-2.5" strokeWidth="1.6" strokeLinecap="round" />
  </svg>
);

// 7. PLACA (Slab / Compact Face)
export const SvgPlaca: React.FC<ClimbingStyleSvgProps> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <path d="M16 7V4a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v12a1 1 0 0 0 1 1h3" />
    <rect x="8" y="7" width="12" height="14" rx="1" />
  </svg>
);

// 8. TECHO (Roof / Horizontal Ceiling)
export const SvgTecho: React.FC<ClimbingStyleSvgProps> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 24 24" fill="currentColor" className={className}>
    <path d="M2 2h20v8H10v12H2V2zm11 11h6v2h-6v-2zm2 4h4v2h-4v-2z"/>
  </svg>
);

// 9. DESPLOME (Overhang / Steep Wall)
export const SvgDesplome: React.FC<ClimbingStyleSvgProps> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 24 24" fill="currentColor" className={className}>
    <path d="M22 3H8L3 14v7h4v-5l4-9h11V3z"/>
  </svg>
);

// 10. CHORRERAS (Tufas / Sinuous Columns)
export const SvgChorreras: React.FC<ClimbingStyleSvgProps> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 24 24" fill="currentColor" className={className}>
    <path d="M8 2h8c0 3-3 4.5-3 7s4 4 4 6-3 4-3 7H8c0-3 3-4 3-7s-4-3.5-4-6 3-4 0-7z"/>
  </svg>
);

// 11. CANALIZOS (Runnels / Lapiaz)
export const SvgCanalizos: React.FC<ClimbingStyleSvgProps> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" className={className}>
    <path d="M6 3c1.2 5.5-1.2 12.5 0 18" />
    <path d="M12 2c1.2 6-1.2 14 0 20" />
    <path d="M18 3c1.2 5.5-1.2 12.5 0 18" />
  </svg>
);

// 12. REGLETAS (Crimps / Hangboard / Crimp rung): Presa tipo regleta
export const SvgRegletas: React.FC<ClimbingStyleSvgProps> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 24 24" fill="currentColor" className={className}>
    <path fillRule="evenodd" clipRule="evenodd" d="M3 6C3 4.89543 3.89543 4 5 4H19C20.1046 4 21 4.89543 21 6V18C21 19.1046 20.1046 20 19 20H5C3.89543 20 3 19.1046 3 18V6ZM6 7C5.44772 7 5 7.44772 5 8V11C5 11.5523 5.44772 12 6 12H18C18.5523 12 19 11.5523 19 11V8C19 7.44772 18.5523 7 18 7H6Z" />
  </svg>
);

// 13. ROMOS (Slopers / Rounded Holds)
export const SvgRomos: React.FC<ClimbingStyleSvgProps> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <path d="M3 18h18" />
    <path d="M5 18C5 10 8 6 12 6s7 4 7 12" />
  </svg>
);

// 14. PINZAS (Pinches / Pinch Grip)
export const SvgPinzas: React.FC<ClimbingStyleSvgProps> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <path d="M12 3v18" />
    <path d="M5 9l4 3-4 3" />
    <path d="M19 9l-4 3 4 3" />
  </svg>
);

// 15. POCKETS (Pockets / Monos / Bidedos): Classic pocket hole / radio_button_checked climbing pocket
export const SvgPockets: React.FC<ClimbingStyleSvgProps> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
    {/* Outer pocket contour ring */}
    <circle cx="12" cy="12" r="9" fill="currentColor" fillOpacity="0.18" strokeWidth="2" />
    {/* Deep inner pocket core */}
    <circle cx="12" cy="12" r="4.5" fill="currentColor" strokeWidth="0" />
    {/* Inner shadow/depth ring */}
    <circle cx="12" cy="12" r="4.5" stroke="currentColor" strokeWidth="1.5" />
  </svg>
);

// 16. DINAMICO (Dyno / Dynamic Leap): Classic dynamic lightning bolt (rayo / bolt)
export const SvgDinamico: React.FC<ClimbingStyleSvgProps> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
    {/* Dynamic lightning bolt */}
    <path d="M13 2L3 14h9l-1 8 10-12h-9l1-8z" fill="currentColor" fillOpacity="0.25" strokeWidth="2" strokeLinejoin="round" />
  </svg>
);

// 17. EXPUESTA (Exposed / Runout / Dangerous): High warning triangle with long runout fall line & broken protection
export const SvgExpuesta: React.FC<ClimbingStyleSvgProps> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
    {/* Warning hazard triangle */}
    <path d="M12 2L2 20h20L12 2z" fill="currentColor" fillOpacity="0.18" strokeWidth="2.2" strokeLinejoin="round" />
    {/* Exclamation bolt mark inside */}
    <path d="M12 8v5" strokeWidth="2.4" strokeLinecap="round" />
    <circle cx="12" cy="16.5" r="1.3" fill="currentColor" strokeWidth="0" />
  </svg>
);

// 18. HIGHBALL (Highball Boulder): Massive tall boulder with height scale marker & crashpad at base
export const SvgHighball: React.FC<ClimbingStyleSvgProps> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
    {/* Massive tall boulder silhouette */}
    <path d="M7 4h10l4 8-2 9H5L3 12 7 4z" fill="currentColor" fillOpacity="0.22" strokeWidth="2" strokeLinejoin="round" />
    {/* Crashpad at the bottom */}
    <rect x="6" y="20" width="12" height="2" rx="0.5" fill="currentColor" strokeWidth="1.2" />
    {/* Height upward arrow marker */}
    <path d="M12 16V8M9.5 10.5L12 8l2.5 2.5" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

// 19. TECNICO (Technical / Precision Footwork & Moves): Precision target crosshair
export const SvgTecnico: React.FC<ClimbingStyleSvgProps> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <circle cx="12" cy="12" r="8" strokeWidth="2" />
    <path d="M12 2v3M12 19v3M2 12h3M19 12h3" strokeWidth="2.2" />
    <circle cx="12" cy="12" r="2.5" fill="currentColor" strokeWidth="0" />
  </svg>
);

// 20. RESISTENCIA (Endurance / Continuous Stamina / Pila)
export const SvgResistencia: React.FC<ClimbingStyleSvgProps> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <rect x="6" y="5" width="12" height="16" rx="2" />
    <path d="M10 2h4" />
    <path d="M13 9l-3 4h4l-2 5" />
  </svg>
);

// 21. BLOQUE (Boulder / Bouldery Moves / Faceted Rock Block): Faceted 3D boulder rock block
export const SvgBloque: React.FC<ClimbingStyleSvgProps> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <path d="M7 4l10-1 5 7-4 11H6L2 13 7 4z" fill="currentColor" fillOpacity="0.18" strokeWidth="2" strokeLinejoin="round" />
    <path d="M7 4l5 8 6 9" strokeWidth="1.8" />
    <path d="M12 12l10-2" strokeWidth="1.8" />
    <path d="M12 12L2 13" strokeWidth="1.8" />
  </svg>
);

/**
 * Helper to render the matching Climbing Style SVG by tag id.
 */
export const ClimbingStyleSvgIcon: React.FC<{ id: string; className?: string }> = ({ id, className = 'w-5 h-5' }) => {
  switch (id) {
    case 'fisura':
      return <SvgFisura className={className} />;
    case 'offwidth':
      return <SvgOffwidth className={className} />;
    case 'chimenea':
      return <SvgChimenea className={className} />;
    case 'bavaresa':
      return <SvgBavaresa className={className} />;
    case 'diedro':
      return <SvgDiedro className={className} />;
    case 'adherencia':
      return <SvgAdherencia className={className} />;
    case 'placa':
      return <SvgPlaca className={className} />;
    case 'techo':
      return <SvgTecho className={className} />;
    case 'desplome':
      return <SvgDesplome className={className} />;
    case 'chorreras':
      return <SvgChorreras className={className} />;
    case 'canalizos':
      return <SvgCanalizos className={className} />;
    case 'regletas':
      return <SvgRegletas className={className} />;
    case 'romos':
      return <SvgRomos className={className} />;
    case 'pinzas':
      return <SvgPinzas className={className} />;
    case 'pockets':
      return <SvgPockets className={className} />;
    case 'dinamico':
      return <SvgDinamico className={className} />;
    case 'expuesta':
      return <SvgExpuesta className={className} />;
    case 'highball':
      return <SvgHighball className={className} />;
    case 'tecnico':
      return <SvgTecnico className={className} />;
    case 'resistencia':
      return <SvgResistencia className={className} />;
    case 'bloque':
      return <SvgBloque className={className} />;
    default:
      return <SvgFisura className={className} />;
  }
};
