import { describe, expect, it } from 'vitest';
import { classifyHandGesture, type HandPoint } from './handGesture';

function makeBaseHand(): HandPoint[] {
  // 21 landmarks anchored with wrist at (0.5, 0.9)
  const points: HandPoint[] = Array.from({ length: 21 }, () => ({ x: 0.5, y: 0.5 }));
  points[0] = { x: 0.5, y: 0.9 }; // Wrist
  return points;
}

describe('classifyHandGesture', () => {
  it('returns "none" when fewer than 21 landmarks are given', () => {
    expect(classifyHandGesture([])).toBe('none');
  });

  it('detects "drop" when all 4 fingers are extended outward', () => {
    const hand = makeBaseHand();
    // PIP joints closer to wrist; tips significantly farther away
    const pairs: Array<[number, number]> = [
      [8, 6],
      [12, 10],
      [16, 14],
      [20, 18],
    ];
    for (const [tip, pip] of pairs) {
      hand[pip] = { x: 0.5, y: 0.55 };
      hand[tip] = { x: 0.5, y: 0.2 };
    }
    expect(classifyHandGesture(hand)).toBe('drop');
  });

  it('detects "grab" when fingers are curled into a fist', () => {
    const hand = makeBaseHand();
    const pairs: Array<[number, number]> = [
      [8, 6],
      [12, 10],
      [16, 14],
      [20, 18],
    ];
    for (const [tip, pip] of pairs) {
      hand[pip] = { x: 0.5, y: 0.55 };
      hand[tip] = { x: 0.5, y: 0.72 }; // curled closer to wrist
    }
    expect(classifyHandGesture(hand)).toBe('grab');
  });

  it('returns "none" for ambiguous half-bent poses', () => {
    const hand = makeBaseHand();
    hand[6] = { x: 0.5, y: 0.55 };
    hand[8] = { x: 0.5, y: 0.2 }; // extended
    hand[10] = { x: 0.5, y: 0.55 };
    hand[12] = { x: 0.5, y: 0.52 }; // neutral
    hand[14] = { x: 0.5, y: 0.55 };
    hand[16] = { x: 0.5, y: 0.72 }; // curled
    hand[18] = { x: 0.5, y: 0.55 };
    hand[20] = { x: 0.5, y: 0.53 }; // neutral
    expect(classifyHandGesture(hand)).toBe('none');
  });
});
