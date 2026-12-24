import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getDemoProgress, listDemoProgress, removeDemoProgress, saveDemoProgress } from './demo-progress';

beforeEach(() => localStorage.clear());
describe('demo progress', () => {
  it('saves where the viewer stopped and lists the newest first', () => {
    const now = vi.spyOn(Date, 'now');
    now.mockReturnValueOnce(1000);
    saveDemoProgress('teste-mp4', { currentTime: 120, duration: 596 });
    now.mockReturnValueOnce(2000);
    saveDemoProgress('teste-de-video', { currentTime: 30, duration: 734 });
    now.mockRestore();
    expect(getDemoProgress('teste-mp4')).toMatchObject({ currentTime: 120, duration: 596, completed: false });
    expect(listDemoProgress().map(x => x.id)[0]).toBe('teste-de-video');
  });
  it('marks the end as completed and restarts from zero', () => {
    saveDemoProgress('teste-mp4', { currentTime: 594, duration: 596 });
    expect(getDemoProgress('teste-mp4')).toMatchObject({ completed: true, currentTime: 0 });
  });
  it('ignores invalid values and can remove an entry', () => {
    saveDemoProgress('teste-mp4', { currentTime: Number.NaN, duration: 596 });
    expect(getDemoProgress('teste-mp4')).toBeUndefined();
    saveDemoProgress('teste-mp4', { currentTime: 10, duration: 596 });
    removeDemoProgress('teste-mp4');
    expect(listDemoProgress()).toHaveLength(0);
  });
});
