import { createAudioPlayer, setAudioModeAsync } from 'expo-audio';
import { Vibration } from 'react-native';

import { alerts, VIBRATION } from '@/lib/alerts';

import { playAlarm, stopAlarm } from '../../../modules/carfind-foreground';

jest.mock('../../../modules/carfind-foreground', () => ({
  ...jest.requireActual('../../../modules/carfind-foreground'),
  playAlarm: jest.fn(() => false),
  stopAlarm: jest.fn(),
}));

const player = jest.requireMock<{ mockPlayer: { play: jest.Mock; pause: jest.Mock; seekTo: jest.Mock; volume: number } }>(
  'expo-audio',
).mockPlayer;

beforeEach(() => {
  jest.useFakeTimers();
  jest.spyOn(Vibration, 'vibrate').mockImplementation(() => undefined);
  jest.spyOn(Vibration, 'cancel').mockImplementation(() => undefined);
});
afterEach(() => {
  alerts.stop();
  jest.useRealTimers();
});

describe('alerts', () => {
  it('plays the wanted sound even in silent mode, loud, with strong repeating vibration', async () => {
    await alerts.wanted();
    expect(setAudioModeAsync).toHaveBeenCalledWith(expect.objectContaining({ playsInSilentMode: true }));
    expect(createAudioPlayer).toHaveBeenCalledTimes(1);
    expect(player.volume).toBe(1);
    expect(player.seekTo).toHaveBeenCalledWith(0);
    expect(player.play).toHaveBeenCalled();
    expect(Vibration.vibrate).toHaveBeenCalledWith(VIBRATION.strong, true);
  });

  it('plays on the alarm channel where the phone has one, so a turned-down media volume cannot silence it', async () => {
    jest.mocked(playAlarm).mockReturnValueOnce(true);
    player.play.mockClear();
    await alerts.wanted();
    expect(playAlarm).toHaveBeenCalled();
    expect(player.play).not.toHaveBeenCalled();
    jest.mocked(stopAlarm).mockClear();
    alerts.stop();
    expect(stopAlarm).toHaveBeenCalled();
  });

  it('stops the wanted alert by itself after a while', async () => {
    await alerts.wanted();
    jest.advanceTimersByTime(10_000);
    expect(Vibration.cancel).toHaveBeenCalled();
    expect(player.pause).toHaveBeenCalled();
  });

  it('reuses one player', async () => {
    await alerts.wanted();
    await alerts.wanted();
    expect(jest.mocked(createAudioPlayer).mock.calls.length).toBeLessThanOrEqual(1);
  });

  it('has the light, gentle and countdown patterns', () => {
    alerts.clean();
    expect(Vibration.vibrate).toHaveBeenLastCalledWith(VIBRATION.light);
    alerts.gentle();
    expect(Vibration.vibrate).toHaveBeenLastCalledWith(VIBRATION.gentle);
    alerts.countdownPulse('steady');
    expect(Vibration.vibrate).toHaveBeenLastCalledWith(VIBRATION.countdown.steady);
    alerts.countdownPulse('end');
    expect(Vibration.vibrate).toHaveBeenLastCalledWith(VIBRATION.countdown.end);
    alerts.sessionEnded();
    expect(Vibration.vibrate).toHaveBeenLastCalledWith(VIBRATION.sessionEnded);
  });

  it('never throws when the sound cannot play', async () => {
    jest.mocked(setAudioModeAsync).mockRejectedValueOnce(new Error('no audio'));
    await expect(alerts.wanted()).resolves.toBeUndefined();
    expect(Vibration.vibrate).toHaveBeenCalledWith(VIBRATION.strong, true);
  });

  it('stays silent when stopped while the sound is still loading', async () => {
    let finishMode: () => void = () => undefined;
    jest.mocked(setAudioModeAsync).mockImplementationOnce(() => new Promise<void>((resolve) => (finishMode = resolve)));
    player.play.mockClear();
    const playing = alerts.wanted();
    alerts.stop();
    finishMode();
    await playing;
    expect(player.play).not.toHaveBeenCalled();
  });
});
