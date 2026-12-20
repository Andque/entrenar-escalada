import { normalizeSearchString } from './activityUtils';

export interface StyleLocalizedText {
  es: string;
  en: string;
  fr: string;
}

export interface ClimbingStyleTag {
  id: string;
  label: string;
  alias?: string;
  category: 'crack' | 'feature' | 'technique' | 'protection' | 'general';
  description?: StyleLocalizedText;
  bgClass: string;
  textClass: string;
  borderClass: string;
  icon?: string;
}

export interface StyleDefinition {
  id: string;
  label: string;
  alias?: string;
  category: 'crack' | 'feature' | 'technique' | 'protection' | 'general';
  description: StyleLocalizedText;
  bgClass: string;
  textClass: string;
  borderClass: string;
  icon?: string;
  patterns: RegExp[];
}

export const STYLE_DEFINITIONS: StyleDefinition[] = [
  // FISURAS & CRACK CLIMBING
  {
    id: 'offwidth',
    label: 'Offwidth',
    alias: 'Wide Crack',
    category: 'crack',
    description: {
      es: 'Fisura intermedia: demasiado ancha para un empotramiento de mano o puño, pero demasiado estrecha para entrar el cuerpo entero. Requiere técnicas exigentes de empotramiento de brazo (arm-bar), rodilla, muslo o heel-toe.',
      en: 'Wide crack too large for hand or fist jams, but too narrow for full body chimneying. Demands strenuous arm-bar, knee, stack, or heel-toe techniques.',
      fr: 'Fissure trop large pour un verrou de poing mais trop étroite pour le corps entier. Nécessite des verrous de bras, genou ou cuisse.'
    },
    bgClass: 'bg-orange-500/20 dark:bg-orange-500/25',
    textClass: 'text-orange-700 dark:text-orange-300',
    borderClass: 'border-orange-500/40 dark:border-orange-500/50',
    icon: 'splitscreen',
    patterns: [
      /\b(off-?widths?|off width|ow|fisura ancha|fisuras anchas)\b/i
    ]
  },
  {
    id: 'chimenea',
    label: 'Chimenea',
    alias: 'Chimney / Stemming',
    category: 'crack',
    description: {
      es: 'Hendidura profunda o canal muy ancho donde cabe el cuerpo entero. Se escala mediante oposición y fricción de espalda, pies y manos contra las paredes opuestas.',
      en: 'A wide opening or fissure large enough to fit the entire body. Climbed using body opposition, bridging, and back-and-foot friction against opposing rock faces.',
      fr: 'Fissure très large où le corps entier pénètre. Progression en opposition dos et pieds entre les parois rocheuses.'
    },
    bgClass: 'bg-amber-600/20 dark:bg-amber-600/25',
    textClass: 'text-amber-800 dark:text-amber-300',
    borderClass: 'border-amber-600/40 dark:border-amber-600/50',
    icon: 'view_column',
    patterns: [
      /\b(chimeneas?|chimneys?|canalizo chimenea)\b/i
    ]
  },
  {
    id: 'fisura',
    label: 'Fisura',
    alias: 'Crack Climbing',
    category: 'crack',
    description: {
      es: 'Escalada por fisuras o hendiduras en la roca utilizando técnicas de empotramiento de dedos (finger lock), manos (hand jam) o pies.',
      en: 'Climbing along rock cracks and fissures using finger locks, hand jams, ring locks, and precise foot jams.',
      fr: 'Escalade en fissure rocheuse utilisant des verrous de doigts, de mains ou de pieds.'
    },
    bgClass: 'bg-amber-500/20 dark:bg-amber-500/25',
    textClass: 'text-amber-700 dark:text-amber-300',
    borderClass: 'border-amber-500/40 dark:border-amber-500/50',
    icon: 'straighten',
    patterns: [
      /\b(fisuras?|grietas?|cracks?|finger crack|hand crack|fist crack|fisuritas?|fisurotes?|empotres?|empotramientos?)\b/i
    ]
  },
  {
    id: 'bavaresa',
    label: 'Bavaresa',
    alias: 'Layback / Dülfer',
    category: 'technique',
    description: {
      es: 'Técnica de escalada en fisuras o lajas donde se tracciona lateralmente con los brazos hacia un lado y se empuja firmemente con los pies en la pared contraria en oposición.',
      en: 'Layback (Dülfer) technique on flakes and cracks: pulling laterally with hands while pushing feet against the opposing face.',
      fr: 'Technique Dülfer (layback) sur fissure ou écaille : traction latérale des bras et poussée opposée des pieds en adhérence.'
    },
    bgClass: 'bg-purple-500/20 dark:bg-purple-500/25',
    textClass: 'text-purple-700 dark:text-purple-300',
    borderClass: 'border-purple-500/40 dark:border-purple-500/50',
    icon: 'trending_up',
    patterns: [
      /\b(bavaresas?|bavaresi?|laybacks?|dulfer|dülfer)\b/i
    ]
  },
  {
    id: 'diedro',
    label: 'Diedro',
    alias: 'Dihedral / Corner',
    category: 'feature',
    description: {
      es: 'Estructura en ángulo de 90° formada por la unión de dos paños de roca en forma de libro abierto. Se progresa comúnmente en oposición, bavaresa o empotramientos.',
      en: 'An inside corner formed by two meeting rock faces (open book). Climbed using bridging, stemming, and crack techniques.',
      fr: 'Dièdre en livre ouvert formé par deux parois rocheuses. Progression en opposition, verrous et adhérence.'
    },
    bgClass: 'bg-indigo-500/20 dark:bg-indigo-500/25',
    textClass: 'text-indigo-700 dark:text-indigo-300',
    borderClass: 'border-indigo-500/40 dark:border-indigo-500/50',
    icon: 'turn_right',
    patterns: [
      /\b(diedros?|dihedrals?|dihedros?|corners?)\b/i
    ]
  },

  // FORMAS DE PARED Y ESTRUCTURAS
  {
    id: 'adherencia',
    label: 'Adherencia',
    alias: 'Slab Smearing / Friction',
    category: 'technique',
    description: {
      es: 'Escalada sobre placas tumbadas o lisas sin apenas presas de mano, confiando en la fricción de la goma de los pies, la relajación de tobillos y el equilibrio del centro de gravedad.',
      en: 'Friction and smearing on low-angle slabs with few handholds, relying on shoe rubber friction, ankle flexibility, and balance.',
      fr: 'Escalade en adhérence sur dalles lisses ou couchées, basée sur la friction des chaussons et la gestion du centre de gravité.'
    },
    bgClass: 'bg-teal-500/20 dark:bg-teal-500/25',
    textClass: 'text-teal-700 dark:text-teal-300',
    borderClass: 'border-teal-500/40 dark:border-teal-500/50',
    icon: 'do_not_step',
    patterns: [
      /\b(adherencias?|friccion|fricción|smears?|smearing)\b/i
    ]
  },
  {
    id: 'placa',
    label: 'Placa',
    alias: 'Slab / Face Climbing',
    category: 'feature',
    description: {
      es: 'Muro de roca vertical o tumbado, plano y compacto con agarres pequeños y gran exigencia de precisión y lectura de pies.',
      en: 'A vertical or gentle compact rock face with subtle crimps and high demand for footwork accuracy.',
      fr: 'Dalle ou mur compact avec petites prises, exigeant une grande précision technique de pieds.'
    },
    bgClass: 'bg-slate-500/20 dark:bg-slate-500/25',
    textClass: 'text-slate-700 dark:text-slate-300',
    borderClass: 'border-slate-500/40 dark:border-slate-500/50',
    icon: 'crop_portrait',
    patterns: [
      /\b(placas?|slabs?|muro de placa|placa vertical|placa tumbada)\b/i
    ]
  },
  {
    id: 'techo',
    label: 'Techo',
    alias: 'Roof Climbing',
    category: 'feature',
    description: {
      es: 'Sección completamente horizontal o casi horizontal del muro donde la escalada se realiza en posición invertida, suspendido mirando hacia arriba.',
      en: 'A horizontal or near-horizontal rock ceiling where climbing is performed inverted / looking upward with massive core tension.',
      fr: 'Plafond rocheux horizontal imposant une escalade suspendue à l\'horizontale avec gainage extrême.'
    },
    bgClass: 'bg-rose-500/20 dark:bg-rose-500/25',
    textClass: 'text-rose-700 dark:text-rose-300',
    borderClass: 'border-rose-500/40 dark:border-rose-500/50',
    icon: 'roofing',
    patterns: [
      /\b(techos?|roofs?|gran techo)\b/i
    ]
  },
  {
    id: 'desplome',
    label: 'Desplome',
    alias: 'Overhang / Steep',
    category: 'feature',
    description: {
      es: 'Muro desplomado con inclinación superior a 90° (extraplomo). Exige fuerza de brazos, tensión corporal en el core y técnica de ganchos de talón y empeine.',
      en: 'Overhanging steep rock (>90°). Requires arm strength, core body tension, heel hooks, and toe hooks.',
      fr: 'Mur en dévers ou extraplomb (>90°). Exige force des bras, gainage et crochetages talon/pointe.'
    },
    bgClass: 'bg-red-500/20 dark:bg-red-500/25',
    textClass: 'text-red-700 dark:text-red-300',
    borderClass: 'border-red-500/40 dark:border-red-500/50',
    icon: 'call_made',
    patterns: [
      /\b(desplomes?|desplomad[oa]s?|overhangs?|overhanging|bovedas?|bóvedas?|cuevas?)\b/i
    ]
  },
  {
    id: 'chorreras',
    label: 'Chorreras',
    alias: 'Tufas / Columns',
    category: 'feature',
    description: {
      es: 'Formaciones calcáreas sinuosas y cilíndricas creadas por la filtración del agua (tufas). Permiten pinzar con fuerza, apoyar pies en 3D y empotramientos de rodilla.',
      en: 'Sinuous limestone columns and tufas created by mineral water seepage. Enable powerful pinches, knee-bars, and 3D movement.',
      fr: 'Colonnettes et concrétions calcaires (tufas). Permettent des pinces puissantes et des coincements de genou.'
    },
    bgClass: 'bg-cyan-500/20 dark:bg-cyan-500/25',
    textClass: 'text-cyan-700 dark:text-cyan-300',
    borderClass: 'border-cyan-500/40 dark:border-cyan-500/50',
    icon: 'water_drop',
    patterns: [
      /\b(chorreras?|tufas?|columnas? de roca)\b/i
    ]
  },
  {
    id: 'canalizos',
    label: 'Canalizos',
    alias: 'Runnels / Lapiaz',
    category: 'feature',
    description: {
      es: 'Acanaladuras verticales labradas en la roca por el agua de lluvia (lapiaz). Típicos en calizas de montaña o granito, se escalan pellizcando los lomos o encajando los pies.',
      en: 'Water-eroded vertical runnels and grooves in limestone or granite. Climbed by pinching ridges or wedging shoe rands.',
      fr: 'Cannelures verticales et rigoles creusées par le ruissellement. Escalade en pinçant les arêtes et calant les pieds.'
    },
    bgClass: 'bg-emerald-500/20 dark:bg-emerald-500/25',
    textClass: 'text-emerald-700 dark:text-emerald-300',
    borderClass: 'border-emerald-500/40 dark:border-emerald-500/50',
    icon: 'view_column',
    patterns: [
      /\b(canalizos?|runnels?|goteras?|acanaladuras?)\b/i
    ]
  },

  // TIPOS DE PRESA Y AGARRES
  {
    id: 'regletas',
    label: 'Regletas',
    alias: 'Crimps / Edges',
    category: 'technique',
    description: {
      es: 'Agarres estrechos y planos (crimps) donde solo apoyan las puntas o primeras falanges de los dedos, escalando en arqueo, semiarqueo o extensión.',
      en: 'Small, flat rock edges (crimps) holding only the fingertips or first phalanges, requiring crimping or half-crimp strength.',
      fr: 'Petites réglettes planes pour le bout des doigts nécessitant préhension arquée ou semi-arquée.'
    },
    bgClass: 'bg-blue-500/20 dark:bg-blue-500/25',
    textClass: 'text-blue-700 dark:text-blue-300',
    borderClass: 'border-blue-500/40 dark:border-blue-500/50',
    icon: 'density_medium',
    patterns: [
      /\b(regletas?|crimps?|regleteo|crimpado)\b/i
    ]
  },
  {
    id: 'romos',
    label: 'Romos',
    alias: 'Slopers',
    category: 'technique',
    description: {
      es: 'Agarres redondeados y lisos sin reborde positivo (slopers). Exigen máxima superficie de contacto de la palma, fuerza de muñeca y colocación del cuerpo bajo la presa.',
      en: 'Slopers: sloping, rounded holds with no incut lip. Rely on maximum hand friction, wrist strength, and body positioning directly beneath the hold.',
      fr: 'Prises fuyantes et arrondies (plats/slopers) demandant une adhérence maximale de la paume et un bon placement du bassin.'
    },
    bgClass: 'bg-amber-600/20 dark:bg-amber-600/25',
    textClass: 'text-amber-800 dark:text-amber-300',
    borderClass: 'border-amber-600/40 dark:border-amber-600/50',
    icon: 'circle',
    patterns: [
      /\b(romos?|slopers?|cantos romos|agarres romos)\b/i
    ]
  },
  {
    id: 'pinzas',
    label: 'Pinzas',
    alias: 'Pinch Grips',
    category: 'technique',
    description: {
      es: 'Agarres que se sujetan comprimiendo el pulgar contra los demás dedos en oposición para crear agarre sobre aristas o protuberancias.',
      en: 'Pinch holds gripped by squeezing the thumb in opposition to the other fingers on ribs or protruding features.',
      fr: 'Prises en pince tenues en opposant le pouce aux autres doigts sur des bosses ou arêtes.'
    },
    bgClass: 'bg-lime-600/20 dark:bg-lime-600/25',
    textClass: 'text-lime-800 dark:text-lime-300',
    borderClass: 'border-lime-600/40 dark:border-lime-600/50',
    icon: 'pan_tool',
    patterns: [
      /\b(pinzas?|pinchs?|pinches)\b/i
    ]
  },
  {
    id: 'pockets',
    label: 'Pockets / Monos',
    alias: 'Pockets / Finger Holes',
    category: 'technique',
    description: {
      es: 'Agujeros redondeados o elípticos en la roca donde entran uno (monodedo), dos (bidedo) o tres dedos.',
      en: 'Holes in the rock accommodating one (monodoigt), two (two-finger pocket), or three fingers.',
      fr: 'Trous dans la roche (monodoigts, bidoigts ou tridoigts) typiques de certaines falaises calcaires ou conglomérats.'
    },
    bgClass: 'bg-sky-500/20 dark:bg-sky-500/25',
    textClass: 'text-sky-700 dark:text-sky-300',
    borderClass: 'border-sky-500/40 dark:border-sky-500/50',
    icon: 'radio_button_checked',
    patterns: [
      /\b(monodedos?|bidedos?|tridedos?|pockets?|agujeros?|buzon|buzones|buzón)\b/i
    ]
  },
  {
    id: 'dinamico',
    label: 'Dinámico',
    alias: 'Dynos / Dynamic Moves',
    category: 'technique',
    description: {
      es: 'Movimientos explosivos o lanzamientos (dynos) que aprovechan el balanceo, el impulso de piernas y la inercia para alcanzar presas lejanas.',
      en: 'Explosive jumps or dynamic deadpoints utilizing momentum and leg drive to latch distant target holds.',
      fr: 'Mouvements dynamiques ou jetés (dynos) utilisant l\'inertie et la poussée des jambes pour atteindre des prises éloignées.'
    },
    bgClass: 'bg-pink-500/20 dark:bg-pink-500/25',
    textClass: 'text-pink-700 dark:text-pink-300',
    borderClass: 'border-pink-500/40 dark:border-pink-500/50',
    icon: 'bolt',
    patterns: [
      /\b(dynos?|lances?|dinamicos?|dinámicos?)\b/i
    ]
  },
  {
    id: 'tecnico',
    label: 'Técnico',
    alias: 'Technical Climbing',
    category: 'technique',
    description: {
      es: 'Escalada de máxima precisión y sutileza donde priman la lectura de vía, el equilibrio, micro-apoyos y la colocación milimétrica de pies sobre la fuerza bruta.',
      en: 'Delicate and highly technical climbing prioritizing precise foot placement, body alignment, and rock reading over raw power.',
      fr: 'Escalade technique de grande précision privilégiant la finesse des pieds, l\'équilibre et la lecture du rocher.'
    },
    bgClass: 'bg-indigo-500/20 dark:bg-indigo-500/25',
    textClass: 'text-indigo-700 dark:text-indigo-300',
    borderClass: 'border-indigo-500/40 dark:border-indigo-500/50',
    icon: 'tune',
    patterns: [
      /\b(t[eé]cnic[oa]s?|technical|escalada t[eé]cnica|muy t[eé]cnic[oa]|de pies|pie fino|precisi[oó]n|precis[oa]s?|micro apoyos)\b/i
    ]
  },
  {
    id: 'resistencia',
    label: 'Resistencia',
    alias: 'Endurance / Pump',
    category: 'technique',
    description: {
      es: 'Vía larga y continuada con dificultad sostenida y sin reposos claros, que exige gran resistencia láctica y aguante en los antebrazos (pila).',
      en: 'Long, sustained climbing without solid resting positions, requiring high forearm endurance and lactic acid tolerance.',
      fr: 'Voie longue et soutenue sans repos évidents, réclamant une grande résistance et continuité dans les avant-bras.'
    },
    bgClass: 'bg-emerald-500/20 dark:bg-emerald-500/25',
    textClass: 'text-emerald-700 dark:text-emerald-300',
    borderClass: 'border-emerald-500/40 dark:border-emerald-500/50',
    icon: 'all_inclusive',
    patterns: [
      /\b(resistencias?|resistente|resis|continuidad|continua|pump|pumped|antebrazo inflado|mucha pila|sin reposos?|escalada continua)\b/i
    ]
  },
  {
    id: 'bloque',
    label: 'Bloque',
    alias: 'Bouldery / Crux',
    category: 'technique',
    description: {
      es: 'Vía o sección caracterizada por movimientos muy duros, potentes y concentrados en pocos metros (crux explosivo).',
      en: 'Bouldery style route featuring very powerful, concentrated crux moves over a short sequence.',
      fr: 'Style bloc avec des mouvements très durs et concentrés sur une courte section (crux explosif).'
    },
    bgClass: 'bg-amber-700/20 dark:bg-amber-700/25',
    textClass: 'text-amber-900 dark:text-amber-300',
    borderClass: 'border-amber-700/40 dark:border-amber-700/50',
    icon: 'category',
    patterns: [
      /\b(bloques?|boulders?|bouldering|bouldery|bloquero|bloquera|pasos? de bloque|crux a bloque|secci[oó]n de bloque|movimientos duros)\b/i
    ]
  },

  // EXPOSICIÓN Y CARÁCTER
  {
    id: 'expuesta',
    label: 'Expuesta',
    alias: 'Runout / Exposed',
    category: 'general',
    description: {
      es: 'Vía con seguros alejados (runouts), seguros precarios o riesgo de caídas peligrosas que exigen un alto compromiso psicológico y control mental.',
      en: 'Exposed climb with long distances between protection (runouts), marginal gear, or severe fall potential demanding high mental focus.',
      fr: 'Voie engagée ou exposée avec points espacés (runouts) et potentiel de chute dangereuse nécessitant un mental solide.'
    },
    bgClass: 'bg-rose-500/20 dark:bg-rose-500/25',
    textClass: 'text-rose-700 dark:text-rose-300',
    borderClass: 'border-rose-500/40 dark:border-rose-500/50',
    icon: 'warning',
    patterns: [
      /\b(expuest[oa]s?|expo|alejes?|alejada?s?|alejado?s?|alejan|run-?outs?|run out|mala ca[ií]da|ca[ií]da mala|peligros[oa]s?|mal protegid[oa]s?|mal asegurad[oa]s?)\b/i
    ]
  },
  {
    id: 'highball',
    label: 'Highball',
    alias: 'Highball Boulder',
    category: 'general',
    description: {
      es: 'Bloque de gran altura donde una caída desde la parte superior entraña alto riesgo o equivale a escalar una vía sin cuerda.',
      en: 'A tall boulder problem where falling from the top zone carries high hazard, bridging the gap between bouldering and soloing.',
      fr: 'Bloc de grande hauteur où une chute du sommet présente un risque majeur, proche du solo.'
    },
    bgClass: 'bg-red-600/20 dark:bg-red-600/25',
    textClass: 'text-red-800 dark:text-red-300',
    borderClass: 'border-red-600/40 dark:border-red-600/50',
    icon: 'vertical_align_top',
    patterns: [
      /\b(highball|high-ball|high ball|bloque alto)\b/i
    ]
  }
];

export const CLIMBING_STYLES_SETTINGS_KEY = 'climbing_styles_detection_enabled';

/**
 * Check if climbing styles detection is enabled in user settings / localStorage
 */
export function isStyleDetectionEnabled(): boolean {
  if (typeof window === 'undefined') return true;
  return localStorage.getItem(CLIMBING_STYLES_SETTINGS_KEY) !== 'false';
}

/**
 * Toggle or set style detection setting
 */
export function setStyleDetectionEnabled(enabled: boolean): void {
  if (typeof window === 'undefined') return;
  localStorage.setItem(CLIMBING_STYLES_SETTINGS_KEY, enabled ? 'true' : 'false');
  window.dispatchEvent(new CustomEvent('climbing-styles-setting-changed', { detail: { enabled } }));
}

/**
 * Get definition by style ID
 */
export function getStyleDefinitionById(id: string): StyleDefinition | undefined {
  return STYLE_DEFINITIONS.find(s => s.id === id);
}

/**
 * Get all available style definitions
 */
export function getAllStyleDefinitions(): StyleDefinition[] {
  return STYLE_DEFINITIONS;
}

/**
 * Extracts style/feature tags ONLY from activity notes/comments (or manual tag list)
 */
export function detectClimbingStyles(activity: any, manualSelection?: string[]): ClimbingStyleTag[] {
  if (!activity && !manualSelection) return [];

  // If explicit manual tags are provided or stored on the activity
  const activeIds = manualSelection || (Array.isArray(activity?.climbingStyles) ? activity.climbingStyles : null);
  
  if (activeIds && Array.isArray(activeIds)) {
    const list: ClimbingStyleTag[] = [];
    for (const id of activeIds) {
      const def = getStyleDefinitionById(id);
      if (def) {
        list.push({
          id: def.id,
          label: def.label,
          alias: def.alias,
          category: def.category,
          description: def.description,
          bgClass: def.bgClass,
          textClass: def.textClass,
          borderClass: def.borderClass,
          icon: def.icon
        });
      }
    }
    return list;
  }

  // Check if automatic detection is disabled
  if (!isStyleDetectionEnabled()) {
    return [];
  }

  // Extract from text
  const textSources: string[] = [];

  if (typeof activity === 'string') {
    textSources.push(activity);
  } else if (activity) {
    if (activity.comment) textSources.push(String(activity.comment));
    if (activity.notes) textSources.push(String(activity.notes));
    if (activity.description) textSources.push(String(activity.description));
  }

  const rawCombinedText = textSources.join(' ');
  if (!rawCombinedText.trim()) return [];

  const normalizedText = normalizeSearchString(rawCombinedText);
  const detected: ClimbingStyleTag[] = [];
  const addedIds = new Set<string>();

  for (const style of STYLE_DEFINITIONS) {
    if (addedIds.has(style.id)) continue;

    const matches = style.patterns.some(pattern => {
      return pattern.test(normalizedText) || pattern.test(rawCombinedText);
    });

    if (matches) {
      detected.push({
        id: style.id,
        label: style.label,
        alias: style.alias,
        category: style.category,
        description: style.description,
        bgClass: style.bgClass,
        textClass: style.textClass,
        borderClass: style.borderClass,
        icon: style.icon
      });
      addedIds.add(style.id);
    }
  }

  return detected;
}

export interface HighlightSegment {
  text: string;
  isStyle: boolean;
  styleDef?: StyleDefinition;
  isUrl?: boolean;
}

/**
 * Parses a text string and returns tokens with identified style keywords and URLs
 * for highlighted rendering.
 */
export function parseHighlightedText(
  text: string, 
  activeStyles?: (ClimbingStyleTag | string)[]
): HighlightSegment[] {
  if (!text) return [];

  // Check if detection is active or enabled
  const enabled = isStyleDetectionEnabled();
  
  // Resolve relevant style definitions
  let relevantDefs: StyleDefinition[] = [];
  if (activeStyles && activeStyles.length > 0) {
    relevantDefs = activeStyles.map(s => {
      const id = typeof s === 'string' ? s : s.id;
      return getStyleDefinitionById(id);
    }).filter(Boolean) as StyleDefinition[];
  } else if (enabled) {
    // Detect styles present in this text
    const detected = detectClimbingStyles(text);
    relevantDefs = detected.map(d => getStyleDefinitionById(d.id)).filter(Boolean) as StyleDefinition[];
  }

  if (relevantDefs.length === 0) {
    // Check URLs only
    const urlRegex = /(https?:\/\/[^\s]+)/g;
    const parts = text.split(urlRegex);
    return parts.map(part => ({
      text: part,
      isStyle: false,
      isUrl: urlRegex.test(part)
    }));
  }

  // Build combined regex matching URLs and any style keywords for the active styles
  // We use word-boundary matching for each pattern
  const combinedMatches: { start: number; end: number; text: string; isUrl: boolean; styleDef?: StyleDefinition }[] = [];

  // 1. Find URLs
  const urlRegex = /(https?:\/\/[^\s]+)/g;
  let urlMatch;
  while ((urlMatch = urlRegex.exec(text)) !== null) {
    combinedMatches.push({
      start: urlMatch.index,
      end: urlMatch.index + urlMatch[0].length,
      text: urlMatch[0],
      isUrl: true
    });
  }

  // 2. Find Style Keywords (only inside non-URL ranges)
  for (const style of relevantDefs) {
    for (const pattern of style.patterns) {
      const globalPattern = new RegExp(pattern.source, 'gi');
      let m;
      while ((m = globalPattern.exec(text)) !== null) {
        const start = m.index;
        const end = start + m[0].length;
        
        // Ensure not inside a URL or overlapping with an existing higher-priority match
        const insideUrl = combinedMatches.some(cm => cm.isUrl && start >= cm.start && end <= cm.end);
        const overlaps = combinedMatches.some(cm => !cm.isUrl && ((start >= cm.start && start < cm.end) || (end > cm.start && end <= cm.end)));

        if (!insideUrl && !overlaps) {
          combinedMatches.push({
            start,
            end,
            text: m[0],
            isUrl: false,
            styleDef: style
          });
        }
      }
    }
  }

  // Sort matches by start index
  combinedMatches.sort((a, b) => a.start - b.start);

  // Construct segments
  const segments: HighlightSegment[] = [];
  let currentIndex = 0;

  for (const match of combinedMatches) {
    if (match.start > currentIndex) {
      segments.push({
        text: text.slice(currentIndex, match.start),
        isStyle: false,
        isUrl: false
      });
    }

    segments.push({
      text: match.text,
      isStyle: !match.isUrl && !!match.styleDef,
      styleDef: match.styleDef,
      isUrl: match.isUrl
    });

    currentIndex = match.end;
  }

  if (currentIndex < text.length) {
    segments.push({
      text: text.slice(currentIndex),
      isStyle: false,
      isUrl: false
    });
  }

  return segments;
}
