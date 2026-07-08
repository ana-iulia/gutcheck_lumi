// Red-flag rules from CLAUDE.md. This module is pure so it can be tested
// without a database. It always runs server-side, inside the save endpoint.
//
// Rules:
// 1. Blood logged on 2 or more days within 14 days
// 2. Any bowel habit change persisting 21 days or more
// 3. Unexplained weight change and fatigue together
// 4. Dark or black stools logged once
//
// Documented interpretations (flag to the team before changing):
// - "2 or more days" means distinct calendar days (UTC), not log entries.
// - "Persisting 21 days" means the earliest and latest changed_bowel_habit
//   logs span at least 21 days AND the latest is within the last 7 days,
//   so the change is both long-running and still present.
// - "Together" means both weight_change and fatigue appear within the same
//   trailing 14-day window.
// - "Logged once" means any dark_stool entry in the window triggers.
// - Once-per-episode suppression of the prompt is handled by the caller,
//   not here. This function reports the clinical pattern only.

export type SymptomType =
  | 'blood'
  | 'changed_bowel_habit'
  | 'pain'
  | 'bloating'
  | 'fatigue'
  | 'weight_change'
  | 'dark_stool'

export interface RedFlagLog {
  symptomType: SymptomType
  loggedAt: Date
}

export type RedFlagReason =
  | 'blood_recurrent'
  | 'habit_change_persistent'
  | 'weight_and_fatigue'
  | 'dark_stool'

export interface RedFlagResult {
  triggered: boolean
  reasons: RedFlagReason[]
}

const DAY_MS = 86_400_000

/** Distinct UTC calendar day bucket for a timestamp. */
function dayKey(d: Date): number {
  return Math.floor(d.getTime() / DAY_MS)
}

/**
 * Evaluate the red-flag rules over a user's recent symptom logs.
 * Callers should pass at least the trailing 60 days of logs so the
 * 21-day persistence rule has enough history to see.
 */
export function checkRedFlags(logs: RedFlagLog[], now: Date = new Date()): RedFlagResult {
  const reasons: RedFlagReason[] = []
  const ageDays = (l: RedFlagLog) => (now.getTime() - l.loggedAt.getTime()) / DAY_MS
  const recent14 = logs.filter((l) => ageDays(l) >= 0 && ageDays(l) <= 14)

  // Rule 1: blood on 2+ distinct days within 14 days
  const bloodDays = new Set(
    recent14.filter((l) => l.symptomType === 'blood').map((l) => dayKey(l.loggedAt)),
  )
  if (bloodDays.size >= 2) reasons.push('blood_recurrent')

  // Rule 2: bowel habit change persisting 21+ days and still present
  const habitLogs = logs
    .filter((l) => l.symptomType === 'changed_bowel_habit' && ageDays(l) >= 0)
    .map((l) => l.loggedAt.getTime())
  if (habitLogs.length >= 2) {
    const spanDays = (Math.max(...habitLogs) - Math.min(...habitLogs)) / DAY_MS
    const latestAgeDays = (now.getTime() - Math.max(...habitLogs)) / DAY_MS
    if (spanDays >= 21 && latestAgeDays <= 7) reasons.push('habit_change_persistent')
  }

  // Rule 3: weight change and fatigue together within 14 days
  const hasWeight = recent14.some((l) => l.symptomType === 'weight_change')
  const hasFatigue = recent14.some((l) => l.symptomType === 'fatigue')
  if (hasWeight && hasFatigue) reasons.push('weight_and_fatigue')

  // Rule 4: dark or black stools logged once
  if (recent14.some((l) => l.symptomType === 'dark_stool')) reasons.push('dark_stool')

  return { triggered: reasons.length > 0, reasons }
}
