// Enriquecimiento 1 a 1 (Categorías 01–04: Tracción, Empuje, Piernas y Core — 78 ejercicios)
export const ENRICHMENT_01_04 = {
  // === 01_gym_pull.mjs (21) ===
  gym_weighted_pullups_vl20: {
    diagramType: 'scapula_hang_posture',
    equipmentText: ['Barra de dominadas', 'Cinturón de lastre y discos'],
    howToPerform: [
      'Cuelga el lastre en el cinturón y agárralo en prono ligeramente más ancho que los hombros.',
      'Activa primero escápulas (hombros lejos de las orejas) y tira de forma explosiva hasta pasar el mentón o tocar el esternón.',
      'Baja en 2 segundos controlados hasta extensión completa de codos sin soltar la tensión escapular.',
      'Detén la serie en cuanto la velocidad de subida caiga claramente (~20% más lenta) y descansa 3 minutos.',
    ],
  },
  gym_regular_pullups_strict: {
    diagramType: 'scapula_hang_posture',
    equipmentText: ['Barra de dominadas'],
    howToPerform: [
      'Cuélgate con brazos estirados, piernas juntas ligeramente por delante (posición hollow) y agarre prono.',
      'Deprime escápulas antes de doblar codos y sube con el pecho hacia la barra sin balancear las piernas.',
      'Pausa 1 segundo con la barbilla sobre la barra y desciende en 2–3 segundos hasta estirar por completo.',
    ],
  },
  gym_pullups_emom_10m: {
    diagramType: 'none',
    equipmentText: ['Barra de dominadas', 'Cronómetro'],
    howToPerform: [
      'Inicia el cronómetro en modo EMOM (10 rondas de 60 segundos).',
      'Al comienzo de cada minuto ejecuta de 3 a 5 dominadas estrictas rápidas sin llegar al fallo.',
      'Baja de la barra y descansa los segundos restantes del minuto hasta el siguiente pitido.',
    ],
  },
  gym_pullup_pyramid_weighted: {
    diagramType: 'none',
    equipmentText: ['Barra de dominadas', 'Cinturón de lastre y discos (opcional)'],
    howToPerform: [
      'Realiza la serie ascendente aumentando la carga o manteniendo peso fijo según el escalón (ej. 6, 4, 2, 1 repeticiones) descansando 2–3 min entre peldaños.',
      'En la cima de la pirámide usa tu carga más alta con técnica estricta sin kipping.',
      'Desciende la pirámide repitiendo las repeticiones inversas (2, 4, 6) manteniendo la misma limpieza.',
    ],
  },
  gym_eccentric_pullups_slow: {
    diagramType: 'none',
    equipmentText: ['Barra de dominadas', 'Cajón o banco para subir', 'Cinturón de lastre (nivel avanzado)'],
    howToPerform: [
      'Sube con ayuda del cajón o un salto controlado hasta dejar la barbilla por encima de la barra y los codos pegados al cuerpo.',
      'Retira los pies suavemente y aguanta arriba 1 segundo con escápulas encajadas.',
      'Desciende de forma uniforme contando de 6 a 8 segundos completos (sin acelerar al pasar por los 90°).',
    ],
  },
  gym_offset_pullups: {
    diagramType: 'none',
    equipmentText: ['Barra de dominadas', 'Cinta/toalla o asa colgada a distinta altura'],
    howToPerform: [
      'Agarra la barra con la mano principal y una toalla, cinta o agarre más bajo (15–30 cm) con la mano de asistencia.',
      'Tira hacia arriba concentrando el 70–80% del esfuerzo en el brazo superior y usando el brazo bajo solo para equilibrar.',
      'Baja controlado hasta estirar ambos brazos y alterna el lado dominante en la siguiente serie o repetición.',
    ],
  },
  gym_archer_pullups: {
    diagramType: 'none',
    equipmentText: ['Barra de dominadas o anillas'],
    howToPerform: [
      'Agarra la barra muy ancha (aprox. 1.5 veces el ancho de hombros).',
      'Tira llevando el pecho hacia una sola mano mientras mantienes el brazo contrario casi estirado deslizando lateralmente.',
      'Vuelve controlado al centro abajo y alterna hacia el lado opuesto en cada repetición.',
    ],
  },
  gym_one_arm_pullup_assisted: {
    diagramType: 'scapula_hang_posture',
    equipmentText: ['Anilla giratoria o barra', 'Polea con contrapeso y arnés (o banda de descarga)'],
    howToPerform: [
      'Engancha el contrapeso calculado al arnés (o sujeta la cuerda de descarga) y agarra la anilla con el brazo de trabajo.',
      'Activa primero la escápula abajo y atrás, rota ligeramente el torso y tira llevando el codo hacia las costillas.',
      'Controla la bajada durante 3 segundos sin soltar el hombro al final y descansa antes de cambiar de brazo.',
    ],
  },
  gym_crimpd_power_pulls: {
    diagramType: 'none',
    equipmentText: ['Barra de dominadas', 'Cinturón de lastre (nivel avanzado)'],
    howToPerform: [
      'Cuélgate con escápulas activas y realiza un tirón máximo explosivo buscando llevar el esternón o el ombligo hacia la barra.',
      'Mantén el cuerpo compacto en hollow sin patear con las rodillas.',
      'Desciende suave, suelta la barra y descansa 3 minutos completos entre series para preservar la potencia.',
    ],
  },
  gym_clap_jerks_pullups: {
    diagramType: 'none',
    equipmentText: ['Barra de dominadas despejada', 'Colchoneta debajo (recomendado)'],
    howToPerform: [
      'Desde colgado activo, tira de forma explosiva con máxima aceleración vertical.',
      'En el punto más alto suelta brevemente la barra (palmada o cambio de agarre) y vuelve a cazarla con codos semiflexionados.',
      'Amortigua el descenso activando dorsal y bíceps; detén la serie si pierdes altura de vuelo.',
    ],
  },
  gym_square_pullups_horst: {
    diagramType: 'none',
    equipmentText: ['Barra de dominadas'],
    howToPerform: [
      'Sube en dominada hasta llevar el pecho cerca de la barra (esquina superior izquierda).',
      'Manteniendo la altura del mentón, desplázate lateralmente hacia la otra mano dibujando el lado superior del cuadrado.',
      'Baja controlado en esa vertical, vuelve lateralmente abajo y repite dibujando el cuadrado en sentido inverso.',
    ],
  },
  gym_frenchies_horst: {
    diagramType: 'none',
    equipmentText: ['Barra de dominadas'],
    howToPerform: [
      'Haz 1 dominada completa y bloquea arriba (barbilla sobre barra) durante 4–5 segundos, luego baja hasta abajo.',
      'Haz una 2ª dominada, baja hasta 90° de codo y bloquea 4–5 segundos antes de estirar abajo.',
      'Haz una 3ª dominada, baja hasta 120° (brazo casi abierto) y bloquea otros 4–5 segundos para cerrar 1 ciclo.',
    ],
  },
  gym_pullup_intervals_lactic: {
    diagramType: 'none',
    equipmentText: ['Barra de dominadas', 'Cronómetro'],
    howToPerform: [
      'Al inicio de cada intervalo de 1 minuto realiza un número fijo de dominadas (entre 3 y 6 según nivel) a ritmo fluido.',
      'Baja de la barra inmediatamente y sacude brazos durante el resto del minuto.',
      'Repite durante 20 minutos continuos buscando completar todas las rondas sin romper la técnica.',
    ],
  },
  gym_two_hand_lockoffs_torture: {
    diagramType: 'scapula_hang_posture',
    equipmentText: ['Barra de dominadas o presas grandes simétricas'],
    howToPerform: [
      'Sube mediante dominada o cajón hasta el ángulo objetivo (arriba del todo, 90° o 120°).',
      'Mantén las escápulas deprimidas, pecho abierto y codos pegados sin encoger trapecios durante 20–30 segundos.',
      'Baja suavemente al cumplir el tiempo y descansa 2–3 minutos entre series.',
    ],
  },
  gym_one_hand_lockoffs_max: {
    diagramType: 'scapula_hang_posture',
    equipmentText: ['Barra de dominadas o anilla', 'Lastre o polea de descarga (opcional)'],
    howToPerform: [
      'Sube con ambas manos hasta el ángulo deseado (90° o 120°), encaja bien la escápula del brazo de trabajo y suelta suavemente la otra mano.',
      'Sostén el bloqueo unilateral durante 5–8 segundos manteniendo codo cerca del tronco y mirada al frente.',
      'Vuelve a apoyar la segunda mano para bajar controlado y repite con el otro brazo.',
    ],
  },
  gym_jump_to_lockoff: {
    diagramType: 'none',
    equipmentText: ['Barra de dominadas', 'Cajón o plataforma baja (si la barra es alta)'],
    howToPerform: [
      'Salta desde el suelo o cajón agarrando la barra directamente en posición de bloqueo (90° o arriba).',
      'Frena la caída en seco usando dorsal y bíceps sin dejar que el codo ceda de golpe.',
      'Sostén el bloqueo 3–5 segundos estables y baja controlado antes de la siguiente repetición.',
    ],
  },
  gym_fingerboard_pullups_20mm: {
    diagramType: 'grip_half_crimp',
    equipmentText: ['Multipresa (regletas de 20–25 mm)', 'Cinturón de lastre (opcional)', 'Magnesio'],
    howToPerform: [
      'Coloca los dedos en semiarqueo limpio (pulgar sin montar) sobre las regletas de 20–25 mm.',
      'Activa escápulas y realiza una dominada fluida evitando tirones bruscos que abran las falanges.',
      'Baja en 2 segundos controlados hasta estirar brazos sin soltar la posición de dedos.',
    ],
  },
  gym_rope_climbing_footless: {
    diagramType: 'none',
    equipmentText: ['Cuerda de trepa (maroma) vertical', 'Colchoneta gruesa debajo'],
    howToPerform: [
      'Siéntate en el suelo o parte de pie agarrando la cuerda con ambas manos sin usar piernas ni pies.',
      'Tracciona mano sobre mano de forma potente manteniendo el torso compacto (en L o semi-hollow).',
      'Desciende siempre mano sobre mano controlado (nunca te deslices quemando manos ni saltes desde arriba).',
    ],
  },
  gym_barbell_row_prone: {
    diagramType: 'none',
    equipmentText: ['Barra olímpica y discos'],
    howToPerform: [
      'Haz una bisagra de cadera inclinándote con espalda neutra casi paralela al suelo y rodillas semiflexionadas.',
      'Agarra la barra en prono y tira con los codos hacia atrás hasta tocar el abdomen bajo o esternón (agarre ancho).',
      'Pausa 1 segundo juntando escápulas y baja la barra controlado sin balancear la zona lumbar.',
    ],
  },
  gym_inverted_ring_row: {
    diagramType: 'none',
    equipmentText: ['Anillas de gimnasia o TRX', 'Cajón para elevar pies (nivel avanzado)'],
    howToPerform: [
      'Ajusta las anillas a altura de cadera/pecho, coloca los pies delante y forma una tabla recta cabeza-talones.',
      'Tira llevando las anillas a los costados de las costillas mientras rotas las palmas a neutro y juntas escápulas.',
      'Pausa 1 segundo arriba y extiende los brazos en 2 segundos manteniendo glúteos y abdomen firmes.',
    ],
  },
  gym_crimpd_isometric_db_row: {
    diagramType: 'none',
    equipmentText: ['Mancuerna pesada', 'Banco plano'],
    howToPerform: [
      'Apoya una mano y una rodilla sobre el banco dejando el torso paralelo al suelo y la espalda completamente plana.',
      'Rema la mancuerna hasta pegarla al costado de la caja torácica metiendo el codo atrás.',
      'Mantén esa posición isométrica 20–30 segundos respirando sin rotar hombros ni cadera, y cambia de lado.',
    ],
  },

  // === 02_gym_push_antagonist.mjs (14) ===
  gym_bench_press_neural: {
    diagramType: 'none',
    equipmentText: ['Barra olímpica y discos', 'Banco plano con rack de seguridad'],
    howToPerform: [
      'Túmbate con pies firmes en el suelo, escápulas retraídas contra el banco y agarre algo más ancho que los hombros.',
      'Desbloquea la barra y bájala controlada hasta rozar la línea media del pecho con codos a ~45° del torso.',
      'Empuja explosivamente hacia arriba hasta extender brazos manteniendo las escápulas pegadas al banco.',
    ],
  },
  gym_strict_pushups: {
    diagramType: 'none',
    equipmentText: ['Sin material (suelo / esterilla)'],
    howToPerform: [
      'Colócate en plancha con manos bajo los hombros, dedos abiertos, glúteos apretados y abdomen en hollow.',
      'Desciende en bloque llevando el pecho hasta rozar el suelo con codos a 45° hacia atrás (no abiertos a 90°).',
      'Empuja el suelo con fuerza hasta estirar por completo y protrae ligeramente escápulas arriba.',
    ],
  },
  gym_pushup_plus_serratus: {
    diagramType: 'none',
    equipmentText: ['Sin material (suelo / esterilla)'],
    howToPerform: [
      'Adopta posición de plancha alta o flexión normal con los codos completamente estirados.',
      'Sin doblar los codos en ningún momento, deja que el pecho caiga entre los hombros juntando escápulas.',
      'Empuja el suelo alejando la columna dorsal hacia el techo (protracción máxima) y mantén 2 segundos.',
    ],
  },
  gym_ring_pushups: {
    diagramType: 'none',
    equipmentText: ['Anillas de gimnasia bajas (a 15–30 cm del suelo)'],
    howToPerform: [
      'Sujeta las anillas en plancha alta bloqueando las muñecas neutras sin que las correas rocen los antebrazos.',
      'Baja el pecho entre las anillas controlando que no se abran hacia los lados.',
      'Empuja hasta extender arriba rotando ligeramente las palmas hacia fuera (RTO) durante 1 segundo.',
    ],
  },
  gym_ring_chest_flies: {
    diagramType: 'none',
    equipmentText: ['Anillas de gimnasia bajas o medias'],
    howToPerform: [
      'Colócate en plancha inclinada sobre las anillas con cuerpo recto y codos semiflexionados (~15°).',
      'Abre los brazos en cruz de forma lenta y simétrica manteniendo el ángulo fijo de codo hasta sentir estiramiento pectoral.',
      'Aprieta el pecho para juntar las anillas de nuevo en el centro sin hundir la cadera.',
    ],
  },
  gym_parallel_dips_90deg: {
    diagramType: 'none',
    equipmentText: ['Barras paralelas de fondos', 'Cinturón de lastre y discos (opcional)'],
    howToPerform: [
      'Súbete a las paralelas con brazos estirados, hombros deprimidos lejos de las orejas y piernas firmes.',
      'Baja en 2 segundos inclinando ligeramente el torso adelante hasta que los codos alcancen exactamente 90°.',
      'Empuja verticalmente hacia arriba sin rebotar ni dejar que los hombros se vayan hacia delante.',
    ],
  },
  gym_ring_dips_plus: {
    diagramType: 'none',
    equipmentText: ['Anillas de gimnasia colgadas'],
    howToPerform: [
      'Mantén el soporte arriba en anillas durante 2 segundos con escápulas deprimidas y palmas giradas ligeramente afuera.',
      'Baja controlado manteniendo las anillas pegadas al cuerpo hasta alcanzar 90° de flexión en el codo.',
      'Empuja hasta extender codos por completo y vuelve a rotar palmas hacia fuera arriba.',
    ],
  },
  gym_strict_military_press: {
    diagramType: 'none',
    equipmentText: ['Barra olímpica y discos (o par de mancuernas)'],
    howToPerform: [
      'De pie con pies al ancho de caderas, glúteos y abdomen bloqueados, sujeta la barra apoyada sobre clavículas/deltoides.',
      'Empuja verticalmente en línea recta pasando la barra cerca de la nariz mientras metes ligeramente la cabeza al pasar.',
      'Bloquea arriba con bíceps junto a las orejas sin arquear la zona lumbar y baja controlado.',
    ],
  },
  gym_one_arm_arnold_press: {
    diagramType: 'none',
    equipmentText: ['Mancuerna individual'],
    howToPerform: [
      'De pie o sentado, sostén la mancuerna delante del hombro con la palma mirando hacia tu cara y abdomen tenso.',
      'Al iniciar el empuje hacia arriba rota suavemente el brazo hacia fuera hasta terminar con la palma al frente arriba.',
      'Invierte el giro al descender de forma controlada sin inclinar el torso hacia el lado contrario.',
    ],
  },
  gym_face_pull_external_rot: {
    diagramType: 'none',
    equipmentText: ['Polea con cuerda doble o banda elástica anclada a altura del rostro'],
    howToPerform: [
      'Agarra la cuerda o banda con pulgares hacia atrás y da un paso atrás para crear tensión con brazos estirados.',
      'Tira separando las manos hacia las orejas y la frente manteniendo codos altos en línea con los hombros.',
      'Haz una pausa de 1–2 segundos en postura de doble bíceps apretando parte trasera del hombro y vuelve lento.',
    ],
  },
  gym_hanging_scapular_shrugs: {
    diagramType: 'scapula_hang_posture',
    equipmentText: ['Barra de dominadas'],
    howToPerform: [
      'Cuélgate con agarre prono y brazos 100% estirados dejando que los hombros suban hacia las orejas (posición pasiva).',
      'Sin doblar los codos en absoluto, tira de las escápulas hacia abajo y atrás elevando el pecho unos centímetros.',
      'Sostén la depresión 2 segundos arriba y vuelve al punto inicial de forma controlada.',
    ],
  },
  gym_scapular_pushup_shrugs: {
    diagramType: 'none',
    equipmentText: ['Sin material (suelo / esterilla)'],
    howToPerform: [
      'Colócate en cuadrupedia o plancha alta con manos bajo los hombros y codos bloqueados.',
      'Junta los omóplatos acercando el pecho al suelo sin doblar los codos.',
      'Empuja fuerte contra el suelo redondeando ligeramente la parte alta de la espalda (protracción) y repite lento.',
    ],
  },
  gym_reverse_arm_curls_horst: {
    diagramType: 'none',
    equipmentText: ['Barra Z o recta ligera (o mancuernas)'],
    howToPerform: [
      'De pie, sujeta la barra con agarre prono (palmas mirando hacia abajo y pulgar rodeando la barra).',
      'Con codos pegados a los costados, flexiona subiendo la barra hacia los hombros manteniendo muñecas neutras y rectas.',
      'Desciende lento en 3 segundos resistiendo la gravedad sin dejar caer la muñeca hacia abajo.',
    ],
  },
  gym_db_pullover_overhead_eccentric: {
    diagramType: 'none',
    equipmentText: ['Mancuerna y banco plano'],
    howToPerform: [
      'Túmbate boca arriba sobre el banco con pies firmes en el suelo y costillas abajo (abdomen activo).',
      'Sujeta una mancuerna con ambas manos sobre el pecho y llévala lentamente hacia atrás por encima de la cabeza.',
      'Baja solo hasta donde mantengas la espalda baja pegada al banco (4s bajada) y regresa con dorsal.',
    ],
  },

  // === 03_gym_legs_posterior.mjs (19) ===
  gym_deadlift_conventional: {
    diagramType: 'none',
    equipmentText: ['Barra olímpica y discos'],
    howToPerform: [
      'Coloca los pies bajo la barra al ancho de caderas, agarra por fuera de las piernas y lleva espinillas a tocar la barra.',
      'Toma aire al abdomen, bloquea dorsales ("exprime naranjas en las axilas") y saca la holgura de la barra antes de despegar.',
      'Empuja el suelo con los pies extendiendo rodillas y cadera al unísono hasta quedar erguido sin hiperextender atrás.',
    ],
  },
  gym_romanian_deadlift_rdl: {
    diagramType: 'none',
    equipmentText: ['Barra olímpica y discos (o par de mancuernas)'],
    howToPerform: [
      'Parte de pie sujetando la barra pegada a los muslos con rodillas ligeramente desbloqueadas (~15° fijos).',
      'Empuja las caderas horizontalmente hacia atrás manteniendo espalda neutra y barra rozando muslos y tibias.',
      'Cuando notes máxima tensión en isquiotibiales (bajo las rodillas), empuja cadera adelante apretando glúteos para subir.',
    ],
  },
  gym_single_leg_rdl: {
    diagramType: 'none',
    equipmentText: ['Kettlebell o mancuerna (o sin material para base)'],
    howToPerform: [
      'Apóyate sobre una pierna con rodilla semiflexionada y sujeta la pesa en la mano contraria (o ambas manos).',
      'Inclina el torso al frente al mismo ritmo que la pierna libre sube estirada hacia atrás formando una T horizontal.',
      'Mantén las caderas cuadradas paralelas al suelo y empuja el talón de apoyo para volver arriba.',
    ],
  },
  gym_sumo_deadlift_kb_horst: {
    diagramType: 'none',
    equipmentText: ['Kettlebell pesada o barra olímpica y discos'],
    howToPerform: [
      'Abre los pies mucho más que los hombros con punteras giradas ~40° hacia fuera y rodillas siguiendo esa línea.',
      'Baja la cadera manteniendo el torso erguido, agarra la carga entre las piernas y activa el core.',
      'Empuja el suelo abriendo rodillas hacia fuera hasta extender caderas por completo y baja controlado.',
    ],
  },
  gym_dumbbell_snatch_explosive: {
    diagramType: 'none',
    equipmentText: ['Mancuerna o kettlebell de peso medio'],
    howToPerform: [
      'Coloca la mancuerna entre los pies en posición de bisagra profunda con espalda recta.',
      'Extiende explosivamente tobillos, rodillas y cadera tirando del codo hacia arriba pegado al cuerpo.',
      'Aprovecha la inercia para girar la mano y recibir la mancuerna bloqueada por encima de la cabeza con brazo firme.',
    ],
  },
  gym_barbell_back_squat: {
    diagramType: 'none',
    equipmentText: ['Barra olímpica, discos y rack con topes de seguridad'],
    howToPerform: [
      'Apoya la barra sobre los trapecios, da dos pasos atrás con pies al ancho de hombros y toma aire bloqueando el abdomen.',
      'Desciende flexionando cadera y rodillas manteniendo talones pegados y rodillas alineadas con punteras.',
      'Frena justo antes de perder la curva lumbar natural y empuja verticalmente el suelo hasta arriba.',
    ],
  },
  gym_front_goblet_squat: {
    diagramType: 'none',
    equipmentText: ['Mancuerna/kettlebell (Goblet) o barra con rack (Frontal)'],
    howToPerform: [
      'Sostén la pesa pegada al pecho (o barra sobre deltoides anteriores con codos bien altos).',
      'Baja verticalmente entre las piernas manteniendo el torso lo más erguido posible y codos sin caer.',
      'Sube empujando desde todo el pie hasta extender rodillas y cadera.',
    ],
  },
  gym_overhead_squat_barbell: {
    diagramType: 'none',
    equipmentText: ['Pica de madera, barra ligera o barra olímpica con rack'],
    howToPerform: [
      'Sujeta la barra por encima de la cabeza con agarre ancho, codos bloqueados y axilas mirando ligeramente adelante.',
      'Realiza la sentadilla manteniendo la barra exactamente sobre la vertical del centro del pie durante todo el recorrido.',
      'Sube manteniendo hombros activos empujando hacia el techo.',
    ],
  },
  gym_wall_facing_squat: {
    diagramType: 'none',
    equipmentText: ['Sin material (solo pared despejada)'],
    howToPerform: [
      'Colócate de frente a una pared con punteras a 10–15 cm del muro y brazos estirados arriba sin tocarlo.',
      'Baja despacio en sentadilla abriendo rodillas sin que ni rodillas, ni nariz ni manos choquen contra la pared.',
      'Pausa 2 segundos abajo con espalda erguida y sube manteniendo esa alineación vertical.',
    ],
  },
  gym_deep_squat_snow_angels: {
    diagramType: 'none',
    equipmentText: ['Banda elástica ligera (opcional) y pared'],
    howToPerform: [
      'Baja a sentadilla profunda cómoda apoyando la espalda contra una pared o en equilibrio limpio.',
      'Coloca codos y dorsos de las manos pegados a la pared (o tensando suave una banda entre muñecas).',
      'Desliza los brazos hacia arriba y abajo dibujando un ángel sin despegar muñecas ni arquear las lumbares.',
    ],
  },
  gym_lunge_arm_raise_band: {
    diagramType: 'none',
    equipmentText: ['Banda elástica de resistencia'],
    howToPerform: [
      'Pisa el centro de la banda con el pie adelantado y adopta posición estable de zancada con rodilla trasera cerca del suelo.',
      'Sujeta ambos extremos con brazos estirados abajo y abdomen firme.',
      'Eleva los brazos hacia delante y arriba (en Y) sin arquear la espalda baja, mantén 1s y regresa lento.',
    ],
  },
  gym_bulgarian_split_squat: {
    diagramType: 'none',
    equipmentText: ['Banco o cajón para apoyar empeine', 'Mancuernas o kettlebell (opcional)'],
    howToPerform: [
      'Apoya el empeine trasero sobre el banco y da un paso adelante suficientemente largo para que la tibia quede cómoda.',
      'Baja la rodilla trasera hacia el suelo inclinando ligeramente el torso adelante para cargar glúteo y cuádriceps.',
      'Empuja fuerte con toda la planta del pie delantero hasta estirar arriba y cambia de pierna al terminar la serie.',
    ],
  },
  gym_high_box_stepup: {
    diagramType: 'none',
    equipmentText: ['Cajón o banco estable (altura rodilla o superior)', 'Mancuernas o chaleco (opcional)'],
    howToPerform: [
      'Coloca un pie completo sobre el cajón alto (idealmente rodilla por encima de la cadera en progresión).',
      'Inclina el peso del cuerpo sobre ese pie y sube empujando SOLO con la pierna de arriba (sin impulsarte con el tobillo de abajo).',
      'Desciende lento en 3 segundos controlando la rodilla sin caer de golpe al suelo.',
    ],
  },
  gym_pistol_squat_progression: {
    diagramType: 'none',
    equipmentText: ['Sin material (banco/cajón o poste como ayuda en niveles iniciales)'],
    howToPerform: [
      'Ponte sobre una pierna con la otra extendida al frente sin tocar el suelo.',
      'Baja de forma controlada echando cadera atrás y manteniendo el talón de apoyo completamente pegado al suelo.',
      'Toca abajo (o toca un banco según nivel) y empuja sin rebote hasta quedar erguido sobre esa pierna.',
    ],
  },
  gym_nordic_hamstring_curl: {
    diagramType: 'none',
    equipmentText: ['Anclaje de tobillos (compañero, barra baja o espaldera)', 'Almohadilla para rodillas'],
    howToPerform: [
      'Arrodíllate sobre la almohadilla con tobillos firmemente sujetos y cadera extendida en línea recta.',
      'Déjate caer hacia delante lo más lento posible frenando con los isquiotibiales sin doblar la cintura.',
      'Cuando ya no puedas frenar más, apoya las manos para amortiguar, haz una flexión suave para volver y repite.',
    ],
  },
  gym_modified_razor_curl: {
    diagramType: 'none',
    equipmentText: ['Anclaje de tobillos (espaldera o compañero)', 'Almohadilla para rodillas'],
    howToPerform: [
      'Colócate de rodillas con tobillos fijados, pero mantén la cadera flexionada (~45–60°) con glúteos atrás.',
      'Extiende el torso hacia delante manteniendo ese ángulo fijo de cadera como un paso de taloneo real.',
      'Tira con los isquiotibiales para regresar a la vertical sin encorvar la espalda.',
    ],
  },
  gym_single_leg_glute_bridge: {
    diagramType: 'none',
    equipmentText: ['Sin material (esterilla)', 'Disco o barra (en progresión Hip Thrust)'],
    howToPerform: [
      'Túmbate boca arriba con una rodilla doblada (talón a 1 palmo del glúteo) y la otra pierna abrazada o estirada.',
      'Empuja con el talón de apoyo elevando la cadera hasta alinear hombro-cadera-rodilla apretando glúteo (no lumbar).',
      'Mantén 2 segundos arriba y baja lento sin apoyar del todo antes de la siguiente repetición.',
    ],
  },
  gym_standing_calf_raises_edging: {
    diagramType: 'none',
    equipmentText: ['Escalón estable o disco bajo punteras', 'Mancuerna o mochila lastrada (opcional)'],
    howToPerform: [
      'Coloca la puntera/metatarso de un pie sobre el borde del escalón manteniendo la rodilla completamente estirada.',
      'Baja el talón despacio hasta sentir estiramiento en el gemelo y pausa 1 segundo abajo.',
      'Sube explosivo hasta el punto más alto sobre el dedo gordo y sostén 2 segundos arriba.',
    ],
  },
  gym_seated_soleus_raises: {
    diagramType: 'none',
    equipmentText: ['Banco para sentarse', 'Escalón o disco bajo pies', 'Barra o mancuernas sobre rodillas'],
    howToPerform: [
      'Siéntate con rodillas dobladas a 90° y coloca las punteras sobre un escalón o disco con la carga sobre la parte baja de los muslos.',
      'Deja descender los talones al máximo en 2 segundos controlados.',
      'Eleva los talones tan alto como puedas apretando la zona baja de la pantorrilla y sostén 2 segundos arriba.',
    ],
  },
  gym_farmers_walk_heavy: {
    diagramType: 'none',
    equipmentText: ['Par de mancuernas o kettlebells pesadas (o una sola en Suitcase)'],
    howToPerform: [
      'Levanta las pesas con técnica de peso muerto y colócate erguido con hombros atrás y abajo (sin encoger trapecios).',
      'Camina 30–40 metros con pasos cortos, rápidos y firmes sin dejar que las pesas oscilen o golpeen los muslos.',
      'Posa las cargas en el suelo doblando rodillas antes de que la mano se abra de golpe.',
    ],
  },
  gym_uphill_water_jug_carries_me: {
    diagramType: 'none',
    equipmentText: ['Mochila ergonómica + garrafas de agua (15–25% PC)', 'Pendiente pronunciada o cajón alto/step-mill'],
    howToPerform: [
      'Carga la mochila con el peso exacto en garrafas de agua y ajústala firme al cinturón lumbar.',
      'Sube de forma continua y rítmica durante 30–45 min manteniendo respiración nasal/Z2 mientras las piernas acumulan fatiga.',
      'Si estás en montaña, vacía las garrafas arriba para descender sin impacto articular.',
    ],
  },

  // === 04_core_tension.mjs (24) ===
  core_front_lever_static_prog: {
    diagramType: 'none',
    equipmentText: ['Barra de dominadas o anillas'],
    howToPerform: [
      'Cuélgate con brazos completamente estirados y deprime escápulas activando el dorsal ancho.',
      'Eleva la cadera y las piernas en el nivel elegido (Tuck, 1 pierna o Completo) hasta dejar la espalda paralela al suelo.',
      'Sostén la horizontal 8–12 segundos sin doblar codos ni hundir la pelvis y baja controlado.',
    ],
  },
  core_front_lever_pullups_thrust: {
    diagramType: 'none',
    equipmentText: ['Barra de dominadas o anillas'],
    howToPerform: [
      'Desde tu nivel de Front Lever horizontal (ej. Tuck o Advanced Tuck), rema llevando la barra hacia las caderas.',
      'En Ice Cream Makers, parte desde arriba de una dominada, extiende los brazos adelante hasta quedar horizontal 1s y vuelve.',
      'Mantén siempre brazos rectos en la fase horizontal y controla el descenso.',
    ],
  },
  core_hanging_lsit: {
    diagramType: 'none',
    equipmentText: ['Barra de dominadas o anillas'],
    howToPerform: [
      'Cuélgate en barra con escápulas deprimidas (pecho orgulloso) y piernas juntas.',
      'Sin balancear ni echar los hombros muy atrás, sube las piernas rectas hasta formar 90° (escuadra en L) con las punteras en punta.',
      'Mantén 10–20 segundos respirando corto sin dejar caer los pies.',
    ],
  },
  core_toes_to_bar_rooftouch: {
    diagramType: 'none',
    equipmentText: ['Barra de dominadas o presas cómodas en techo'],
    howToPerform: [
      'Cuélgate en posición hollow sin péndulo previo.',
      'Presiona la barra hacia abajo con brazos rectos y eleva pies de forma lenta hasta tocar la barra o un punto fijo del techo.',
      'Desciende en 3 segundos controlados frenando cualquier balanceo al llegar abajo.',
    ],
  },
  core_windshield_wipers_bar: {
    diagramType: 'none',
    equipmentText: ['Barra de dominadas'],
    howToPerform: [
      'Sube las piernas hacia la barra colocando las espinillas paralelas a ella (cadera flexionada).',
      'Manteniendo brazos firmes y pecho estable, rota las piernas juntas de un lado a otro como un limpiaparabrisas.',
      'Controla ambos extremos del arco sin dejarte caer por gravedad.',
    ],
  },
  core_pallof_press_antirotation: {
    diagramType: 'none',
    equipmentText: ['Polea con agarre simple o banda elástica anclada lateralmente'],
    howToPerform: [
      'Colócate de lado respecto al anclaje, sujeta el agarre pegado al centro del esternón y separa los pies.',
      'Extiende ambos brazos al frente lentamente resistiendo la fuerza lateral que intenta rotar tu tronco.',
      'Sostén 3 segundos estirado con caderas cuadradas, vuelve al pecho y cambia de lado tras la serie.',
    ],
  },
  core_rkc_max_tension_plank: {
    diagramType: 'none',
    equipmentText: ['Sin material (suelo / esterilla)'],
    howToPerform: [
      'Colócate en plancha sobre antebrazos con manos separadas (sin entrelazar) y punteras firmes.',
      'Bascula la pelvis en retroversión, aprieta glúteos al máximo e imagina arrastrar codos hacia punteras y punteras hacia codos.',
      'Sostén esa contracción máxima irradiada 12–15 segundos exhalando corto a presión y descansa 45s.',
    ],
  },
  core_two_point_plank_horst: {
    diagramType: 'none',
    equipmentText: ['Sin material (suelo / esterilla)'],
    howToPerform: [
      'Adopta plancha alta con pies separados al ancho de hombros y manos justo debajo de ellos.',
      'Despega una mano hacia delante (o mano y pie contrarios en nivel 2 apoyos) sin que la cadera gire ni un milímetro.',
      'Sostén 5–10 segundos, apoya suave y alterna diagonales manteniendo la línea pélvica plana.',
    ],
  },
  core_side_plank_rotation_raise: {
    diagramType: 'none',
    equipmentText: ['Sin material (suelo / esterilla)'],
    howToPerform: [
      'Apóyate lateralmente sobre un antebrazo con el codo justo bajo el hombro y piernas alineadas.',
      'Eleva la cadera formando una línea recta y pasa el brazo libre por debajo del tronco rotando suave (o sube/baja la cadera).',
      'Vuelve a abrir el pecho arriba de forma controlada y repite antes de cambiar de lado.',
    ],
  },
  core_copenhagen_adductor_plank: {
    diagramType: 'none',
    equipmentText: ['Banco o cajón estable', 'Esterilla'],
    howToPerform: [
      'Túmbate de lado con el antebrazo en el suelo y apoya el interior de la rodilla (o tobillo) superior sobre el banco.',
      'Eleva la cadera juntando la pierna inferior por debajo hasta alinear tronco y piernas.',
      'Sostén la isometría 15–30 segundos apretando aductores sin girar pelvis y cambia de lado.',
    ],
  },
  core_ab_wheel_rollout: {
    diagramType: 'none',
    equipmentText: ['Rueda abdominal (Ab Wheel)', 'Almohadilla o esterilla para rodillas'],
    howToPerform: [
      'Arrodíllate sobre la esterilla, agarra la rueda con brazos estirados y mete glúteos en retroversión pélvica.',
      'Rueda hacia delante llevando cadera y brazos al unísono solo hasta donde mantengas el abdomen plano (sin arquear lumbar).',
      'Aprieta dorsales y abdomen para recoger la rueda de vuelta hacia las rodillas.',
    ],
  },
  core_rings_superman_fallout: {
    diagramType: 'none',
    equipmentText: ['Anillas de gimnasia bajas (a 20–30 cm del suelo)'],
    howToPerform: [
      'Colócate en plancha inclinada sobre las anillas con cuerpo recto y glúteos apretados.',
      'Deja avanzar las manos hacia delante por encima de la cabeza manteniendo brazos estirados y pelvis bloqueada.',
      'Frena en tu máxima extensión segura sin hundir la espalda baja y tira hacia atrás con dorsales y core.',
    ],
  },
  core_the_larva_walkout: {
    diagramType: 'none',
    equipmentText: ['Sin material (suelo / esterilla)'],
    howToPerform: [
      'Desde posición de plancha alta, camina con las manos hacia delante en pasos diminutos sin mover los pies.',
      'Avanza hasta la máxima extensión donde sigas manteniendo retroversión pélvica sin dolor lumbar y aguanta 3 segundos.',
      'Camina de vuelta con las manos hasta la vertical de hombros sin balancear caderas.',
    ],
  },
  core_turkish_getup_tgu: {
    diagramType: 'none',
    equipmentText: ['Kettlebell o mancuerna individual', 'Esterilla'],
    howToPerform: [
      'Túmbate boca arriba con la pesa bloqueada verticalmente en una mano, esa misma rodilla doblada y el brazo libre a 45°.',
      'Pasa secuencia a secuencia mirando siempre la pesa: apoya codo → mano → eleva cadera → pasa pierna a rodilla → levántate.',
      'Invierte exactamente los 6 pasos con control lento hasta volver tumbado y repite al otro lado.',
    ],
  },
  core_hollow_body_hold_rocks: {
    diagramType: 'none',
    equipmentText: ['Sin material (suelo / esterilla)'],
    howToPerform: [
      'Túmbate boca arriba, pega toda la zona lumbar al suelo llevando costillas hacia el pubis y despega hombros.',
      'Extiende piernas juntas y brazos atrás (o adelante si cuesta más) solo tan bajo como la lumbar siga pegada.',
      'Sostén inmóvil (Hold) o balancea en arco suave (Rocks) sin perder la forma de plátano rígido.',
    ],
  },
  core_posterior_superman_reverse_plank: {
    diagramType: 'none',
    equipmentText: ['Sin material (suelo / esterilla)', 'Banco o silla (opcional)'],
    howToPerform: [
      'Alterna según variante: en Kneeling Superman (cuadrupedia), estira brazo y pierna contrarios horizontales 5s sin mover pelvis.',
      'En Reverse Plank, apoya talones y manos atrás empujando la cadera arriba hasta formar una tabla recta mirando al techo 30s.',
      'Respira fluido manteniendo glúteos y cadena posterior activos sin sobrecargar cuello.',
    ],
  },
  core_scotts_killer_core_circuit: {
    diagramType: 'none',
    equipmentText: ['Barra de dominadas', 'Esterilla', 'Cronómetro'],
    howToPerform: [
      'Prepara el cronómetro en 10 estaciones de 45s trabajo : 20s transición.',
      'Ejecuta en orden: 1. Bird-dog, 2. Wipers suelo, 3. Plancha 3 apoyos, 4. Kayaker, 5. Elevación piernas, 6. Puente 1 pierna, 7. Tijeras L-sit, 8. Plancha lateral, 9. Superman, 10. Bicicleta.',
      'Descansa 3 minutos al acabar la vuelta y repite 1 o 2 vueltas más manteniendo calidad lumbar.',
    ],
  },
  core_treadmill_hand_walking: {
    diagramType: 'none',
    equipmentText: ['Cinta de correr (1.5–2.5 km/h) o esterilla (para toques de hombro)'],
    howToPerform: [
      'Ajusta la cinta a velocidad mínima (1.5–2 km/h) ANTES de colocar las manos sobre la banda en posición de plancha.',
      'Camina con pasos cortos de manos bajo los hombros manteniendo pelvis cuadrada y pies detrás de la cinta (o elevados en banco).',
      'Si entrenas en suelo, realiza toques alternos de hombro en plancha sin balancear la cadera.',
    ],
  },
  core_wall_tictac_toe: {
    diagramType: 'none',
    equipmentText: ['Muro de bloque desplomado (25–45°) con colchoneta', 'Pies de gato'],
    howToPerform: [
      'Cuélgate de dos buenas presas de mano en desplome con escápulas activas.',
      'Sin columpiarte, lleva un pie a tocar silenciosamente 3 presas distintas (baja, media a altura de rodilla, alta a cadera) volviendo al aire entre toques.',
      'Repite exactamente las 3 alturas con el otro pie manteniendo las caderas pegadas al muro.',
    ],
  },
  core_wall_diagonal_hold_5s: {
    diagramType: 'none',
    equipmentText: ['Muro de bloque desplomado (30–45°) con colchoneta', 'Pies de gato'],
    howToPerform: [
      'Colócate en desplome con dos manos positivas y un pie lejano en el lado opuesto.',
      'Clava primero la puntera haciendo garra hacia dentro, aprieta glúteo y abdomen para anular el giro y suelta una mano.',
      'Mantén el cuerpo congelado en esa diagonal mano-pie durante 5 segundos sin hacer puerta y cambia de lado.',
    ],
  },
  core_wall_resistance_band_hips_foot: {
    diagramType: 'none',
    equipmentText: ['Muro de bloque con travesía', 'Pies de gato', 'Banda elástica larga + compañero'],
    howToPerform: [
      'Pasa una banda elástica por tu cintura (o tobillo) mientras tu compañero la sujeta suavemente tirando hacia atrás fuera de la pared.',
      'Escala 8–12 movimientos manteniendo la pelvis pegada al muro y clavando cada pie contra la tensión de la goma.',
      'Descansa 2 minutos y repite la secuencia sin goma sintiendo la ganancia de estabilidad.',
    ],
  },
  core_board_walkarounds_feet_off: {
    diagramType: 'none',
    equipmentText: ['Plafón desplomado >40° (Board / Spray Wall) con colchoneta', 'Pies de gato'],
    howToPerform: [
      'En Walkarounds: cuélgate de dos cantos buenos y camina con los pies en círculo todo lo lejos que puedas sin soltarlos.',
      'En Feet Off: haz un bloque fácil soltando ambos pies al aire durante 2s tras cada mano y volviendo a clavarlos sin patada.',
      'Usa presas de mano generosas para que el límite sea el abdomen y los pies, no los dedos.',
    ],
  },
};
