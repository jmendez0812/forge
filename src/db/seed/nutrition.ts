import type { Food, MealPlanDay, PlanSlot, Shake, SlotName, SupplementDef } from '../types';

export const SHAKES: Shake[] = [
  {
    id: 'classic', name: 'Classic', kcal: 1100, p: 40, c: 130, f: 38, giFriendly: false, needsBlender: true, lean: false,
    ingredients: ['2 c whole milk', '1 c rolled oats', '2 tbsp peanut butter', '1 banana', '1 scoop whey', '1 tbsp olive oil'],
    note: 'Swap olive oil for 2 tbsp honey if you prefer it sweeter.',
  },
  {
    id: 'beast', name: 'Beast', kcal: 1350, p: 52, c: 140, f: 64, giFriendly: false, needsBlender: true, lean: false,
    ingredients: ['2 c whole milk', '2 tbsp heavy cream', '1 scoop whey', '0.5 avocado', '3 tbsp peanut butter', '1 frozen banana', '0.5 c rolled oats', '2 tbsp honey'],
    note: 'For low-appetite days: most calories per sip.',
  },
  {
    id: 'chocolate', name: 'Chocolate Powerhouse', kcal: 1200, p: 55, c: 125, f: 52, giFriendly: false, needsBlender: true, lean: false,
    ingredients: ['2 c whole milk', '2 scoop chocolate whey', '2 tbsp peanut butter', '1 banana', '1 tbsp cocoa powder', '1 c Greek yogurt', '1 tbsp honey'],
    note: 'Highest protein of the big shakes.',
  },
  {
    id: 'mango', name: 'Mango Vanilla', kcal: 1050, p: 45, c: 120, f: 42, giFriendly: true, needsBlender: true, lean: false,
    ingredients: ['2 c whole milk', '1 scoop vanilla whey', '2 tbsp almond butter', '1 c frozen mango', '1 c Greek yogurt', '1 tbsp honey', '1 tbsp olive oil'],
    note: 'GI-friendly: no oats, no peanut butter.',
  },
  {
    id: 'noblender', name: 'No-Blender Emergency', kcal: 900, p: 38, c: 105, f: 36, giFriendly: true, needsBlender: false, lean: false,
    ingredients: ['2 c whole milk', '1 scoop whey', '3 tbsp peanut butter', '2 tbsp honey', '1 c instant oats'],
    note: 'Shaker: milk + whey; stir in PB + honey; oats on the side.',
  },
  {
    id: 'lean', name: 'Lean Shake (cut)', kcal: 380, p: 35, c: 30, f: 13, giFriendly: true, needsBlender: true, lean: true,
    ingredients: ['1 scoop whey', '1 c almond milk', '1 tbsp peanut butter', '0.5 banana'],
    note: 'Replaces the big shake during cut phases.',
  },
];

export const BIG_SHAKE_KCAL = 900;
export const SLOT_LABEL: Record<SlotName, string> = {
  breakfast: 'Breakfast',
  shake: 'Mid-morning shake',
  lunch: 'Lunch',
  pre: 'Pre-workout',
  post: 'Post-workout',
  dinner: 'Dinner',
  night: 'Night snack',
};
export const SLOT_TIME: Record<SlotName, string> = {
  breakfast: '07:30',
  shake: '10:00',
  lunch: '12:30',
  pre: '15:30',
  post: '17:30',
  dinner: '19:00',
  night: '21:00',
};

type Row = [slot: SlotName, name: string, items: string[], kcal: number, p: number, c: number, f: number];
const CORE = new Set<SlotName>(['breakfast', 'shake', 'lunch', 'dinner']);
const SHAKE_ROW: Row = ['shake', 'Classic shake', SHAKES[0].ingredients, 1100, 40, 130, 38];

function planDay(weekday: number, rows: Row[]): MealPlanDay {
  const all = [rows[0], SHAKE_ROW, ...rows.slice(1)];
  return {
    weekday,
    slots: all.map(([slot, name, items, kcal, p, c, f]): PlanSlot => ({ slot, name, items, kcal, p, c, f, core: CORE.has(slot) })),
  };
}

export const MEAL_PLAN: MealPlanDay[] = [
  planDay(1, [
    ['breakfast', '4 eggs + oatmeal + PB + OJ', ['4 eggs', '1 c rolled oats', '1 tbsp peanut butter', '1 c orange juice'], 620, 35, 85, 18],
    ['lunch', 'Rice + chicken + veg', ['2 c cooked rice', '6 oz chicken breast', '1 c mixed vegetables'], 680, 55, 95, 12],
    ['pre', 'Banana + rice cake + almond butter', ['1 banana', '1 rice cake', '1 tbsp almond butter'], 280, 6, 52, 8],
    ['post', 'Whey + milk + frozen fruit', ['1 scoop whey', '1 c whole milk', '1 c frozen fruit'], 320, 35, 38, 4],
    ['dinner', 'Salmon + sweet potato + broccoli', ['8 oz salmon', '1.5 c sweet potato', '1 c broccoli', '1 tbsp olive oil'], 680, 52, 65, 24],
    ['night', 'Greek yogurt + nuts + honey', ['1 c Greek yogurt', '1 oz mixed nuts', '1 tbsp honey'], 380, 22, 35, 18],
  ]),
  planDay(2, [
    ['breakfast', 'Protein pancakes', ['2 scoop whey', '1 banana', '2 eggs', '0.5 c rolled oats'], 620, 48, 68, 14],
    ['lunch', 'Turkey wrap + avocado', ['2 tortilla', '6 oz turkey breast', '0.5 avocado', '1 c lettuce'], 650, 52, 55, 22],
    ['pre', 'Apple + PB + rice cake', ['1 apple', '2 tbsp peanut butter', '1 rice cake'], 330, 8, 45, 16],
    ['post', 'Chocolate milk + whey', ['2 c chocolate milk', '1 scoop whey'], 380, 38, 50, 6],
    ['dinner', 'Lean beef pasta', ['8 oz lean ground beef', '2 c cooked pasta', '1 c marinara'], 720, 58, 88, 16],
    ['night', 'Cottage cheese + walnuts + berries', ['1 c cottage cheese', '1 oz walnuts', '0.5 c berries'], 380, 28, 22, 20],
  ]),
  planDay(3, [
    ['breakfast', '3-egg omelet + toast + OJ', ['3 eggs', '2 slice bread', '1 c orange juice'], 580, 32, 72, 18],
    ['lunch', 'Tuna rice bowl + avocado', ['2 can tuna', '2 c cooked rice', '0.5 avocado'], 700, 58, 92, 16],
    ['pre', 'Oats + whey + honey', ['0.75 c rolled oats', '1 scoop whey', '1 tbsp honey'], 380, 32, 55, 5],
    ['post', 'Whey + banana + almond milk', ['1 scoop whey', '1 banana', '1 c almond milk'], 280, 28, 38, 5],
    ['dinner', 'Chicken thighs + roast potatoes + green beans', ['8 oz chicken thighs', '1.5 c potatoes', '1 c green beans'], 680, 48, 58, 26],
    ['night', 'PB-banana toast + milk', ['2 slice bread', '1 tbsp peanut butter', '1 banana', '1 c whole milk'], 360, 16, 48, 14],
  ]),
  planDay(4, [
    ['breakfast', 'Bagel + cream cheese + 4 eggs', ['1 bagel', '2 tbsp cream cheese', '4 eggs'], 680, 34, 72, 28],
    ['lunch', 'Steak + rice + veg', ['6 oz steak', '2 c cooked rice', '1 c mixed vegetables'], 720, 52, 88, 20],
    ['pre', 'Dates + Greek yogurt + granola', ['4 dates', '1 c Greek yogurt', '0.33 c granola'], 380, 18, 58, 10],
    ['post', 'Whey + whole milk', ['1 scoop whey', '2 c whole milk'], 330, 38, 28, 10],
    ['dinner', 'Tilapia + brown rice + broccoli', ['8 oz tilapia', '1.5 c cooked brown rice', '1 c broccoli'], 640, 52, 70, 18],
    ['night', 'Dark chocolate + nuts + milk', ['1 oz dark chocolate', '1 oz mixed nuts', '1 c whole milk'], 380, 12, 28, 26],
  ]),
  planDay(5, [
    ['breakfast', 'Overnight oats + PB + berries', ['1 c rolled oats', '1 c whole milk', '1 tbsp peanut butter', '0.5 c berries'], 640, 24, 92, 22],
    ['lunch', 'Burrito bowl', ['6 oz chicken breast', '1.5 c cooked rice', '0.5 c black beans', '0.25 c salsa', '1 oz cheese'], 740, 55, 88, 22],
    ['pre', 'Rice cakes + PB + banana', ['3 rice cake', '2 tbsp peanut butter', '1 banana'], 380, 10, 58, 14],
    ['post', 'Choc whey + milk + honey', ['1 scoop chocolate whey', '2 c whole milk', '1 tbsp honey'], 370, 38, 48, 8],
    ['dinner', 'Pork tenderloin + mash + corn', ['8 oz pork tenderloin', '1.5 c potatoes', '1 c corn'], 680, 50, 72, 18],
    ['night', 'Avocado toast + 2 eggs', ['2 slice bread', '0.5 avocado', '2 eggs'], 360, 18, 32, 20],
  ]),
  planDay(6, [
    ['breakfast', 'Bacon + 4 eggs + home fries + OJ', ['3 slice bacon', '4 eggs', '1 c potatoes', '1 c orange juice'], 720, 38, 62, 32],
    ['lunch', 'Grilled chicken sandwich + sweet potato fries', ['6 oz chicken breast', '1 bun', '1 c sweet potato', '1 c salad greens'], 680, 48, 78, 18],
    ['pre', 'Oats + honey + whey (blended)', ['0.75 c rolled oats', '1 tbsp honey', '1 scoop whey'], 380, 30, 58, 5],
    ['post', 'Whey + OJ + banana', ['1 scoop whey', '2 c orange juice', '1 banana'], 360, 28, 62, 2],
    ['dinner', 'NY strip + baked potato + broccoli', ['8 oz NY strip', '1 potato', '1 c broccoli'], 740, 58, 68, 28],
    ['night', 'Milk + graham crackers + PB', ['1 c whole milk', '4 graham crackers', '2 tbsp peanut butter'], 360, 18, 42, 16],
  ]),
  planDay(7, [
    ['breakfast', 'French toast + 4 eggs + fruit', ['3 slice bread', '4 eggs', '1 c fruit'], 680, 34, 88, 18],
    ['lunch', 'Salmon + quinoa + asparagus', ['8 oz salmon', '1 c cooked quinoa', '1 c asparagus'], 720, 55, 70, 28],
    ['pre', 'Trail mix + banana + sports drink', ['1 oz trail mix', '1 banana', '20 oz sports drink'], 380, 8, 62, 12],
    ['post', '2 scoops whey + 2 c milk', ['2 scoop whey', '2 c whole milk'], 380, 50, 22, 10],
    ['dinner', 'Chicken stir-fry + rice', ['8 oz chicken breast', '2 c cooked rice', '1.5 c mixed vegetables', '1 tbsp soy sauce'], 700, 52, 82, 18],
    ['night', 'Yogurt parfait', ['1 c Greek yogurt', '0.33 c granola', '0.5 c berries', '1 tbsp honey'], 380, 22, 48, 14],
  ]),
];

/** Starter food library = every plan meal + a few staples. */
export function seedFoods(): Food[] {
  const seen = new Set<string>();
  const foods: Food[] = [];
  for (const d of MEAL_PLAN) {
    for (const s of d.slots) {
      if (s.slot === 'shake' || seen.has(s.name)) continue;
      seen.add(s.name);
      foods.push({ id: `plan-${foods.length + 1}`, name: s.name, kcal: s.kcal, p: s.p, c: s.c, f: s.f, serving: '1 meal', favorite: false });
    }
  }
  const staples: [string, number, number, number, number, string][] = [
    ['Whole milk', 150, 8, 12, 8, '1 c'],
    ['Whey protein', 120, 24, 3, 1.5, '1 scoop'],
    ['Banana', 105, 1, 27, 0, '1 medium'],
    ['Peanut butter', 190, 7, 7, 16, '2 tbsp'],
    ['Eggs', 70, 6, 0, 5, '1 large'],
    ['White rice (cooked)', 205, 4, 45, 0, '1 c'],
    ['Chicken breast', 187, 35, 0, 4, '6 oz'],
    ['Greek yogurt', 150, 20, 9, 4, '1 c'],
    ['Rolled oats', 300, 10, 54, 5, '1 c dry'],
    ['Bagel', 280, 10, 55, 2, '1'],
    ['Chocolate milk', 210, 8, 26, 8, '1 c'],
    ['Trail mix', 175, 5, 15, 11, '1 oz'],
  ];
  for (const [name, kcal, p, c, f, serving] of staples) {
    foods.push({ id: `staple-${foods.length + 1}`, name, kcal, p, c, f, serving, favorite: false });
  }
  return foods;
}

export const SUPPLEMENTS: SupplementDef[] = [
  { id: 'd3k2', name: 'Vitamin D3 + K2', dose: '2,000–3,000 IU D3', timing: 'am', order: 1, active: true, notes: 'Dose reduced: Nov 2025 labs showed 25-OH D at 59.8 ng/mL (range 30–100). Take with a fat-containing meal.' },
  { id: 'multi', name: 'Multivitamin', dose: '1 serving', timing: 'am', order: 2, active: true, notes: 'With breakfast.' },
  { id: 'fishoil', name: 'Fish oil', dose: '3–4 g EPA+DHA', timing: 'am', order: 3, active: true, notes: 'Count EPA+DHA on the label, not total fish oil.' },
  { id: 'creatine', name: 'Creatine monohydrate', dose: '5 g', timing: 'am', order: 4, active: true, notes: 'Every day, timing doesn’t matter. Creatine can raise serum creatinine on labs — it is not kidney damage; tell your doctor you take it.' },
  { id: 'citrulline', name: 'Citrulline malate', dose: '6–8 g', timing: 'pre', order: 5, active: true, notes: '30–45 min before training.' },
  { id: 'whey', name: 'Whey protein', dose: '1–2 scoops', timing: 'post', order: 6, active: true, notes: 'Post-workout or in the shake.' },
  { id: 'salt', name: 'Celtic sea salt', dose: 'Pinch in water', timing: 'anytime', order: 7, active: true, notes: 'Extra on sweat-heavy training days.' },
  { id: 'magnesium', name: 'Magnesium glycinate', dose: '250–300 mg', timing: 'night', order: 8, active: true, notes: 'With the 21:30 wind-down.' },
];

/** Options for low-appetite mode, liquids first. */
export const LOW_APPETITE_OPTIONS = [
  { name: 'No-Blender Emergency shake', kcal: 900, p: 38, c: 105, f: 36, liquid: true },
  { name: 'Chocolate milk 2 c + whey', kcal: 380, p: 38, c: 50, f: 6, liquid: true },
  { name: 'Whey + 2 c whole milk', kcal: 330, p: 38, c: 28, f: 10, liquid: true },
  { name: 'Greek yogurt + honey (drinkable)', kcal: 250, p: 20, c: 30, f: 5, liquid: true },
  { name: 'Whole milk 1 c', kcal: 150, p: 8, c: 12, f: 8, liquid: true },
  { name: 'PB-banana toast', kcal: 360, p: 16, c: 48, f: 14, liquid: false },
  { name: 'Trail mix 2 oz', kcal: 350, p: 10, c: 30, f: 22, liquid: false },
];
