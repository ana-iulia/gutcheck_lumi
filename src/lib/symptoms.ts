// Single source of truth for symptom types. The DB enum, the API
// validation, and the red-flag engine all import from here, so the
// three can never drift apart.
//
// The first seven are the core grid from the team planning session.
// The next four are common signals Lumi hears in the Say flow.
// 'other' plus the free-text note means no symptom is ever unloggable.

export const SYMPTOM_TYPES = [
  'blood',
  'changed_bowel_habit',
  'pain',
  'bloating',
  'fatigue',
  'weight_change',
  'dark_stool',
  'nausea',
  'vomiting',
  'appetite_loss',
  'mucus_in_stool',
  'other',
] as const

export type SymptomType = (typeof SYMPTOM_TYPES)[number]
