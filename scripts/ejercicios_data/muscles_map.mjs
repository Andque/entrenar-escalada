const BY_ID_OVERRIDES = {
  gym_bench_press_neural: {
    primaryMuscles: ['Pectoral mayor', 'Tríceps braquial', 'Deltoides anterior'],
    secondaryMuscles: ['Serrato anterior', 'Romboides (fijación escapular)', 'Core anti-extensión'],
  },
  gym_strict_pushups: {
    primaryMuscles: ['Pectoral mayor', 'Tríceps braquial', 'Deltoides anterior'],
    secondaryMuscles: ['Serrato anterior', 'Recto abdominal y glúteos (bloqueo lumbo-pélvico)'],
  },
  gym_pushup_plus_serratus: {
    primaryMuscles: ['Serrato anterior', 'Pectoral mayor', 'Tríceps braquial'],
    secondaryMuscles: ['Trapecio inferior', 'Oblicuos abdominales'],
  },
  gym_ring_pushups: {
    primaryMuscles: ['Pectoral mayor', 'Tríceps braquial', 'Serrato anterior'],
    secondaryMuscles: ['Manguito rotador (co-contracción en anillas)', 'Recto abdominal', 'Bíceps (estabilizador)'],
  },
  gym_ring_chest_flies: {
    primaryMuscles: ['Pectoral mayor (aducción horizontal)', 'Deltoides anterior', 'Bíceps braquial (cabeza corta)'],
    secondaryMuscles: ['Serrato anterior', 'Recto abdominal y oblicuos'],
  },
  gym_parallel_dips_90deg: {
    primaryMuscles: ['Tríceps braquial', 'Pectoral mayor (porción inferior)', 'Deltoides anterior'],
    secondaryMuscles: ['Trapecio inferior y pectoral menor (depresión escapular)'],
  },
  gym_ring_dips_plus: {
    primaryMuscles: ['Tríceps braquial', 'Pectoral mayor', 'Serrato anterior y trapecio inferior'],
    secondaryMuscles: ['Manguito rotador', 'Dorsal ancho (estabilizador en soporte)'],
  },
  gym_strict_military_press: {
    primaryMuscles: ['Deltoides anterior y medio', 'Tríceps braquial', 'Trapecio superior e inferior (cupla rotadora)'],
    secondaryMuscles: ['Serrato anterior', 'Glúteos y recto abdominal'],
  },
  gym_one_arm_arnold_press: {
    primaryMuscles: ['Deltoides anterior y medio', 'Tríceps braquial', 'Serrato anterior'],
    secondaryMuscles: ['Oblicuos y cuadrado lumbar contralateral (anti-inclinación)', 'Manguito rotador'],
  },
  gym_face_pull_external_rot: {
    primaryMuscles: ['Infraespinoso y redondo menor', 'Deltoides posterior', 'Trapecio medio e inferior'],
    secondaryMuscles: ['Romboides', 'Erectores torácicos'],
  },
  gym_hanging_scapular_shrugs: {
    primaryMuscles: ['Trapecio inferior', 'Dorsal ancho (fibras escapulares)', 'Romboides'],
    secondaryMuscles: ['Flexores de los dedos (agarre isométrico)', 'Serrato anterior'],
  },
  gym_scapular_pushup_shrugs: {
    primaryMuscles: ['Serrato anterior'],
    secondaryMuscles: ['Trapecio medio y romboides (fase excéntrica)', 'Recto abdominal'],
  },
  gym_reverse_arm_curls_horst: {
    primaryMuscles: ['Braquiorradial', 'Extensor radial largo y corto del carpo', 'Braquial anterior'],
    secondaryMuscles: ['Supinador corto', 'Bíceps braquial'],
  },
  gym_db_pullover_overhead_eccentric: {
    primaryMuscles: ['Dorsal ancho (en máxima elongación)', 'Pectoral mayor (porción costal)', 'Serrato anterior'],
    secondaryMuscles: ['Tríceps (cabeza larga)', 'Transverso y recto abdominal (control costal)'],
  },
  gym_barbell_row_prone: {
    primaryMuscles: ['Dorsal ancho', 'Trapecio medio y romboides', 'Deltoides posterior'],
    secondaryMuscles: ['Bíceps y braquiorradial', 'Erectores espinales e isquiotibiales (bisagra isométrica)'],
  },
  gym_inverted_ring_row: {
    primaryMuscles: ['Trapecio medio y romboides', 'Dorsal ancho', 'Deltoides posterior'],
    secondaryMuscles: ['Bíceps braquial', 'Glúteos e isquiotibiales (línea posterior)'],
  },
  gym_crimpd_isometric_db_row: {
    primaryMuscles: ['Dorsal ancho', 'Romboides y trapecio medio', 'Bíceps y braquial'],
    secondaryMuscles: ['Oblicuos (anti-rotación torácica)', 'Flexores de agarre'],
  },
  gym_rope_climbing_footless: {
    primaryMuscles: ['Dorsal ancho', 'Bíceps braquial y braquiorradial', 'Oponente/aductor del pulgar y flexores'],
    secondaryMuscles: ['Oblicuos abdominales', 'Flexores de cadera (si en L-sit)'],
  },
};

export function resolveMuscles(ex) {
  if (BY_ID_OVERRIDES[ex.id]) return BY_ID_OVERRIDES[ex.id];

  const id = ex.id;
  const sub = (ex.subcategory || '').toLowerCase();

  if (ex.category === 'gym_pull_push') {
    if (id.includes('fingerboard')) {
      return {
        primaryMuscles: ['Dorsal ancho', 'Flexor profundo y superficial de los dedos (FDP/FDS)', 'Bíceps y braquiorradial'],
        secondaryMuscles: ['Trapecio inferior y romboides', 'Extensores del carpo'],
      };
    }
    return {
      primaryMuscles: ['Dorsal ancho y redondo mayor', 'Bíceps braquial y braquiorradial', 'Trapecio medio e inferior'],
      secondaryMuscles: ['Romboides', 'Pectoral mayor (porción esternocostal)', 'Core anterior'],
    };
  }

  if (ex.category === 'gym_legs_posterior') {
    if (id.includes('nordic') || id.includes('razor') || id.includes('rdl')) {
      return {
        primaryMuscles: ['Isquiotibiales (bíceps femoral, semitendinoso, semimembranoso)', 'Glúteo mayor'],
        secondaryMuscles: ['Erectores espinales', 'Gastrocnemio', 'Glúteo medio (si unilateral)'],
      };
    }
    if (id.includes('calf') || id.includes('soleus')) {
      return {
        primaryMuscles: id.includes('soleus')
          ? ['Sóleo (flexión plantar con rodilla a 90°)', 'Flexor largo del dedo gordo']
          : ['Gastrocnemio (gemelo medial y lateral)', 'Sóleo'],
        secondaryMuscles: ['Intrínsecos plantares del pie', 'Peroneos estabilizadores de tobillo'],
      };
    }
    if (id.includes('farmers') || id.includes('carries')) {
      return {
        primaryMuscles: ['Trapecio superior y medio', 'Cuadrado lumbar y oblicuos', 'Cuádriceps y glúteos'],
        secondaryMuscles: ['Flexores de dedos y antebrazo (soporte isométrico)', 'Sóleo y gemelos'],
      };
    }
    if (id.includes('sumo')) {
      return {
        primaryMuscles: ['Glúteo mayor y medio', 'Aductores de cadera', 'Cuádriceps'],
        secondaryMuscles: ['Isquiotibiales', 'Erectores espinales y dorsal ancho'],
      };
    }
    if (id.includes('deadlift') || id.includes('snatch') || id.includes('bridge')) {
      return {
        primaryMuscles: ['Glúteo mayor', 'Isquiotibiales', 'Erectores espinales'],
        secondaryMuscles: ['Cuádriceps', 'Dorsal ancho y trapecio', 'Core abdominal (bracing 360°)'],
      };
    }
    return {
      primaryMuscles: ['Cuádriceps (vasto medial, lateral, recto femoral)', 'Glúteo mayor'],
      secondaryMuscles: ['Glúteo medio (estabilidad valgo)', 'Aductores', 'Erectores torácicos y sóleo'],
    };
  }

  if (ex.category === 'core_tension') {
    if (id.includes('copenhagen')) {
      return {
        primaryMuscles: ['Aductor largo, corto y mayor', 'Oblicuo interno y cuadrado lumbar'],
        secondaryMuscles: ['Glúteo medio inferior', 'Serrato anterior'],
      };
    }
    if (id.includes('wipers') || id.includes('pallof') || id.includes('side_plank') || id.includes('diagonal')) {
      return {
        primaryMuscles: ['Oblicuos externos e internos', 'Transverso abdominal', 'Cuadrado lumbar'],
        secondaryMuscles: ['Dorsal ancho', 'Glúteo medio', 'Estabilizadores escapulares'],
      };
    }
    if (id.includes('front_lever')) {
      return {
        primaryMuscles: ['Dorsal ancho (extensión hombro brazos rectos)', 'Recto abdominal', 'Glúteo mayor'],
        secondaryMuscles: ['Serrato anterior y trapecio inferior', 'Tríceps (cabeza larga)', 'Flexores de dedos'],
      };
    }
    if (id.includes('posterior') || id.includes('superman_reverse')) {
      return {
        primaryMuscles: ['Erectores espinales y multífidos', 'Glúteo mayor', 'Isquiotibiales'],
        secondaryMuscles: ['Deltoides posterior y romboides', 'Transverso abdominal'],
      };
    }
    if (id.includes('turkish')) {
      return {
        primaryMuscles: ['Manguito rotador y deltoides', 'Oblicuos y recto abdominal', 'Glúteo mayor y cuádriceps'],
        secondaryMuscles: ['Serrato anterior', 'Aductores y glúteo medio'],
      };
    }
    return {
      primaryMuscles: ['Recto abdominal y transverso', 'Iliopsoas (flexores de cadera)', 'Dorsal ancho y serrato'],
      secondaryMuscles: ['Glúteos y cuádriceps (tensión corporal)', 'Flexores de antebrazo (si en suspensión)'],
    };
  }

  if (ex.category === 'finger_strength') {
    if (id.includes('pinch')) {
      return {
        primaryMuscles: ['Aductor y oponente del pulgar (eminencia tenar)', 'Primer interóseo dorsal', 'Flexores profundos (FDP)'],
        secondaryMuscles: ['Extensores radiales y cubital del carpo (fijación de muñeca)', 'Trapecio inferior'],
      };
    }
    if (id.includes('pocket')) {
      return {
        primaryMuscles: ['Flexor profundo de los dedos (FDP)', 'Lumbricales e interóseos'],
        secondaryMuscles: ['Extensores del carpo', 'Trapecio medio/inferior y manguito rotador'],
      };
    }
    return {
      primaryMuscles: ['Flexor profundo de los dedos (FDP)', 'Flexor superficial de los dedos (FDS)'],
      secondaryMuscles: ['Extensores radiales del carpo (co-estabilización muñeca)', 'Lumbricales', 'Trapecio inferior y dorsal'],
    };
  }

  if (ex.category === 'power_rfd') {
    if (id.startsWith('campus_') || id.includes('campusing') || id.includes('lunging')) {
      return {
        primaryMuscles: ['Dorsal ancho y redondo mayor', 'Flexores de los dedos (FDP/FDS — RFD)', 'Bíceps y braquiorradial'],
        secondaryMuscles: ['Pectoral mayor y deltoides posterior', 'Manguito rotador', 'Core anti-péndulo'],
      };
    }
    if (id.includes('compression')) {
      return {
        primaryMuscles: ['Pectoral mayor', 'Dorsal ancho', 'Flexores y desviadores del carpo'],
        secondaryMuscles: ['Bíceps braquial', 'Isquiotibiales y aductores (taloneo opuesto)', 'Oblicuos'],
      };
    }
    if (id.includes('dyno') || id.includes('jump') || id.includes('points_off') || id.includes('pogo') || id.includes('wall_runs') || id.includes('clutch')) {
      return {
        primaryMuscles: ['Glúteo mayor, cuádriceps y gastrocnemio (impulso)', 'Dorsal ancho y bíceps (recepción)'],
        secondaryMuscles: ['Manguito rotador y deltoides', 'Flexores de dedos', 'Core reactivo'],
      };
    }
    return {
      primaryMuscles: ['Flexores de los dedos (FDP/FDS)', 'Dorsal ancho y bíceps braquial', 'Cadena posterior y core'],
      secondaryMuscles: ['Trapecio medio/inferior', 'Isquiotibiales y gemelos', 'Oblicuos'],
    };
  }

  if (ex.category === 'endurance') {
    if (id.includes('zone1')) {
      return {
        primaryMuscles: ['Sistema cardiovascular central', 'Cuádriceps, glúteos y sóleo (fibras oxidativas Tipo I)'],
        secondaryMuscles: ['Diafragma y musculatura respiratoria'],
      };
    }
    if (id.includes('hangs') || id.includes('bfr')) {
      return {
        primaryMuscles: ['Flexor profundo y superficial de los dedos (lecho capilar y mitocondrial)'],
        secondaryMuscles: ['Extensores de muñeca', 'Estabilizadores escapulares'],
      };
    }
    return {
      primaryMuscles: ['Flexores del antebrazo (FDP/FDS)', 'Dorsal ancho y flexores del codo'],
      secondaryMuscles: ['Gemelos, sóleo y cuádriceps', 'Core postural y musculatura escapular'],
    };
  }

  if (ex.category === 'footwork') {
    if (id.includes('heel')) {
      return {
        primaryMuscles: ['Isquiotibiales (bíceps femoral y semitendinoso)', 'Glúteo mayor', 'Gastrocnemio'],
        secondaryMuscles: ['Rotadores externos/internos de cadera', 'Oblicuos y cuadrado lumbar'],
      };
    }
    if (id.includes('toe_hook')) {
      return {
        primaryMuscles: ['Tibial anterior y extensor largo de los dedos del pie', 'Recto abdominal y psoas', 'Aductores (en bicicleta)'],
        secondaryMuscles: ['Isquiotibiales (pierna opuesta en bicicleta)', 'Dorsal ancho'],
      };
    }
    if (id.includes('kneebar')) {
      return {
        primaryMuscles: ['Gastrocnemio y sóleo (extensión de tobillo para acuñar)', 'Cuádriceps e isquiotibiales'],
        secondaryMuscles: ['Glúteo mayor y core (puente corporal)'],
      };
    }
    return {
      primaryMuscles: ['Gastrocnemio, sóleo y flexor largo del dedo gordo', 'Cuádriceps y glúteo mayor/medio'],
      secondaryMuscles: ['Intrínsecos plantares del pie', 'Core lumbo-pélvico', 'Ahorro directo sobre flexores de antebrazo'],
    };
  }

  if (ex.category === 'movement_tactics') {
    if (id.startsWith('mental_')) {
      return {
        primaryMuscles: ['Diafragma y musculatura intercostal (control autonómico)', 'Sistema nervioso central y foco visual'],
        secondaryMuscles: ['Relajación consciente de trapecio superior, mandíbula y flexores de antebrazo'],
      };
    }
    if (id.includes('drop_knee') || id.includes('twist') || id.includes('flag') || id.includes('knees') || id.includes('arcs')) {
      return {
        primaryMuscles: ['Glúteo medio/menor y rotadores de cadera', 'Oblicuos abdominales', 'Cuádriceps y gemelos'],
        secondaryMuscles: ['Dorsal ancho y romboides (estabilización en brazo recto)', 'Isquiotibiales'],
      };
    }
    return {
      primaryMuscles: ['Cadena cinética piernas-cadera-tronco', 'Estabilizadores escapulares (trapecio inferior, serrato)'],
      secondaryMuscles: ['Flexores de dedos (en régimen de mínima tensión económica)', 'Dorsal ancho'],
    };
  }

  if (ex.category === 'mobility_prehab') {
    if (sub.includes('cadera') || sub.includes('aductores') || sub.includes('psoas') || sub.includes('glúteo') || id.includes('hamstrings')) {
      return {
        primaryMuscles: ['Aductores de cadera, isquiotibiales e iliopsoas', 'Glúteo medio/mayor y piriforme'],
        secondaryMuscles: ['Cápsula coxofemoral', 'Erectores lumbares (estabilización pélvica)'],
      };
    }
    if (sub.includes('torácica') || sub.includes('hombro') || sub.includes('manguito') || sub.includes('tren superior')) {
      return {
        primaryMuscles: ['Infraespinoso, redondo menor y trapecio inferior/medio', 'Musculatura paravertebral torácica y pectoral'],
        secondaryMuscles: ['Serrato anterior y romboides', 'Dorsal ancho'],
      };
    }
    if (id.includes('lumbrical') || id.includes('pulley') || id.includes('finger_isolation') || id.includes('forearm')) {
      return {
        primaryMuscles: ['Tendones FDP y FDS, vainas sinoviales y poleas A2/A4', 'Músculos lumbricales e interóseos'],
        secondaryMuscles: ['Extensor común de los dedos y extensores del carpo'],
      };
    }
    if (id.includes('wrist') || id.includes('pronator') || id.includes('elbow')) {
      return {
        primaryMuscles: ['Extensores radiales del carpo (ECRB/ECRL)', 'Pronador redondo y flexores del carpo'],
        secondaryMuscles: ['Supinador, braquiorradial y complejo fibrocartílago triangular (TFCC)'],
      };
    }
    return {
      primaryMuscles: ['Cadena muscular global (movilización articular y tendinosa)', 'Flexores y extensores de antebrazo'],
      secondaryMuscles: ['Cintura escapular, columna torácica y cadera'],
    };
  }

  return {
    primaryMuscles: ['Musculatura específica de escalada'],
    secondaryMuscles: ['Core y estabilizadores articulares'],
  };
}
