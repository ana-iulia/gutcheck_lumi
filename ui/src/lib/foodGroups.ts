// Food groups for the Snap flow. Icons live in ui/public/illustrations/food/.
// The five plantGroup entries power the Five of Five trophy: logged all
// five plant groups in one week.
// TODO i18n: labels are English strings for now; route them through the
// i18n layer when it lands (CLAUDE.md i18n rules).

export interface FoodGroup {
  key: string
  label: string
  icon: string
  plantGroup: boolean
}

export const FOOD_GROUPS: FoodGroup[] = [
  { key: 'fruit', label: 'Fruit', icon: '/illustrations/food/food-apple-fruit.svg', plantGroup: true },
  { key: 'vegetables', label: 'Vegetables', icon: '/illustrations/food/food-broccoli-vegetables.svg', plantGroup: true },
  { key: 'grains', label: 'Grains', icon: '/illustrations/food/food-wheat-grains.svg', plantGroup: true },
  { key: 'legumes', label: 'Legumes', icon: '/illustrations/food/food-beans-legumes.svg', plantGroup: true },
  { key: 'nuts', label: 'Nuts', icon: '/illustrations/food/food-nuts.svg', plantGroup: true },
  { key: 'red_meat', label: 'Red meat', icon: '/illustrations/food/food-red-meat.svg', plantGroup: false },
  { key: 'processed_meat', label: 'Processed meat', icon: '/illustrations/food/food-sausage-processed.svg', plantGroup: false },
  { key: 'fish', label: 'Fish', icon: '/illustrations/food/food-fish.svg', plantGroup: false },
  { key: 'alcohol', label: 'Alcohol', icon: '/illustrations/food/food-wine-alcohol.svg', plantGroup: false },
]

// The add button icon, for the food grid's "add another" action.
export const FOOD_ADD_ICON = '/illustrations/food/food-add-plus.svg'
