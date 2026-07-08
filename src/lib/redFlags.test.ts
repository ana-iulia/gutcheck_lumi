import { describe, expect, it } from 'vitest'
import { checkRedFlags, type RedFlagLog, type SymptomType } from './redFlags'

const NOW = new Date('2026-07-08T12:00:00Z')

function log(symptomType: SymptomType, daysAgo: number): RedFlagLog {
  return { symptomType, loggedAt: new Date(NOW.getTime() - daysAgo * 86_400_000) }
}

describe('checkRedFlags', () => {
  it('stays quiet with no logs', () => {
    expect(checkRedFlags([], NOW)).toEqual({ triggered: false, reasons: [] })
  })

  it('stays quiet for everyday symptoms', () => {
    const logs = [log('bloating', 1), log('pain', 3), log('fatigue', 5)]
    expect(checkRedFlags(logs, NOW).triggered).toBe(false)
  })

  it('triggers on blood logged on 2 distinct days within 14 days', () => {
    const logs = [log('blood', 2), log('blood', 9)]
    const result = checkRedFlags(logs, NOW)
    expect(result.triggered).toBe(true)
    expect(result.reasons).toContain('blood_recurrent')
  })

  it('does not trigger on blood logged twice in the same day', () => {
    const logs = [log('blood', 2), log('blood', 2)]
    expect(checkRedFlags(logs, NOW).reasons).not.toContain('blood_recurrent')
  })

  it('does not trigger when the second blood day is older than 14 days', () => {
    const logs = [log('blood', 2), log('blood', 20)]
    expect(checkRedFlags(logs, NOW).reasons).not.toContain('blood_recurrent')
  })

  it('triggers on a bowel habit change spanning 21+ days that is still present', () => {
    const logs = [log('changed_bowel_habit', 25), log('changed_bowel_habit', 2)]
    const result = checkRedFlags(logs, NOW)
    expect(result.reasons).toContain('habit_change_persistent')
  })

  it('does not trigger on a short-lived habit change', () => {
    const logs = [log('changed_bowel_habit', 5), log('changed_bowel_habit', 1)]
    expect(checkRedFlags(logs, NOW).reasons).not.toContain('habit_change_persistent')
  })

  it('does not trigger on an old habit change that resolved', () => {
    const logs = [log('changed_bowel_habit', 40), log('changed_bowel_habit', 15)]
    expect(checkRedFlags(logs, NOW).reasons).not.toContain('habit_change_persistent')
  })

  it('triggers on weight change and fatigue together within 14 days', () => {
    const logs = [log('weight_change', 3), log('fatigue', 8)]
    const result = checkRedFlags(logs, NOW)
    expect(result.reasons).toContain('weight_and_fatigue')
  })

  it('does not trigger on fatigue alone', () => {
    const logs = [log('fatigue', 1), log('fatigue', 4)]
    expect(checkRedFlags(logs, NOW).reasons).not.toContain('weight_and_fatigue')
  })

  it('triggers on a single dark stool log', () => {
    const result = checkRedFlags([log('dark_stool', 1)], NOW)
    expect(result.triggered).toBe(true)
    expect(result.reasons).toContain('dark_stool')
  })

  it('reports multiple reasons at once', () => {
    const logs = [log('blood', 1), log('blood', 5), log('dark_stool', 2)]
    const result = checkRedFlags(logs, NOW)
    expect(result.reasons).toEqual(expect.arrayContaining(['blood_recurrent', 'dark_stool']))
  })

  it('stays quiet for the wider symptom set and other', () => {
    const logs = [
      log('nausea', 1),
      log('vomiting', 2),
      log('appetite_loss', 3),
      log('mucus_in_stool', 4),
      log('other', 5),
    ]
    expect(checkRedFlags(logs, NOW).triggered).toBe(false)
  })
})
