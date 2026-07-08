import type { CopyKey } from './i18n'

// Food groups for the Snap flow. Icons live in public/illustrations/food/.
// The five plantGroup entries power the Five of Five trophy: logged all
// five plant groups in one week. Labels always come from the i18n layer.

export interface FoodGroup {
  key: string
  labelKey: CopyKey
  icon: string
  plantGroup: boolean
}

export const FOOD_GROUPS: FoodGroup[] = [
  { key: 'fruit', labelKey: 'foodFruit', icon: '/illustrations/food/food-apple-fruit.svg', plantGroup: true },
  { key: 'vegetables', labelKey: 'foodVegetables', icon: '/illustrations/food/food-broccoli-vegetables.svg', plantGroup: true },
  { key: 'grains', labelKey: 'foodGrains', icon: '/illustrations/food/food-wheat-grains.svg', plantGroup: true },
  { key: 'legumes', labelKey: 'foodLegumes', icon: '/illustrations/food/food-beans-legumes.svg', plantGroup: true },
  { key: 'nuts', labelKey: 'foodNuts', icon: '/illustrations/food/food-nuts.svg', plantGroup: true },
  { key: 'red_meat', labelKey: 'foodRedMeat', icon: '/illustrations/food/food-red-meat.svg', plantGroup: false },
  { key: 'processed_meat', labelKey: 'foodProcessedMeat', icon: '/illustrations/food/food-sausage-processed.svg', plantGroup: false },
  { key: 'fish', labelKey: 'foodFish', icon: '/illustrations/food/food-fish.svg', plantGroup: false },
  { key: 'alcohol', labelKey: 'foodAlcohol', icon: '/illustrations/food/food-wine-alcohol.svg', plantGroup: false },
]

// The add button icon, for the food grid's "add another" action.
export const FOOD_ADD_ICON = '/illustrations/food/food-add-plus.svg'
