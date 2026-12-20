import { describe, it, expect } from 'vitest';
import ejerciciosJson from '../data/generated/ejercicios.json';
import taxonomiaJson from '../data/generated/taxonomia_ejercicios.json';
import reglasLesionesJson from '../data/generated/reglas_lesiones.json';
import type { ExerciseItem, InjuryRule, TaxonomyData } from '../types.ts';
import { getDefaultBenchmarks } from '../lib/loadCalculator.ts';
import {
  analyzeExerciseMuscles,
  buildExecutionGuide,
  evaluateExercisePrecautions,
  extractGlossaryTerms,
  getLoadProgressionGuidance,
  matchesExerciseSearch,
} from '../lib/exerciseGuidance.ts';
import { getRecommendedAlternatives } from '../lib/routineAssistant.ts';

const exercises = ejerciciosJson as ExerciseItem[];
const taxonomy = taxonomiaJson as TaxonomyData;
const injuryRules = reglasLesionesJson as unknown as Record<string, InjuryRule>;
const byId = new Map(exercises.map((e) => [e.id, e]));

describe('Phase 7: Search, Muscle Body Map, Load/Deload Guidance & Safe Alternatives', () => {
  it('searches accent-insensitively by name, muscle alias, goal/phase, and equipment', () => {
    const pullup = byId.get('gym_weighted_pullups_vl20')!;
    expect(matchesExerciseSearch(pullup, 'dominadas', taxonomy)).toBe(true);
    expect(matchesExerciseSearch(pullup, 'espalda', taxonomy)).toBe(true);
    expect(matchesExerciseSearch(pullup, 'fuerza maxima', taxonomy)).toBe(true);
    expect(matchesExerciseSearch(pullup, 'cinturon', taxonomy)).toBe(true);

    const rdl = byId.get('gym_romanian_deadlift_rdl')!;
    expect(matchesExerciseSearch(rdl, 'isquios', taxonomy)).toBe(true);
    expect(matchesExerciseSearch(rdl, 'gluteo', taxonomy)).toBe(true);
  });

  it('distinguishes primary vs secondary body zones and never fakes muscles on mental/global drills', () => {
    const maxHang = byId.get('finger_crimpd_max_hangs_7s_90pct')!;
    const hangAnalysis = analyzeExerciseMuscles(maxHang);
    expect(hangAnalysis.hasLocalizedBodyMap).toBe(true);
    expect(hangAnalysis.primaryZones).toContain('fingers_forearms');
    expect(hangAnalysis.secondaryZones).not.toContain('fingers_forearms');

    const pullup = byId.get('gym_weighted_pullups_vl20')!;
    const pullAnalysis = analyzeExerciseMuscles(pullup);
    expect(pullAnalysis.primaryZones).toContain('upper_back_lats');
    expect(pullAnalysis.primaryZones).toContain('biceps');

    const mentalCrux = byId.get('mental_crux_commitment_liar_delay')!;
    const mentalAnalysis = analyzeExerciseMuscles(mentalCrux);
    expect(mentalAnalysis.hasLocalizedBodyMap).toBe(false);
    expect(mentalAnalysis.primaryZones.length).toBe(0);
  });

  it('provides actionable increase, decrease, and deload guidance plus glossary terms', () => {
    const maxHang = byId.get('finger_crimpd_max_hangs_7s_90pct')!;
    const guidance = getLoadProgressionGuidance(maxHang, 1, true);
    expect(guidance.increaseRule).toContain('kg');
    expect(guidance.decreaseRule).toContain(maxHang.loadAdjustment.stopCriterion);
    expect(guidance.deloadRule).toContain('48h');
    expect(guidance.deloadBanner).toContain('descarga');

    const glossary = extractGlossaryTerms(maxHang);
    expect(glossary.some((g) => g.term === 'FDP' || g.term === 'PIP' || g.term === 'RPE')).toBe(true);
  });

  it('reports honest missingDataNotes when breathing or numerical load is not in the catalog', () => {
    const backSquat = byId.get('gym_barbell_back_squat')!;
    const squatGuide = buildExecutionGuide(backSquat);
    expect(squatGuide.startingPosition.length).toBeGreaterThan(15);
    expect(squatGuide.executionSteps.length).toBeGreaterThanOrEqual(2);

    const silentFeet = byId.get('foot_silent_ninja_feet')!;
    const feetGuide = buildExecutionGuide(silentFeet);
    expect(feetGuide.missingDataNotes.some((n) => n.toLowerCase().includes('respir'))).toBe(true);
  });

  it('explains injury, missing equipment, and high-tier precautions and suggests compatible alternatives', () => {
    const baseUser = getDefaultBenchmarks();
    const userWithPulleyNoCampus = {
      ...baseUser,
      currentRouteGrade: '6b',
      currentBoulderGrade: '6A',
      equipment: ['boulder_gym', 'weights_rings'] as typeof baseUser.equipment,
      activeInjuries: ['pulley_a2_a4'] as typeof baseUser.activeInjuries,
    };

    const campus = byId.get('campus_lvl4_skipping_rungs_135')!;
    const precautions = evaluateExercisePrecautions(campus, userWithPulleyNoCampus, injuryRules);
    expect(precautions.some((p) => p.kind === 'injury')).toBe(true);
    expect(precautions.some((p) => p.kind === 'missing_equipment')).toBe(true);
    expect(precautions.some((p) => p.kind === 'high_tier')).toBe(true);

    const alternatives = getRecommendedAlternatives(campus, exercises, userWithPulleyNoCampus, []);
    expect(alternatives.length).toBeGreaterThan(0);
    for (const alt of alternatives) {
      expect(alt.exercise.contraindicatedInjuries).not.toContain('pulley_a2_a4');
      expect(
        alt.exercise.requiredEquipment.length === 0 ||
          alt.exercise.requiredEquipment.some((eq) => userWithPulleyNoCampus.equipment.includes(eq))
      ).toBe(true);
    }
  });
});
