import type { Equipment } from './types';

export interface Reminders {
  enabled: boolean;
  weighIn: string;
  shake: string;
  shakeEscalate: string;
  mealLog: string;
  windDown: string;
  reviewDay: number;
  reviewTime: string;
  photoDay: number;
  quietStart: string;
  quietEnd: string;
}

export interface AppSettings {
  onboarded: boolean;
  seedVersion: number;
  glow: boolean;
  reduceMotion: boolean;
  sound: boolean;
  haptics: boolean;
  endurance: boolean;
  hydrationTargetOz: number;
  workoutTime: string;
  reminders: Reminders;
  labReminderDate: string;
  startWeightLb: number;
  startLifts: { bench: number; squat: number; deadlift: number };
  equipment: Equipment[];
  kcalOverride: number | null;
  proteinOverride: number | null;
  cutThresholdLb: number;
  /** Weekly adaptive-calorie decisions keyed by week start, so we never re-prompt. */
  adaptiveDecisions: Record<string, 'accepted' | 'declined'>;
}

export const DEFAULT_SETTINGS: AppSettings = {
  onboarded: false,
  seedVersion: 0,
  glow: true,
  reduceMotion: false,
  sound: true,
  haptics: true,
  endurance: false,
  hydrationTargetOz: 120,
  workoutTime: '16:00',
  reminders: {
    enabled: true,
    weighIn: '07:30',
    shake: '10:00',
    shakeEscalate: '11:00',
    mealLog: '20:00',
    windDown: '21:30',
    reviewDay: 7,
    reviewTime: '18:00',
    photoDay: 7,
    quietStart: '22:30',
    quietEnd: '07:00',
  },
  labReminderDate: '2027-02-01',
  startWeightLb: 140,
  startLifts: { bench: 155, squat: 255, deadlift: 255 },
  equipment: [
    'barbell',
    'dumbbell',
    'cable',
    'machine',
    'bodyweight',
    'ezbar',
    'kettlebell',
    'band',
    'cardio',
  ],
  kcalOverride: null,
  proteinOverride: null,
  cutThresholdLb: 158,
  adaptiveDecisions: {},
};

export type SettingKey = keyof AppSettings;
