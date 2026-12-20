import type {
  ExerciseItem,
  MacrocyclePhaseId,
  MacrocyclePlanMobile,
  MesocycleBlock,
  PlannedWorkoutSession,
  UserBenchmarksState,
} from '../types.ts';
import { evaluateUserAssessment } from './assessmentEngine.ts';
import { computeExerciseLoad } from './loadCalculator.ts';
import { sortSessionPhysiologically } from './planEngine.ts';

export interface CrimpdSkillTemplateDef {
  id: string;
  title: string;
  badge: string;
  weeksTotal: number;
  sessionsPerWeek: number;
  accentHex: string;
  focusArea: 'fingers' | 'endurance' | 'power_endurance' | 'power_boulder' | 'pull' | 'core' | 'prehab' | 'taper';
  summary: string;
  progressionLogic: string;
  citation: string;
  blocks: Array<{
    name: string;
    phaseId: MacrocyclePhaseId | 'deload';
    weeksCount: number;
    isDeload?: boolean;
    sessions: Array<{
      dayOfWeek: 1 | 2 | 3 | 4 | 5 | 6 | 7;
      title: string;
      exerciseIds: string[];
      notes: string;
    }>;
  }>;
}

export const CRIMPD_SKILL_TEMPLATES: CrimpdSkillTemplateDef[] = [
  {
    id: 'tpl_maw_med_fingers',
    title: 'Fuerza de Dedos: MAW → MED (Eva López)',
    badge: 'Dedos · 10 sem',
    weeksTotal: 10,
    sessionsPerWeek: 3,
    accentHex: '#ff9500',
    focusArea: 'fingers',
    summary:
      'Secuencia óptima demostrada (+10% vs +2% en orden inverso): 4 sem de regleta 18–20 mm lastrada, 2 sem de descarga tendinosa y 4 sem de regleta mínima.',
    progressionLogic: 'Sem 1–4 MAW lastrado (≥48 h) → Sem 5–6 Descarga (−50%) → Sem 7–10 MED regleta mínima',
    citation: 'Consuegra p. 124 · López-Rivera (2012/2014d) · CB1 p. 229',
    blocks: [
      {
        name: 'Bloque 1 · MAW 18–20 mm Lastrado (4 sem)',
        phaseId: 'max_strength',
        weeksCount: 4,
        sessions: [
          {
            dayOfWeek: 2,
            title: 'MAW 20 mm (7–10 s) + Tracción VL20',
            exerciseIds: [
              'mob_warmup_progressive_100moves',
              'finger_crimpd_max_hangs_7s_90pct',
              'gym_weighted_pullup_vl20',
              'prehab_reverse_wrist_curls_horst',
            ],
            notes: 'Dejar 1–3 s de margen (EL). Subir +1–2 kg al superar 13 s cómodos.',
          },
          {
            dayOfWeek: 5,
            title: 'MAW 20 mm + Empuje Antagonista y Core',
            exerciseIds: [
              'mob_warmup_progressive_100moves',
              'finger_crimpd_max_hangs_10s_85pct',
              'gym_strict_pushups',
              'core_hanging_lsit',
              'mob_forearm_flexor_extensor_post',
            ],
            notes: 'Respetar ≥72 h desde Martes; parar si se abre el agarre >15° (Feehally p. 105).',
          },
          {
            dayOfWeek: 7,
            title: 'Movilidad Cadera/Torácica + Prehab Codo',
            exerciseIds: [
              'mob_open_wall_squat_legswings',
              'prehab_vagy_bentover_iyt_band',
              'mob_open_book_thoracic_arch',
              'mob_pnf_pancake_adductors_crac',
            ],
            notes: 'Sin carga en dedos; PNF post-activación en día libre (Consuegra p. 224).',
          },
        ],
      },
      {
        name: 'Bloque 2 · Descarga y Remodelado Tendinoso (2 sem)',
        phaseId: 'deload',
        weeksCount: 2,
        isDeload: true,
        sessions: [
          {
            dayOfWeek: 2,
            title: 'Descarga Técnica + Pies Silenciosos',
            exerciseIds: [
              'mob_warmup_progressive_100moves',
              'foot_silent_feet_precision',
              'move_straight_arm_hip_initiation',
              'mob_open_book_thoracic_arch',
            ],
            notes: 'Volumen reducido 50%; cero regletas máximas.',
          },
          {
            dayOfWeek: 5,
            title: 'Salud Tendinosa Suave + Antagonistas',
            exerciseIds: [
              'prehab_tendon_glides_lumbricals_interossei',
              'finger_nohang_recruitment_pulls',
              'prehab_reverse_wrist_curls_horst',
              'mob_forearm_flexor_extensor_post',
            ],
            notes: 'Mantener estímulo suave sin fatiga para consolidar colágeno.',
          },
        ],
      },
      {
        name: 'Bloque 3 · MED Regleta Mínima PC (4 sem)',
        phaseId: 'max_strength',
        weeksCount: 4,
        sessions: [
          {
            dayOfWeek: 2,
            title: 'Min-Edge (MED) PC + Bloque Técnico',
            exerciseIds: [
              'mob_warmup_progressive_100moves',
              'finger_min_edge_lopez_med',
              'core_pallof_press_antirotation',
              'prehab_reverse_wrist_curls_horst',
            ],
            notes: 'Sin lastre; buscar la regleta más pequeña controlable 10 s con 3 s de margen.',
          },
          {
            dayOfWeek: 5,
            title: 'Min-Edge (MED) + Pinza y Prehab',
            exerciseIds: [
              'mob_warmup_progressive_100moves',
              'finger_min_edge_lopez_med',
              'finger_pinch_block_lift_broad',
              'mob_forearm_flexor_extensor_post',
            ],
            notes: 'Mínimo 48–72 h entre sesiones; alternar semiarqueo y extensión abierta.',
          },
        ],
      },
    ],
  },
  {
    id: 'tpl_aerobic_arc_base',
    title: 'Base Aeróbica: ARC y Capilarización',
    badge: 'Resistencia · 6 sem',
    weeksTotal: 6,
    sessionsPerWeek: 3,
    accentHex: '#1d85e1',
    focusArea: 'endurance',
    summary:
      'Construye capilarización y densidad mitocondrial en antebrazo (bomba 1–2/5) hasta dominar 45 min continuos antes de subir grado.',
    progressionLogic: 'Sem 1–3 Progresión ARC (15→30→45 min) → Sem 4 Descarga → Sem 5–6 Umbral + AeroPow',
    citation: 'Hague & Hunter pp. 245–246 · Consuegra pp. 161–163',
    blocks: [
      {
        name: 'Semanas 1–3 · Acumulación Aeróbica (ARC)',
        phaseId: 'base_accumulation',
        weeksCount: 3,
        sessions: [
          {
            dayOfWeek: 1,
            title: 'ARC Continuo + Técnica de Pies',
            exerciseIds: [
              'mob_warmup_progressive_100moves',
              'foot_silent_feet_precision',
              'end_arc_continuous_aerobic',
              'mob_forearm_flexor_extensor_post',
            ],
            notes: 'Mantener bomba ≤2/5 (RPE 4–6). Primero llega a 45 min, luego sube grado.',
          },
          {
            dayOfWeek: 3,
            title: 'Gym Antagonistas + Core (0 carga dedos)',
            exerciseIds: [
              'mob_shoulder_stick_dislocates_starfish',
              'gym_strict_pushups',
              'gym_bulgarian_split_squat',
              'core_rkc_max_tension_plank',
              'mob_pnf_hamstrings_pike',
            ],
            notes: 'Fuerza general para proteger articulaciones sin interferir con la capilarización.',
          },
          {
            dayOfWeek: 5,
            title: 'AeroCap Intermitente + Recuperación Activa',
            exerciseIds: [
              'mob_warmup_progressive_100moves',
              'end_crimpd_aerocap_on_the_minute',
              'prehab_reverse_wrist_curls_horst',
              'mob_forearm_flexor_extensor_post',
            ],
            notes: 'Pausa si la bomba supera 2/5; busca reposos creativos y respiración fluida.',
          },
        ],
      },
      {
        name: 'Semana 4 · Descarga de Asimilación (1 sem)',
        phaseId: 'deload',
        weeksCount: 1,
        isDeload: true,
        sessions: [
          {
            dayOfWeek: 2,
            title: 'Rodaje Técnico Suave (50% vol)',
            exerciseIds: [
              'mob_warmup_progressive_100moves',
              'move_straight_arm_hip_initiation',
              'mob_open_book_thoracic_arch',
            ],
            notes: 'Recuperación completa antes de introducir intervalos de umbral.',
          },
        ],
      },
      {
        name: 'Semanas 5–6 · Consolidación AeroPow / Umbral (2 sem)',
        phaseId: 'power_endurance_pe',
        weeksCount: 2,
        sessions: [
          {
            dayOfWeek: 1,
            title: 'Intervalos de Umbral (RPE 7–8)',
            exerciseIds: [
              'mob_warmup_progressive_100moves',
              'end_crimpd_aeropow_intervals',
              'mob_forearm_flexor_extensor_post',
            ],
            notes: 'Ratio 1:1 en el umbral sin llegar al fallo completo.',
          },
          {
            dayOfWeek: 4,
            title: 'ARC Consolidación 40–45 min + Core',
            exerciseIds: [
              'mob_warmup_progressive_100moves',
              'end_arc_continuous_aerobic',
              'core_pallof_press_antirotation',
              'mob_open_book_thoracic_arch',
            ],
            notes: 'Mantener base aeróbica estable mientras toleras mayor continuidad.',
          },
        ],
      },
    ],
  },
  {
    id: 'tpl_pe_peak_4x4',
    title: 'Power Endurance Pico: 4×4 y Repeaters',
    badge: 'PE · 4 sem',
    weeksTotal: 4,
    sessionsPerWeek: 3,
    accentHex: '#212b46',
    focusArea: 'power_endurance',
    summary:
      'Bloque intensivo corto de tolerancia anaeróbica láctica (máx. 2×/sem para evitar daño mitocondrial) + 1 sesión de soporte aeróbico.',
    progressionLogic: 'Sem 1–3 Máx. 2×/sem PE (4×4 + Repeaters 7:3) + 1× ARC → Sem 4 Descarga −50%',
    citation: 'Hörst pp. 386, 391, 456 · Hague & Hunter pp. 254–257',
    blocks: [
      {
        name: 'Semanas 1–3 · Sobrecarga Power Endurance (3 sem)',
        phaseId: 'power_endurance_pe',
        weeksCount: 3,
        sessions: [
          {
            dayOfWeek: 2,
            title: '4×4 en Bloque (3–4 grados bajo máx.)',
            exerciseIds: [
              'mob_warmup_progressive_100moves',
              'end_4x4_bouldering_horst',
              'prehab_reverse_wrist_curls_horst',
              'mob_forearm_flexor_extensor_post',
            ],
            notes: 'Al completar los 16 bloques con margen, sube 1 solo bloque un grado (Hague p. 256).',
          },
          {
            dayOfWeek: 4,
            title: 'Soporte Aeróbico Suave + Movilidad',
            exerciseIds: [
              'mob_warmup_progressive_100moves',
              'end_arc_continuous_aerobic',
              'mob_open_book_thoracic_arch',
            ],
            notes: 'Solo bomba 1–2/5 para limpiar fatiga sin añadir estrés láctico.',
          },
          {
            dayOfWeek: 6,
            title: 'Repeaters 7:3 en Multipresa (AnCap)',
            exerciseIds: [
              'mob_warmup_progressive_100moves',
              'finger_crimpd_repeaters_7_3_80pct',
              'core_hollow_body_hold_rocks',
              'mob_forearm_flexor_extensor_post',
            ],
            notes: 'No pasar de 2 sesiones anaeróbicas/semana ni >4 semanas seguidas (Hörst p. 387).',
          },
        ],
      },
      {
        name: 'Semana 4 · Descarga y Supercompensación (1 sem)',
        phaseId: 'deload',
        weeksCount: 1,
        isDeload: true,
        sessions: [
          {
            dayOfWeek: 2,
            title: 'Activación Corta + Técnica Limpia',
            exerciseIds: [
              'mob_warmup_progressive_100moves',
              'foot_silent_feet_precision',
              'mob_pnf_pancake_adductors_crac',
            ],
            notes: 'Asimilar el bloque de PE antes de roca o encadenes.',
          },
        ],
      },
    ],
  },
  {
    id: 'tpl_boulder_power_board',
    title: 'Bloque Límite, Board y Potencia RFD',
    badge: 'Potencia · 6 sem',
    weeksTotal: 6,
    sessionsPerWeek: 3,
    accentHex: '#eb5757',
    focusArea: 'power_boulder',
    summary:
      'Maximiza reclutamiento neural y fuerza de contacto (1–5 movimientos duros, descansos ≥3 min, ratio 50:50 en plafón).',
    progressionLogic: 'Sem 1–3 Bloque Límite + RFD → Sem 4 Descarga → Sem 5–6 Pico de Potencia',
    citation: 'Feehally Cap. 10 pp. 208–217 · Consuegra pp. 138–140, 231',
    blocks: [
      {
        name: 'Semanas 1–3 · Reclutamiento y Fuerza en Plafón (3 sem)',
        phaseId: 'power_rfd',
        weeksCount: 3,
        sessions: [
          {
            dayOfWeek: 2,
            title: 'Bloque Límite (50:50) + Core en Desplome',
            exerciseIds: [
              'mob_warmup_progressive_100moves',
              'power_limit_bouldering_board',
              'core_board_walkarounds_feet_off',
              'mob_forearm_flexor_extensor_post',
            ],
            notes: 'Descanso ≥3 min; termina si pierdes potencia o caes antes del paso 3 (Consuegra p. 231).',
          },
          {
            dayOfWeek: 4,
            title: 'Fuerza General Antagonistas + Cadena Posterior',
            exerciseIds: [
              'mob_open_wall_squat_legswings',
              'gym_barbell_deadlift_strength',
              'gym_strict_pushups',
              'prehab_vagy_bentover_iyt_band',
            ],
            notes: '0 estrés en dedos; potencia la tensión de cuerpo completo.',
          },
          {
            dayOfWeek: 6,
            title: 'RFD Dedos + Dinámicos / Coordinación',
            exerciseIds: [
              'mob_warmup_progressive_100moves',
              'power_crimpd_rfd_explosive_pulls',
              'power_coordination_clutch_paddle',
              'prehab_reverse_wrist_curls_horst',
            ],
            notes: 'Corta cualquier serie en cuanto baje la velocidad de ejecución (VL20).',
          },
        ],
      },
      {
        name: 'Semana 4 · Descarga Neural (1 sem)',
        phaseId: 'deload',
        weeksCount: 1,
        isDeload: true,
        sessions: [
          {
            dayOfWeek: 2,
            title: 'Volumen Suave 75:25 + Movilidad',
            exerciseIds: [
              'mob_warmup_progressive_100moves',
              'move_opposing_forces_sidepull_gaston_undercling',
              'mob_open_book_thoracic_arch',
            ],
            notes: 'Recuperación completa de SNC y piel.',
          },
        ],
      },
      {
        name: 'Semanas 5–6 · Pico de Potencia (2 sem)',
        phaseId: 'power_rfd',
        weeksCount: 2,
        sessions: [
          {
            dayOfWeek: 2,
            title: 'Board Máxima Intensidad + Descanso Largo',
            exerciseIds: [
              'mob_warmup_progressive_100moves',
              'power_limit_bouldering_board',
              'mob_forearm_flexor_extensor_post',
            ],
            notes: 'Alta calidad y pocos intentos máximos con ≥4 min entre pegues.',
          },
          {
            dayOfWeek: 5,
            title: 'Potencia Explosiva + Prehab Hombro',
            exerciseIds: [
              'mob_warmup_progressive_100moves',
              'power_crimpd_rfd_explosive_pulls',
              'prehab_vagy_bentover_iyt_band',
            ],
            notes: 'Sesión breve y explosiva para llegar fresco al objetivo.',
          },
        ],
      },
    ],
  },
  {
    id: 'tpl_pull_strength_vl20',
    title: 'Tracción 1RM (VL20) y Tren Superior',
    badge: 'Tracción · 6 sem',
    weeksTotal: 6,
    sessionsPerWeek: 3,
    accentHex: '#ea580c',
    focusArea: 'pull',
    summary:
      'Sube tu fuerza relativa de tracción (dominada lastrada + bloqueos + antagonistas) parando siempre al VL20 para evitar hipertrofia excesiva y lesión de codo.',
    progressionLogic: 'Sem 1–3 Base 85–90% VL20 → Sem 4 Descarga codo → Sem 5–6 Pico 90–95% (1–3 reps)',
    citation: 'Consuegra pp. 128–136, 173 · Feehally Cap. 13 p. 254',
    blocks: [
      {
        name: 'Semanas 1–3 · Fuerza Tracción VL20 (3 sem)',
        phaseId: 'max_strength',
        weeksCount: 3,
        sessions: [
          {
            dayOfWeek: 1,
            title: 'Dominadas Lastradas VL20 + Empuje y Core',
            exerciseIds: [
              'mob_shoulder_stick_dislocates_starfish',
              'gym_weighted_pullup_vl20',
              'gym_dips_90deg_antagonist',
              'core_hanging_lsit',
              'prehab_reverse_wrist_curls_horst',
            ],
            notes: 'Al superar 6 reps limpias sube +2.5 kg; corta al perder 15–20% de velocidad.',
          },
          {
            dayOfWeek: 4,
            title: 'Bloqueos Isométricos + Remo y Rotadores',
            exerciseIds: [
              'mob_shoulder_stick_dislocates_starfish',
              'gym_lockoffs_isometric_angles',
              'gym_barbell_row_pronated',
              'prehab_vagy_bentover_iyt_band',
            ],
            notes: 'Descanso ≥3 min; evita agarre supino o muy ancho si notas molestia en hombro.',
          },
          {
            dayOfWeek: 6,
            title: 'Cadena Posterior + Movilidad Torácica',
            exerciseIds: [
              'mob_open_wall_squat_legswings',
              'gym_barbell_deadlift_strength',
              'core_pallof_press_antirotation',
              'mob_open_book_thoracic_arch',
            ],
            notes: 'Complemento clave para estabilidad y transferencia en desplomes.',
          },
        ],
      },
      {
        name: 'Semana 4 · Descarga Codo y Hombro (1 sem)',
        phaseId: 'deload',
        weeksCount: 1,
        isDeload: true,
        sessions: [
          {
            dayOfWeek: 2,
            title: 'Prehab Codo + Movilidad Activa',
            exerciseIds: [
              'mob_shoulder_stick_dislocates_starfish',
              'prehab_reverse_wrist_curls_horst',
              'prehab_pronator_supinator_hammer',
              'mob_open_book_thoracic_arch',
            ],
            notes: 'Pausa obligatoria para prevenir epicondilitis/epitrocleítis (Feehally p. 254).',
          },
        ],
      },
      {
        name: 'Semanas 5–6 · Fuerza Máxima 90–95% 1RM (2 sem)',
        phaseId: 'max_strength',
        weeksCount: 2,
        sessions: [
          {
            dayOfWeek: 1,
            title: 'Dominadas Máx 1–3 reps + Antagonistas',
            exerciseIds: [
              'mob_shoulder_stick_dislocates_starfish',
              'gym_weighted_pullup_vl20',
              'gym_strict_pushups',
              'prehab_reverse_wrist_curls_horst',
            ],
            notes: 'Series de 1–3 reps al 90–95% 1RM con 3–5 min de pausa (nunca al fallo).',
          },
          {
            dayOfWeek: 4,
            title: 'Bloqueos Máximos + Core en Barra',
            exerciseIds: [
              'mob_shoulder_stick_dislocates_starfish',
              'gym_lockoffs_isometric_angles',
              'core_windshield_wipers_bar',
              'mob_open_book_thoracic_arch',
            ],
            notes: 'Control escapular estricto en cada repetición.',
          },
        ],
      },
    ],
  },
  {
    id: 'tpl_core_overhang_tension',
    title: 'Core y Tensión Corporal en Desplome',
    badge: 'Core · 4 sem',
    weeksTotal: 4,
    sessionsPerWeek: 3,
    accentHex: '#ea580c',
    focusArea: 'core',
    summary:
      'Desarrolla tensión real pie-mano en desplomes >45° combinando barra (Front Lever / Wipers), muro y anti-rotación sin compresión lumbar.',
    progressionLogic: 'Sem 1–3 Progresión 15 s (CB3 p. 184) → Sem 4 Descarga + consolidación',
    citation: 'CB3 pp. 184–185 · Feehally Cap. 14 · Consuegra pp. 182–197',
    blocks: [
      {
        name: 'Semanas 1–3 · Tensión Progresiva (3 sem)',
        phaseId: 'hypertrophy_conditioning',
        weeksCount: 3,
        sessions: [
          {
            dayOfWeek: 1,
            title: 'Barra: Front Lever + Windshield Wipers',
            exerciseIds: [
              'mob_shoulder_stick_dislocates_starfish',
              'core_front_lever_static_prog',
              'core_windshield_wipers_bar',
              'mob_open_book_thoracic_arch',
            ],
            notes: 'Regla CB3 p. 184: al aguantar 15 s limpios, sube a la siguiente progresión.',
          },
          {
            dayOfWeek: 3,
            title: 'Tensión en Muro Desplomado + Pallof',
            exerciseIds: [
              'mob_warmup_progressive_100moves',
              'core_board_walkarounds_feet_off',
              'core_pallof_press_antirotation',
              'mob_pnf_hamstrings_pike',
            ],
            notes: 'Pies siempre silenciosos y activos; evita cortar pies innecesariamente.',
          },
          {
            dayOfWeek: 5,
            title: 'Core Suelo / Plancha RKC + Cadena Posterior',
            exerciseIds: [
              'mob_open_wall_squat_legswings',
              'core_rkc_max_tension_plank',
              'core_hollow_body_hold_rocks',
              'core_posterior_superman_reverse_plank',
            ],
            notes: 'Corta cada serie al perder alineación pélvica o aparecer temblor (House p. 232).',
          },
        ],
      },
      {
        name: 'Semana 4 · Descarga y Re-test Hollow Body (1 sem)',
        phaseId: 'deload',
        weeksCount: 1,
        isDeload: true,
        sessions: [
          {
            dayOfWeek: 3,
            title: 'Activación Ligera + Movilidad',
            exerciseIds: [
              'core_rkc_max_tension_plank',
              'mob_open_book_thoracic_arch',
              'mob_pnf_pancake_adductors_crac',
            ],
            notes: 'Al final de la semana repite el Test Hollow Body para actualizar tu nivel.',
          },
        ],
      },
    ],
  },
  {
    id: 'tpl_prehab_mobility_pnf',
    title: 'Prehab Tendones, Codo y Movilidad PNF',
    badge: 'Salud · 4 sem',
    weeksTotal: 4,
    sessionsPerWeek: 3,
    accentHex: '#7c3aed',
    focusArea: 'prehab',
    summary:
      'Bloque sin sobrecarga tendinosa para blindar codos (excéntricos 4–6 s), hombros (I-Y-T), dedos (lumbricales) y ganar rango real de cadera con PNF.',
    progressionLogic: '4 sem consistentes (3×/sem prehab + movilidad diaria 10–15 min)',
    citation: 'Consuegra pp. 217–224 · Hörst Cap. 6 · Hooper & Vagy',
    blocks: [
      {
        name: 'Semanas 1–4 · Blindaje Articular y PNF (4 sem)',
        phaseId: 'all_year_prehab_mobility',
        weeksCount: 4,
        sessions: [
          {
            dayOfWeek: 1,
            title: 'Codo, Muñeca y Estabilizadores de Hombro',
            exerciseIds: [
              'prehab_tendon_glides_lumbricals_interossei',
              'prehab_reverse_wrist_curls_horst',
              'prehab_pronator_supinator_hammer',
              'prehab_vagy_bentover_iyt_band',
            ],
            notes: 'Fase excéntrica lenta 4–6 s; dolor aceptable ≤2/10 volviendo a 0 en <24 h.',
          },
          {
            dayOfWeek: 3,
            title: 'Movilidad Cadera PNF CRAC + Torácica',
            exerciseIds: [
              'mob_open_wall_squat_legswings',
              'mob_open_book_thoracic_arch',
              'mob_pnf_pancake_adductors_crac',
              'mob_pnf_hamstrings_pike',
            ],
            notes: '2–4 ciclos PNF por zona en día sin escalada intensa (Consuegra p. 224).',
          },
          {
            dayOfWeek: 5,
            title: 'Prehab Completo + SMR Descarga',
            exerciseIds: [
              'prehab_tendon_glides_lumbricals_interossei',
              'prehab_vagy_bentover_iyt_band',
              'prehab_smr_foam_roller_sequence',
              'mob_forearm_flexor_extensor_post',
            ],
            notes: 'Regla Hörst: rodillo/SMR primero, estiramiento suave después.',
          },
        ],
      },
    ],
  },
  {
    id: 'tpl_tapering_trip',
    title: 'Tapering / Puesta a Punto Pre-Viaje (2 sem)',
    badge: 'Taper · 2 sem',
    weeksTotal: 2,
    sessionsPerWeek: 3,
    accentHex: '#10b981',
    focusArea: 'taper',
    summary:
      'Reduce el volumen un 40–60% manteniendo la intensidad neuromuscular alta para llegar con la máxima frescura y supercompensación a tu viaje o proyecto.',
    progressionLogic: 'Sem 1 Recorte −45% volumen → Sem 2 Recorte −60% + 2 días de descanso previo',
    citation: 'Mujika & Bosquet (Consuegra p. 239) · Feehally p. 61 · CB1 pp. 597–599',
    blocks: [
      {
        name: 'Semana 1 · Taper Fase 1 (−45% volumen, alta intensidad)',
        phaseId: 'peak_taper',
        weeksCount: 1,
        isDeload: true,
        sessions: [
          {
            dayOfWeek: 2,
            title: 'Toque Corto de Dedos + Bloque Fresco',
            exerciseIds: [
              'mob_warmup_progressive_100moves',
              'finger_crimpd_max_hangs_7s_90pct',
              'mob_forearm_flexor_extensor_post',
            ],
            notes: 'Recorta a 3 series máximas limpias (mitad de volumen), cero fatiga residual.',
          },
          {
            dayOfWeek: 5,
            title: 'Bloque Calidad Corta (45 min) + Movilidad',
            exerciseIds: [
              'mob_warmup_progressive_100moves',
              'power_limit_bouldering_board',
              'mob_open_book_thoracic_arch',
            ],
            notes: 'Termina sintiéndote con gasolina de sobra; NO usar la sesión como test (Consuegra p. 239).',
          },
        ],
      },
      {
        name: 'Semana 2 · Taper Final (−60% volumen + 2 días descanso)',
        phaseId: 'peak_taper',
        weeksCount: 1,
        isDeload: true,
        sessions: [
          {
            dayOfWeek: 2,
            title: 'Activación Breve Alta Calidad (25 min)',
            exerciseIds: [
              'mob_warmup_progressive_100moves',
              'finger_nohang_recruitment_pulls',
              'mob_open_book_thoracic_arch',
            ],
            notes: 'Solo activar reclutamiento; dejar los 2 últimos días de descanso completo/movilidad suave.',
          },
        ],
      },
    ],
  },
];

export function buildMacrocycleFromSkillTemplate(
  template: CrimpdSkillTemplateDef,
  user: UserBenchmarksState,
  exercisesById: Map<string, ExerciseItem>
): MacrocyclePlanMobile {
  const report = evaluateUserAssessment(user);
  const stamp = Date.now().toString(36);

  const mesocycles: MesocycleBlock[] = template.blocks.map((blk, bIdx) => {
    const sessions: PlannedWorkoutSession[] = blk.sessions.map((s, sIdx) => {
      const validIds = s.exerciseIds.filter((id) => exercisesById.has(id));
      const sortedIds = sortSessionPhysiologically(validIds, exercisesById);
      const overrides: Record<string, { customPrescription?: string }> = {};
      for (const id of sortedIds) {
        const ex = exercisesById.get(id);
        if (!ex) continue;
        if (
          ex.loadAdjustment.model === 'pct_total_hang' ||
          ex.loadAdjustment.model === 'pct_1rm_pull'
        ) {
          const lvl =
            ex.category === 'finger_strength' ? report.areas.fingers.level : report.areas.pull.level;
          const pctTarget = lvl === 'A' ? 84 : lvl === 'B' ? 88 : 93;
          const calc = computeExerciseLoad(ex, user, pctTarget);
          overrides[id] = {
            customPrescription: `Nivel ${lvl} · ${calc.headline}`,
          };
        }
      }
      return {
        id: `ses_${template.id}_${bIdx}_${sIdx}_${stamp}`,
        dayOfWeek: s.dayOfWeek,
        title: s.title,
        exerciseIds: sortedIds,
        notes: s.notes,
        overrides: Object.keys(overrides).length > 0 ? overrides : undefined,
      };
    });

    return {
      id: `meso_${template.id}_${bIdx}_${stamp}`,
      name: blk.name,
      phaseId: blk.phaseId,
      weeksCount: blk.weeksCount,
      isDeload: blk.isDeload,
      sessions,
    };
  });

  return {
    id: `plan_${template.id}_${stamp}`,
    name: `${template.title} (Nivel ${report.overallLevel})`,
    templateType: 'custom',
    activeMesocycleId: mesocycles[0]?.id || '',
    mesocycles,
    createdAt: new Date().toISOString(),
  };
}
