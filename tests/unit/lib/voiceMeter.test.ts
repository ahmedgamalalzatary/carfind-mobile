import { levelOf, VoiceMeter } from '@/lib/voiceMeter';

const feed = (meter: VoiceMeter, level: number, times: number) => {
  let last = 0;
  for (let i = 0; i < times; i += 1) last = meter.next(level);
  return last;
};

describe('levelOf', () => {
  it('turns decibels into 0 to 1, with silence and nothing at 0', () => {
    expect(levelOf(0)).toBe(1);
    expect(levelOf(-25)).toBe(0.5);
    expect(levelOf(-160)).toBe(0);
    expect(levelOf(undefined)).toBe(0);
  });
});

describe('VoiceMeter', () => {
  it('stays flat in silence and jumps when someone speaks', () => {
    const meter = new VoiceMeter();
    expect(feed(meter, 0, 20)).toBe(0);
    expect(meter.next(0.7)).toBeGreaterThan(0.5);
  });

  it('settles after the voice ends', () => {
    const meter = new VoiceMeter();
    feed(meter, 0.7, 5);
    expect(feed(meter, 0, 20)).toBeLessThan(0.05);
  });

  it('learns the hum of the car, and still hears a voice over it', () => {
    const meter = new VoiceMeter();
    expect(feed(meter, 0.3, 400)).toBeLessThan(0.05);
    expect(meter.next(0.8)).toBeGreaterThan(0.4);
  });
});
