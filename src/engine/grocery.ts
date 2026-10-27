export interface Ingredient {
  qty: number;
  unit: string;
  name: string;
}

const UNIT_ALIASES: Record<string, string> = {
  c: 'c',
  cup: 'c',
  cups: 'c',
  tbsp: 'tbsp',
  tsp: 'tsp',
  oz: 'oz',
  lb: 'lb',
  scoop: 'scoop',
  scoops: 'scoop',
  slice: 'slice',
  slices: 'slice',
};

const FRACTIONS: Record<string, number> = { '½': 0.5, '¼': 0.25, '¾': 0.75, '⅓': 1 / 3 };

function parseQty(s: string): number | null {
  if (FRACTIONS[s] !== undefined) return FRACTIONS[s];
  if (/^\d+\/\d+$/.test(s)) {
    const [a, b] = s.split('/').map(Number);
    return a / b;
  }
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

/** "1.5 c sweet potato" → {qty 1.5, unit 'c', name 'sweet potato'}; "4 eggs" → unit ''. */
export function parseIngredient(raw: string): Ingredient {
  const parts = raw.trim().split(/\s+/);
  const qty = parseQty(parts[0] ?? '');
  if (qty === null) return { qty: 1, unit: '', name: raw.trim().toLowerCase() };
  const unit = UNIT_ALIASES[(parts[1] ?? '').toLowerCase()];
  const rest = parts
    .slice(unit ? 2 : 1)
    .join(' ')
    .toLowerCase();
  return { qty, unit: unit ?? '', name: rest };
}

const AISLES: [string, RegExp][] = [
  ['Supplements', /whey|creatine/],
  ['Frozen', /frozen/],
  ['Beverages', /juice|sports drink|almond milk/],
  ['Meat & Seafood', /chicken|salmon|beef|turkey|steak|tilapia|pork|bacon|strip/],
  ['Dairy & Eggs', /egg|milk|yogurt|cottage|cheese|cream|(?<!peanut |almond )butter/],
  [
    'Produce',
    /banana|berr|broccoli|veg|potato|avocado|apple|green bean|asparagus|salad|mango|date|corn|fruit|lettuce|tomato|onion|pepper/,
  ],
  ['Bakery', /bagel|bread|toast|tortilla|wrap|bun/],
  ['Pantry', /.*/],
];

export function aisleFor(name: string): string {
  return AISLES.find(([, re]) => re.test(name))?.[0] ?? 'Pantry';
}

export interface GroceryItem extends Ingredient {
  key: string;
  aisle: string;
}

/** Sum identical (name, unit) ingredients across the week and group them by aisle. */
export function buildGroceryList(
  itemLists: readonly (readonly string[])[],
): { aisle: string; items: GroceryItem[] }[] {
  const map = new Map<string, GroceryItem>();
  for (const list of itemLists) {
    for (const raw of list) {
      const ing = parseIngredient(raw);
      const key = `${ing.name}|${ing.unit}`;
      const cur = map.get(key);
      if (cur) cur.qty += ing.qty;
      else map.set(key, { ...ing, key, aisle: aisleFor(ing.name) });
    }
  }
  const order = AISLES.map(([a]) => a);
  const groups = new Map<string, GroceryItem[]>();
  for (const it of map.values()) groups.set(it.aisle, [...(groups.get(it.aisle) ?? []), it]);
  return [...groups.entries()]
    .sort(([a], [b]) => order.indexOf(a) - order.indexOf(b))
    .map(([aisle, items]) => ({ aisle, items: items.sort((x, y) => x.name.localeCompare(y.name)) }));
}

export function fmtQty(q: number): string {
  const r = Math.round(q * 100) / 100;
  return Number.isInteger(r) ? String(r) : r.toFixed(r * 4 === Math.round(r * 4) ? 2 : 1).replace(/0$/, '');
}
