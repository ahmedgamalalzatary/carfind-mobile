import { setAudioModeAsync } from 'expo-audio';

import { setRecordingActive } from '@/lib/alerts';
import { nextSpeed, preparePlayback, seekFraction } from '@/lib/playback';

beforeEach(() => jest.mocked(setAudioModeAsync).mockClear());
afterEach(() => setRecordingActive(false));

describe('preparePlayback', () => {
  it('leaves recording mode, so the sound comes from the loudspeaker', async () => {
    await expect(preparePlayback()).resolves.toBe(true);
    expect(setAudioModeAsync).toHaveBeenCalledWith(expect.objectContaining({ allowsRecording: false, playsInSilentMode: true }));
  });

  it('refuses while the microphone is in use, and touches nothing', async () => {
    setRecordingActive(true);
    await expect(preparePlayback()).resolves.toBe(false);
    expect(setAudioModeAsync).not.toHaveBeenCalled();
  });
});

it('goes round the speeds', () => {
  expect([1, 1.5, 2].map(nextSpeed)).toEqual([1.5, 2, 1]);
});

it('reads a tap on the bar from the right, where an Arabic bar starts', () => {
  expect(seekFraction(200, 200, true)).toBe(0);
  expect(seekFraction(50, 200, true)).toBe(0.75);
  expect(seekFraction(50, 200, false)).toBe(0.25);
  expect(seekFraction(-10, 200, false)).toBe(0);
  expect(seekFraction(10, 0, true)).toBe(0);
});
