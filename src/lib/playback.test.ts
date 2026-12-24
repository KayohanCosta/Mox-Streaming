import { describe, expect, it } from 'vitest';
import { deviceId, PlaybackError, playbackMessages } from './playback';

describe('playback gate client', () => {
  it('keeps one stable device id per browser', () => {
    localStorage.clear();
    const a = deviceId();
    expect(a).toMatch(/^[A-Za-z0-9-]{8,64}$/);
    expect(deviceId()).toBe(a);
  });
  it('explains every refusal in Portuguese', () => {
    for (const code of ['subscription_required', 'screen_limit', 'unauthorized']) expect(new PlaybackError(code).message).toBe(playbackMessages[code]);
    expect(new PlaybackError('algo_novo').message).toMatch(/Não foi possível/);
  });
});
