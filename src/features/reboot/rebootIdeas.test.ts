import { describe, expect, it } from 'vitest';
import {
  formatTimerSeconds,
  pickNextIdeaId,
  REBOOT_CATEGORIES,
  REBOOT_IDEAS,
} from './rebootIdeas';

describe('rebootIdeas', () => {
  it('covers all 9 requested anti-doomscrolling categories with steps and free resources', () => {
    const represented = new Set(REBOOT_IDEAS.map((idea) => idea.category));
    for (const category of REBOOT_CATEGORIES) {
      expect(represented.has(category)).toBe(true);
    }

    for (const idea of REBOOT_IDEAS) {
      expect(idea.steps.length).toBeGreaterThanOrEqual(2);
      expect(idea.resources.length).toBeGreaterThanOrEqual(1);
      for (const res of idea.resources) {
        expect(res.url.startsWith('https://')).toBe(true);
      }
    }
  });

  it('picks fresh unseen ideas without repeating the current card', () => {
    const subset = REBOOT_IDEAS.slice(0, 3);
    const done = new Set([subset[0].id, subset[1].id]);
    const next = pickNextIdeaId(subset, subset[0].id, done);
    expect(next).toBe(subset[2].id);
  });

  it('formats countdown timer seconds cleanly', () => {
    expect(formatTimerSeconds(0)).toBe('00:00');
    expect(formatTimerSeconds(65)).toBe('01:05');
    expect(formatTimerSeconds(600)).toBe('10:00');
    expect(formatTimerSeconds(-5)).toBe('00:00');
  });
});
