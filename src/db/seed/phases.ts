import type { Phase } from '../types';

const REBUILD_BAND: [number, number] = [0.5, 0.75];
const BULK_BAND: [number, number] = [0.5, 1.0];
const HOLD_BAND: [number, number] = [-0.25, 0.5];
const CUT_BAND: [number, number] = [-1.25, -0.75];

export const PHASES: Phase[] = [
  {
    id: 'p1', name: 'Re-adapt', block: 1, order: 1, type: 'rebuild',
    startDate: '2026-10-26', endDate: '2026-11-15',
    kcalTarget: 3050, proteinG: 170, carbsG: 340, fatG: 78,
    weeklyGainTargetLb: REBUILD_BAND, weightGoalLb: [142, 143],
    notes: 'Weeks 1–3. Returning after ~6 weeks off — muscle memory is on your side. Abs bodyweight only.',
  },
  {
    id: 'p2', name: 'Build', block: 1, order: 2, type: 'bulk',
    startDate: '2026-11-16', endDate: '2026-11-22',
    kcalTarget: 3200, proteinG: 172, carbsG: 365, fatG: 82,
    weeklyGainTargetLb: BULK_BAND, weightGoalLb: [143, 144],
    notes: 'Week 4. First calorie step-up.',
  },
  {
    id: 'p3', name: 'Deload (Thanksgiving)', block: 1, order: 3, type: 'deload',
    startDate: '2026-11-23', endDate: '2026-11-29',
    kcalTarget: 3000, proteinG: 170, carbsG: 340, fatG: 78,
    weeklyGainTargetLb: HOLD_BAND, weightGoalLb: null,
    notes: 'Week 5. Flex week: keep 2 sessions + protein + shake. Thanksgiving Nov 26.',
  },
  {
    id: 'p4', name: 'Intensify', block: 1, order: 4, type: 'bulk',
    startDate: '2026-11-30', endDate: '2026-12-27',
    kcalTarget: 3350, proteinG: 175, carbsG: 390, fatG: 88,
    weeklyGainTargetLb: BULK_BAND, weightGoalLb: [146, 148],
    notes: 'Weeks 6–9. Push top-of-range sets. Dec 24 onward is a flex week.',
  },
  {
    id: 'p5', name: 'Deload + Retest', block: 1, order: 5, type: 'deload',
    startDate: '2026-12-28', endDate: '2027-01-03',
    kcalTarget: 3100, proteinG: 170, carbsG: 345, fatG: 80,
    weeklyGainTargetLb: HOLD_BAND, weightGoalLb: null,
    notes: 'Week 10. Flex week through Jan 1. Retest Big-3 e1RM at the end of the week.',
  },
  {
    id: 'p6', name: 'Block 2 · Lean Bulk', block: 2, order: 6, type: 'bulk',
    startDate: '2027-01-04', endDate: '2027-03-14',
    kcalTarget: 3400, proteinG: 175, carbsG: 395, fatG: 90,
    weeklyGainTargetLb: BULK_BAND, weightGoalLb: [153, 156],
    notes: '10 weeks of lean gain. Fasted lipid panel due first week of Feb.',
  },
  {
    id: 'p7', name: 'Block 3 · Build to 160', block: 3, order: 7, type: 'bulk',
    startDate: '2027-03-15', endDate: '2027-06-13',
    kcalTarget: 3400, proteinG: 175, carbsG: 395, fatG: 90,
    weeklyGainTargetLb: BULK_BAND, weightGoalLb: [158, 160],
    notes: 'Cut begins when trend weight ≥ 158–160 lb, or whenever you choose (Settings → Start cut now).',
  },
  {
    id: 'p8', name: 'Block 3 · Cut / Shred', block: 3, order: 8, type: 'cut',
    startDate: '2027-06-14', endDate: '2027-08-22',
    kcalTarget: 2500, proteinG: 210, carbsG: 210, fatG: 72,
    weeklyGainTargetLb: CUT_BAND, weightGoalLb: null, cardioPerWeek: 4,
    notes: 'Goal: 160 lb lean at 10–12% body fat — abs visible. Lean shake replaces the big shake. Cardio 4×/week.',
  },
];
