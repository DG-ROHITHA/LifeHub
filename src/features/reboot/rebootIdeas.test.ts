import { describe, expect, it } from 'vitest';
import { formatTimerSeconds, REBOOT_CATEGORIES, REBOOT_IDEAS } from './rebootIdeas';

describe('rebootIdeas', () => {
  it('covers all 9 requested anti-doomscrolling categories', () => {
    const represented = new Set(REBOOT_IDEAS.map((idea) => idea.category));
    for (const category of REBOOT_CATEGORIES) {
      expect(represented.has(category)).toBe(true);
    }
  });

  it('formats countdown timer seconds cleanly', () => {
    expect(formatTimerSeconds(0)).toBe('00:00');
    expect(formatTimerSeconds(65)).toBe('01:05');
    expect(formatTimerSeconds(600)).toBe('10:00');
    expect(formatTimerSeconds(-5)).toBe('00:00');
  });
});
