import type { LabResult, Note } from '../types';

const DATE = '2025-11-26';
const LIPID_NOTE = 'Non-fasting draw can inflate triglycerides and the calculated LDL — repeat fasted.';

type L = [
  panel: string,
  marker: string,
  value: number,
  unit: string,
  low: number | null,
  high: number | null,
  flag?: 'H' | 'L',
];

const ROWS: L[] = [
  ['Metabolic', 'HbA1c', 5.4, '%', 4.8, 5.6],
  ['Thyroid', 'TSH', 1.34, 'uIU/mL', 0.45, 4.5],
  ['Thyroid', 'Free T4', 1.45, 'ng/dL', 0.82, 1.77],
  ['Vitamins', 'Vitamin D, 25-OH', 59.8, 'ng/mL', 30, 100],
  ['Lipids', 'Total cholesterol', 204, 'mg/dL', 100, 199, 'H'],
  ['Lipids', 'Triglycerides', 200, 'mg/dL', 0, 149, 'H'],
  ['Lipids', 'HDL', 60, 'mg/dL', 39, null],
  ['Lipids', 'VLDL', 34, 'mg/dL', 5, 40],
  ['Lipids', 'LDL (calc)', 110, 'mg/dL', 0, 99, 'H'],
  ['CMP', 'Glucose', 98, 'mg/dL', 70, 99],
  ['CMP', 'BUN', 17, 'mg/dL', 6, 20],
  ['CMP', 'Creatinine', 0.96, 'mg/dL', 0.76, 1.27],
  ['CMP', 'eGFR', 113, 'mL/min/1.73', 59, null],
  ['CMP', 'BUN/Creatinine ratio', 18, '', 9, 20],
  ['CMP', 'Sodium', 138, 'mmol/L', 134, 144],
  ['CMP', 'Potassium', 4.3, 'mmol/L', 3.5, 5.2],
  ['CMP', 'Chloride', 100, 'mmol/L', 96, 106],
  ['CMP', 'CO2', 25, 'mmol/L', 20, 29],
  ['CMP', 'Calcium', 9.9, 'mg/dL', 8.7, 10.2],
  ['CMP', 'Total protein', 7.6, 'g/dL', 6.0, 8.5],
  ['CMP', 'Albumin', 5.1, 'g/dL', 4.1, 5.2],
  ['CMP', 'Globulin', 2.5, 'g/dL', 1.5, 4.5],
  ['CMP', 'Bilirubin, total', 0.9, 'mg/dL', 0, 1.2],
  ['CMP', 'Alkaline phosphatase', 69, 'IU/L', 44, 121],
  ['CMP', 'AST', 17, 'IU/L', 0, 40],
  ['CMP', 'ALT', 13, 'IU/L', 0, 44],
  ['CBC', 'WBC', 6.9, 'x10^3/uL', 3.4, 10.8],
  ['CBC', 'RBC', 5.56, 'x10^6/uL', 4.14, 5.8],
  ['CBC', 'Hemoglobin', 16.9, 'g/dL', 13.0, 17.7],
  ['CBC', 'Hematocrit', 50.8, '%', 37.5, 51.0],
  ['CBC', 'MCV', 91, 'fL', 79, 97],
  ['CBC', 'MCH', 30.4, 'pg', 26.6, 33.0],
  ['CBC', 'MCHC', 33.3, 'g/dL', 31.5, 35.7],
  ['CBC', 'RDW', 11.9, '%', 11.6, 15.4],
  ['CBC', 'Platelets', 302, 'x10^3/uL', 150, 450],
  ['CBC', 'Neutrophils', 47, '%', null, null],
  ['CBC', 'Lymphocytes', 43, '%', null, null],
  ['CBC', 'Monocytes', 7, '%', null, null],
  ['CBC', 'Eosinophils', 3, '%', null, null],
  ['CBC', 'Basophils', 0, '%', null, null],
];

/** Values, units, ranges and dates only — no identifiers from the original reports. */
export const LABS: LabResult[] = ROWS.map(([panel, marker, value, unit, refLow, refHigh, flag], i) => ({
  id: `lab-2025-${i + 1}`,
  date: DATE,
  panel,
  marker,
  value,
  unit,
  refLow,
  refHigh,
  flag: flag ?? '',
  fasting: false,
  annotation: panel === 'Lipids' ? LIPID_NOTE : undefined,
}));

export const PHYSICIAN_NOTES: Note[] = [
  {
    id: 'doc-1',
    date: '2026-10-26',
    tags: ['physician'],
    done: false,
    text: 'Past mild left-upper-abdominal soreness when stretching — mention at next visit.',
  },
  {
    id: 'doc-2',
    date: '2026-10-26',
    tags: ['physician'],
    done: false,
    text: 'GI sensitivity to mass-gainer shakes (keeping it to 1 big shake/day).',
  },
  {
    id: 'doc-3',
    date: '2026-10-26',
    tags: ['physician'],
    done: false,
    text: 'Review supplement list: creatine 5 g, whey, multivitamin, fish oil 3–4 g EPA+DHA, D3+K2 2,000–3,000 IU, magnesium glycinate 250–300 mg, citrulline malate 6–8 g, sea salt.',
  },
  {
    id: 'doc-4',
    date: '2026-10-26',
    tags: ['physician'],
    done: false,
    text: 'Repeat lipid panel fasted (10–12 h, water only) — Nov 2025 draw was non-fasting.',
  },
];
