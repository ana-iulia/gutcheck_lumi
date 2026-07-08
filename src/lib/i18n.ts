// All UI strings live here, never hardcoded in components.
// Every string obeys the copywriting rules in CLAUDE.md: no em dashes,
// complete sentences, warm and plain, and it must pass the kindness test.

const en = {
  appName: 'GutCheck',
  tagline: 'Track the symptoms nobody talks about. Walk into your GP with evidence.',
  logToday: 'Log today',
  scaffoldNote: 'The app is under construction. This screen confirms the scaffold runs.',
  foodFruit: 'Fruit',
  foodVegetables: 'Vegetables',
  foodGrains: 'Grains',
  foodLegumes: 'Legumes',
  foodNuts: 'Nuts',
  foodRedMeat: 'Red meat',
  foodProcessedMeat: 'Processed meat',
  foodFish: 'Fish',
  foodAlcohol: 'Alcohol',
} as const

export type CopyKey = keyof typeof en

// Tagalog is the verified demo language. Fill in as strings are finalised.
// Missing keys fall back to English.
const tl: Partial<Record<CopyKey, string>> = {}

const dictionaries = { en, tl } as const
export type Locale = keyof typeof dictionaries

let locale: Locale = 'en'

export function setLocale(next: Locale): void {
  locale = next
}

export function t(key: CopyKey): string {
  if (locale !== 'en') {
    const translated = dictionaries[locale][key]
    if (translated) return translated
  }
  return en[key]
}
