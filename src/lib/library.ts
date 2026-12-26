import type { Track } from './sets';

/** Common exercises to pick from. Picking one copies its name into the saved list. */
export const LIBRARY: Record<string, string[]> = {
  Chest: [
    'Push-ups', 'Bench press', 'Incline bench press', 'Dumbbell bench press', 'Incline dumbbell press', 'Dumbbell fly',
    'Cable fly', 'Chest press machine', 'Dips',
  ],
  Back: [
    'Pull-ups', 'Chin-ups', 'Lat pulldown', 'Barbell row', 'Dumbbell row', 'Seated cable row', 'T-bar row', 'Deadlift',
    'Back extension',
  ],
  Shoulders: [
    'Overhead press', 'Dumbbell shoulder press', 'Arnold press', 'Lateral raise', 'Front raise', 'Rear delt fly',
    'Face pull', 'Upright row', 'Shrugs',
  ],
  Arms: [
    'Barbell curls', 'Dumbbell curls', 'Hammer curls', 'Preacher curls', 'Cable curls', 'Triceps pushdown',
    'Overhead triceps extension', 'Skull crushers', 'Close-grip bench press',
  ],
  Legs: [
    'Squats', 'Front squat', 'Goblet squat', 'Bulgarian split squat', 'Lunges', 'Leg press', 'Leg extension', 'Leg curl',
    'Romanian deadlift', 'Hip thrust', 'Step-ups', 'Calf raises',
  ],
  Core: [
    'Plank', 'Side plank', 'Sit-ups', 'Crunches', 'Leg raises', 'Russian twists', 'Bicycle crunches',
    'Mountain climbers', 'Ab wheel rollout',
  ],
  Cardio: [
    'Running', 'Walking', 'Cycling', 'Rowing', 'Swimming', 'Stair climber', 'Elliptical', 'Jump rope', 'Burpees',
    'Jumping jacks', 'Kettlebell swings', 'Hiking',
  ],
};

export const LIBRARY_NAMES = Object.values(LIBRARY).flat();

const HELD = ['plank', 'side plank'];
const BY_DISTANCE = ['running', 'walking', 'cycling', 'rowing', 'swimming', 'stair climber', 'elliptical', 'hiking'];

/** How a known exercise is measured. Anything else is weight and reps. */
export function trackFor(name: string): Track | undefined {
  const n = name.trim().toLowerCase();
  if (HELD.includes(n)) return 'time';
  return BY_DISTANCE.includes(n) ? 'cardio' : undefined;
}
