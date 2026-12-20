export const DEFAULT_ACTIVITY_TYPES = [
  'Multilargo',
  'Clásica',
  'Deportiva',
  'Alpinismo',
  'Esquí de travesía',
  'Esquí alpino',
  'Andar',
  'Artificial',
  'Hielo',
  'Dry tooling',
  'Mixto',
  'Psicobloc',
  'Bloque',
  'Bicicleta',
  'Other'
];

export const ROPE_ACTIVITY_TYPES = [
  'Multilargo',
  'Clásica',
  'Deportiva',
  'Alpinismo',
  'Artificial',
  'Hielo',
  'Dry tooling',
  'Mixto'
];

export const GRADE_ACTIVITY_TYPES = [
  'Multilargo',
  'Clásica',
  'Deportiva',
  'Alpinismo',
  'Artificial',
  'Hielo',
  'Dry tooling',
  'Mixto',
  'Psicobloc',
  'Bloque'
];

export function isRopeActivity(type: string | undefined | null): boolean {
  if (!type || typeof type !== 'string') return false;
  const clean = type.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, '').trim();
  return ROPE_ACTIVITY_TYPES.some(rt => {
    const rtClean = rt.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, '').trim();
    return rtClean === clean;
  });
}

export const CLIMBING_GRADE_SYNONYMS = [
  'escalada', 'climb', 'climbing', 'boulder', 'bulder', 'sport', 'trad', 'rock', 'roca',
  'ferrata', 'cresta', 'arista', 'multipitch', 'psico', 'solo', 'dry', 'hielo', 'ice',
  'alpin', 'bloque', 'deportiva', 'clasica', 'multilargo', 'artificial', 'mixto',
  'rocodromo', 'indoor', 'pared', 'bigwall'
];

/**
 * Checks if an activity type natively uses technical grades (climbing, bouldering, mountaineering).
 * Non-climbing activities like 'Bicicleta', 'Andar', 'Senderismo', 'Esquí alpino', etc. return false.
 */
export function isGradeActivity(type: string | undefined | null): boolean {
  if (!type || typeof type !== 'string') return false;
  const clean = type.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, '').trim();

  // Explicit non-grade activities
  const nonGradeKeywords = [
    'bici', 'bike', 'cicli', 'andar', 'walk', 'sender', 'hike', 'trek', 
    'corr', 'run', 'trail', 'paseo', 'caminat', 'patin', 'kayak', 'remo', 'swim', 'natac', 'esquialpino'
  ];
  if (nonGradeKeywords.some(kw => clean.includes(kw))) {
    return false;
  }

  const matchesStandard = GRADE_ACTIVITY_TYPES.some(gt => {
    const gtClean = gt.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, '').trim();
    return gtClean === clean || clean.includes(gtClean);
  });
  if (matchesStandard) return true;

  return CLIMBING_GRADE_SYNONYMS.some(syn => clean.includes(syn));
}

/**
 * Checks if a grade string has real, meaningful content (not null, undefined, empty, or '-').
 */
export function hasMeaningfulGrade(grade: string | undefined | null): boolean {
  if (!grade || typeof grade !== 'string') return false;
  const trimmed = grade.trim();
  if (!trimmed) return false;
  const lower = trimmed.toLowerCase();
  return lower !== '-' && lower !== 'null' && lower !== 'undefined' && lower !== 'none' && lower !== 'n/a' && lower !== 'na' && lower !== 's/g' && lower !== 'sin grado';
}

/**
 * Determines whether the technical grade badge/card should be displayed for an activity.
 * Removes grade display for non-technical activities (such as Bicicleta or Andar).
 * Always permits display for climbing, mountaineering, or custom user activities with a meaningful grade.
 */
export function shouldDisplayGrade(type: string | undefined | null, grade: string | undefined | null): boolean {
  if (!hasMeaningfulGrade(grade)) return false;
  if (!type || typeof type !== 'string') return true;

  const clean = type.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, '').trim();
  const nonGradeKeywords = [
    'bici', 'bike', 'cicli', 'andar', 'walk', 'sender', 'hike', 'trek', 
    'corr', 'carr', 'run', 'trail', 'paseo', 'caminat', 'patin', 'kayak', 'remo', 'swim', 'natac', 'esquialpino'
  ];
  if (nonGradeKeywords.some(kw => clean.includes(kw))) {
    return false;
  }

  return true;
}

/**
 * Validates if the activity has a meaningful send ("encadene") status (e.g. redpoint, flash, onsight).
 * Returns false for empty, '-', 'null', 'undefined', 'no', 'none', 'ensayo', 'intento', or falsy values.
 */
export function isValidSent(sent: string | undefined | null): boolean {
  if (!sent || typeof sent !== 'string') return false;
  const s = sent.trim().toLowerCase();
  if (s === '' || s === '-' || s === 'null' || s === 'undefined' || s === 'no' || s === 'none' || s === 'false' || s === 'ensayo' || s === 'intento' || s === 'caida' || s === 'caída') {
    return false;
  }
  return true;
}

export const ACTIVITY_COLORS: Record<string, string> = {
  'Alpinismo': '#65a30d',       // Lima (Lime 600)
  'Andar': '#16a34a',           // Verde (Green 600)
  'Artificial': '#64748b',      // Gris Pizarra (Slate 500)
  'Bicicleta': '#ea580c',       // Naranja (Orange 600)
  'Bloque': '#d97706',          // Amarillo Ámbar (Amber 600)
  'Clásica': '#b45309',         // Marrón Tierra (Amber 700)
  'Deportiva': '#e11d48',       // Rojo Carmesí (Rose 600)
  'Dry tooling': '#64748b',     // Gris Acero (Slate 500)
  'Esquí alpino': '#2563eb',    // Azul Eléctrico (Blue 600)
  'Esquí de travesía': '#0d9488', // Verde Azulado (Teal 600)
  'Hielo': '#0284c7',           // Azul Celeste Vibrante (Sky 600)
  'Mixto': '#9333ea',           // Púrpura / Morado (Purple 600)
  'Multilargo': '#ec4899',      // Rosa Fucsia (Pink 500)
  'Psicobloc': '#0891b2',       // Turquesa Oscuro (Cyan 600)
  'Other': '#d97706',           // Ocre / Mostaza (Amber 600)
  'Otro': '#d97706'             // Ocre / Mostaza (Alias for translation)
};
