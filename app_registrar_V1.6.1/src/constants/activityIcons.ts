export interface ActivityIconOption {
  id: string;
  label: string;
  category: string;
}

export const PRESET_ACTIVITY_ICONS: ActivityIconOption[] = [
  // Carrera / Running & Senderismo
  { id: 'directions_run', label: 'Carrera', category: 'Deportes' },
  { id: 'hiking', label: 'Senderismo', category: 'Montaña' },
  { id: 'directions_walk', label: 'Caminata', category: 'Deportes' },
  
  // Ruedas & Ciclismo
  { id: 'pedal_bike', label: 'Ciclismo', category: 'Deportes' },
  { id: 'directions_bike', label: 'Bici Carretera', category: 'Deportes' },
  { id: 'skateboarding', label: 'Skate', category: 'Deportes' },

  // Nieve & Hielo
  { id: 'downhill_skiing', label: 'Esquí Alpino', category: 'Nieve' },
  { id: 'snowboarding', label: 'Snowboard', category: 'Nieve' },
  { id: 'ac_unit', label: 'Hielo / Nieve', category: 'Nieve' },

  // Raqueta & Equipo
  { id: 'sports_tennis', label: 'Tenis / Pádel', category: 'Deportes' },
  { id: 'sports_soccer', label: 'Fútbol', category: 'Deportes' },
  { id: 'sports_basketball', label: 'Baloncesto', category: 'Deportes' },
  { id: 'sports_volleyball', label: 'Voleibol', category: 'Deportes' },

  // Fuerza & Fitness
  { id: 'fitness_center', label: 'Gimnasio', category: 'Fitness' },
  { id: 'self_improvement', label: 'Yoga / Meditación', category: 'Fitness' },
  { id: 'sports_mma', label: 'Artes Marciales', category: 'Fitness' },
  { id: 'bolt', label: 'Crossfit / HIIT', category: 'Fitness' },
  { id: 'favorite', label: 'Cardio', category: 'Fitness' },

  // Agua & Mar
  { id: 'pool', label: 'Natación', category: 'Agua' },
  { id: 'kayaking', label: 'Kayak / Piragüismo', category: 'Agua' },
  { id: 'sailing', label: 'Navegación', category: 'Agua' },
  { id: 'surfing', label: 'Surf', category: 'Agua' },
  { id: 'scuba_diving', label: 'Buceo', category: 'Agua' },

  // Aire & Montaña
  { id: 'paragliding', label: 'Parapente', category: 'Aire' },
  { id: 'landscape', label: 'Montaña', category: 'Montaña' },
  { id: 'explore', label: 'Aventura', category: 'Montaña' },
  { id: 'photo_camera', label: 'Fotografía', category: 'Otros' },
  { id: 'military_tech', label: 'Competición', category: 'Otros' },

  // Iconos SVG Integrados de Escalada/Nieve
  { id: 'Alpinismo', label: 'Alpinismo (SVG)', category: 'Iconos SVG' },
  { id: 'Deportiva', label: 'Escalada (SVG)', category: 'Iconos SVG' },
  { id: 'Bloque', label: 'Bloque (SVG)', category: 'Iconos SVG' },
  { id: 'Esquí de travesía', label: 'Esquí Travesía (SVG)', category: 'Iconos SVG' },
  { id: 'Bicicleta', label: 'Bici (SVG)', category: 'Iconos SVG' },
  { id: 'Andar', label: 'Andar (SVG)', category: 'Iconos SVG' },
  { id: 'Other', label: 'Otros (SVG)', category: 'Iconos SVG' }
];
