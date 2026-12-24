export interface HandPoint {
  x: number;
  y: number;
  z?: number;
}

export type AirGesture = 'grab' | 'drop' | 'none';

const WRIST_INDEX = 0;

/**
 * Finger joint indices from MediaPipe's 21-point hand landmark model:
 * Each pair is [tipIndex, pipMiddleJointIndex].
 */
const FINGER_JOINTS: ReadonlyArray<readonly [number, number]> = [
  [8, 6],   // Index
  [12, 10], // Middle
  [16, 14], // Ring
  [20, 18], // Pinky
];

function distance2D(a: HandPoint, b: HandPoint): number {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return Math.hypot(dx, dy);
}

/**
 * Classifies 21 hand landmarks into:
 * - `'grab'` when at least 3 of the 4 fingers are curled close to the wrist (fist).
 * - `'drop'` when all 4 fingers are clearly extended away from the wrist (open palm).
 * - `'none'` otherwise (in-between / ambiguous hand pose).
 *
 * Uses relative distance ratios so it works regardless of hand size or distance to camera.
 */
export function classifyHandGesture(landmarks: readonly HandPoint[]): AirGesture {
  if (landmarks.length < 21) return 'none';

  const wrist = landmarks[WRIST_INDEX];
  let extendedCount = 0;
  let curledCount = 0;

  for (const [tipIdx, pipIdx] of FINGER_JOINTS) {
    const tip = landmarks[tipIdx];
    const pip = landmarks[pipIdx];
    const tipDist = distance2D(wrist, tip);
    const pipDist = distance2D(wrist, pip);

    if (pipDist <= 0.0001) continue;

    if (tipDist > pipDist * 1.18) {
      extendedCount += 1;
    } else if (tipDist < pipDist * 0.98) {
      curledCount += 1;
    }
  }

  if (curledCount >= 3) return 'grab';
  if (extendedCount >= 4) return 'drop';
  return 'none';
}
