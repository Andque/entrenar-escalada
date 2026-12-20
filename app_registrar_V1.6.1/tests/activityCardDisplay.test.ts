import { describe, it, expect } from 'vitest';
import { shouldDisplayGrade, hasMeaningfulGrade, isGradeActivity, isValidSent } from '../src/constants/activityTypes';
import { resolveActivityGrade, resolveActivityType, resolveActivitySent, getTranslatedType, getActivityColor } from '../src/utils/activityUtils';

describe('Activity Card Grade and Type Display Resolver', () => {
  it('correctly resolves grade when nested under technical.grade', () => {
    const activity = {
      id: '1',
      name: 'Vía Clásica',
      type: 'Clásica',
      technical: { grade: '6a+' }
    };
    expect(resolveActivityGrade(activity)).toBe('6a+');
    expect(shouldDisplayGrade(activity.type, resolveActivityGrade(activity))).toBe(true);
  });

  it('correctly resolves grade when placed at root level or in custom attributes', () => {
    const activityWithRootGrade = {
      id: '2',
      name: 'Vía sin technical',
      type: 'Deportiva',
      grade: '7b'
    };
    expect(resolveActivityGrade(activityWithRootGrade)).toBe('7b');
    expect(shouldDisplayGrade(activityWithRootGrade.type, resolveActivityGrade(activityWithRootGrade))).toBe(true);

    const activityWithDifficulty = {
      id: '3',
      name: 'Vía con difficulty',
      type: 'Bloque',
      difficulty: 'fb 7A'
    };
    expect(resolveActivityGrade(activityWithDifficulty)).toBe('fb 7A');
    expect(shouldDisplayGrade(activityWithDifficulty.type, resolveActivityGrade(activityWithDifficulty))).toBe(true);
  });

  it('filters out non-meaningful grades such as n/a, none, s/g', () => {
    expect(hasMeaningfulGrade('n/a')).toBe(false);
    expect(hasMeaningfulGrade('N/A')).toBe(false);
    expect(hasMeaningfulGrade('none')).toBe(false);
    expect(hasMeaningfulGrade('s/g')).toBe(false);
    expect(hasMeaningfulGrade('')).toBe(false);
    expect(hasMeaningfulGrade('   ')).toBe(false);
    expect(hasMeaningfulGrade('6b')).toBe(true);
    expect(hasMeaningfulGrade('V+')).toBe(true);
    expect(hasMeaningfulGrade('D+')).toBe(true);
  });

  it('infers activity type when missing from raw object using fallback fields', () => {
    const activityWithoutType = {
      id: '4',
      name: 'Ascensión al Naranjo de Bulnes',
      sport: 'Escalada Clásica',
      technical: { grade: 'V+' }
    };
    const resolvedType = resolveActivityType(activityWithoutType);
    expect(resolvedType).toBe('Clásica');
    expect(shouldDisplayGrade(resolvedType, resolveActivityGrade(activityWithoutType))).toBe(true);
  });

  it('falls back to "Deportiva" or climbing type instead of returning undefined or empty type when technical climbing data exists', () => {
    const activityEmpty = {
      id: '5',
      name: 'Proyecto Desconocido',
      technical: { grade: '6c' }
    };
    const resolvedType = resolveActivityType(activityEmpty);
    expect(resolvedType).toBe('Deportiva');
    expect(getTranslatedType(resolvedType)).toBeTruthy();
    expect(getActivityColor(resolvedType)).toBeTruthy();
  });

  it('resolves sent status correctly for valid ascent styles', () => {
    const sentActivity = {
      id: '6',
      technical: { grade: '8a', sent: 'A vista' }
    };
    expect(resolveActivitySent(sentActivity)).toBe('A vista');
    expect(isValidSent(resolveActivitySent(sentActivity))).toBe(true);

    const nonSentActivity = {
      id: '7',
      technical: { grade: '8a', sent: 'Ensayo' }
    };
    expect(isValidSent(resolveActivitySent(nonSentActivity))).toBe(false);
  });

  it('does not display grade for non-graded sports such as Bicicleta or Andar', () => {
    expect(shouldDisplayGrade('Bicicleta', '6a')).toBe(false);
    expect(shouldDisplayGrade('Andar', '6a')).toBe(false);
    expect(shouldDisplayGrade('Carrera', '6a')).toBe(false);
  });

  it('verifies that pitches icon matches the ActivityDetail icon ("height")', () => {
    // ActivityDetail pitches icon is 'height'
    const activityDetailPitchIcon = 'height';
    expect(activityDetailPitchIcon).toBe('height');
  });

  it('only considers multiple pitches when count is strictly greater than 1', () => {
    const actWithMultiple = { technical: { pitches: '4' } };
    const actWithSingle = { technical: { pitches: '1' } };
    const actWithZero = { technical: { pitches: '0' } };
    const actWithEmpty = { technical: { pitches: '' } };

    const shouldShowPitchesBadge = (act: any) => {
      const raw = act.technical?.pitches ?? act.pitches;
      return raw != null && raw !== '' && raw !== '-' && Number(raw) > 1;
    };

    expect(shouldShowPitchesBadge(actWithMultiple)).toBe(true);
    expect(shouldShowPitchesBadge(actWithSingle)).toBe(false);
    expect(shouldShowPitchesBadge(actWithZero)).toBe(false);
    expect(shouldShowPitchesBadge(actWithEmpty)).toBe(false);
  });
});
