import {
  AudioWindow,
  chunkStats,
  MIC_TEXTS,
  micProblemText,
  newClientSessionId,
  pruneLogs,
  snapshotEvents,
  ZeroWatch,
  type NativeSnapshot,
} from '@/features/live/diagnostics';

const snap = (over: Partial<NativeSnapshot> = {}): NativeSnapshot => ({
  silenced: false,
  recorders: 1,
  source: 'VOICE_RECOGNITION',
  device: 'builtin_mic',
  mode: 'NORMAL',
  saver: false,
  idle: false,
  thermal: 0,
  batteryExempt: false,
  bucket: 'active',
  battery: 80,
  charging: false,
  screenOn: true,
  serviceAlive: true,
  ...over,
});

describe('chunkStats', () => {
  it('measures loudness, exact zeros and clipping', () => {
    const s = chunkStats(new Int16Array([0, 0, 16384, -16384, 32767, 0, 0, 0]));
    expect(s.zeroPct).toBe(62.5);
    expect(s.clipPct).toBe(12.5);
    expect(s.peak).toBeCloseTo(1, 2);
    expect(s.rmsDb).toBeLessThan(0);
    expect(s.rmsDb).toBeGreaterThan(-10);
  });

  it('calls all-zero audio silent (-120 dB) and an empty chunk 100 % zero', () => {
    expect(chunkStats(new Int16Array(3200))).toEqual({ rmsDb: -120, peak: 0, zeroPct: 100, clipPct: 0 });
    expect(chunkStats(new Int16Array()).zeroPct).toBe(100);
  });
});

describe('AudioWindow', () => {
  it('adds up the chunks since the last take, then starts again', () => {
    const w = new AudioWindow();
    w.add(new Int16Array(100));
    w.add(new Int16Array(100).fill(1000));
    const first = w.take();
    expect(first.samples).toBe(200);
    expect(first.zeroPct).toBe(50);
    expect(first.peak).toBeGreaterThan(0);
    expect(w.take()).toEqual({ samples: 0, rmsDb: -120, peak: 0, zeroPct: 100, clipPct: 0 });
  });
});

describe('ZeroWatch', () => {
  it('starts after 3 s of exact zeros, once, and ends at the first sound', () => {
    const z = new ZeroWatch(3000);
    expect(z.push(new Int16Array(16000).fill(5))).toBeNull();
    expect(z.push(new Int16Array(16000 * 2))).toBeNull();
    expect(z.push(new Int16Array(16000 * 0.9))).toBeNull();
    expect(z.push(new Int16Array(16000 * 0.2))).toBe('zero_audio_start');
    expect(z.zeroMs).toBe(3100);
    expect(z.push(new Int16Array(16000))).toBeNull();
    expect(z.push(new Int16Array(10).fill(1))).toBe('zero_audio_end');
    expect(z.zeroMs).toBe(0);
  });

  it('a short zero pause (noise suppression) is nothing', () => {
    const z = new ZeroWatch(3000);
    expect(z.push(new Int16Array(16000))).toBeNull();
    expect(z.push(new Int16Array(10).fill(3))).toBeNull();
    expect(z.push(new Int16Array(16000 * 2.5))).toBeNull();
  });
});

describe('snapshotEvents', () => {
  it('reports nothing the first time and when nothing changed', () => {
    expect(snapshotEvents(null, snap())).toEqual([]);
    expect(snapshotEvents(snap(), snap())).toEqual([]);
  });

  it('reports each change with what it was before', () => {
    const events = snapshotEvents(
      snap(),
      snap({ silenced: true, mode: 'IN_CALL', device: 'bluetooth_sco', saver: true, idle: true, screenOn: false, serviceAlive: false, bucket: 'rare' }),
    );
    expect(events).toEqual([
      { kind: 'mic_silenced', data: { recorders: 1, mode: 'IN_CALL' } },
      { kind: 'audio_mode', data: { mode: 'IN_CALL', from: 'NORMAL' } },
      { kind: 'input_device', data: { device: 'bluetooth_sco', from: 'builtin_mic' } },
      { kind: 'power_saver', data: { on: true } },
      { kind: 'idle_mode', data: { on: true } },
      { kind: 'screen', data: { on: false } },
      { kind: 'service_stopped', data: {} },
      { kind: 'standby_bucket', data: { bucket: 'rare', from: 'active' } },
    ]);
    expect(snapshotEvents(snap({ silenced: true, serviceAlive: false }), snap())).toEqual([
      { kind: 'mic_unsilenced', data: { recorders: 1, mode: 'NORMAL' } },
      { kind: 'service_started', data: {} },
    ]);
  });
});

describe('micProblemText', () => {
  it('says another app or a call when Android silenced us or a call is on', () => {
    expect(micProblemText(snap({ silenced: true }))).toBe(MIC_TEXTS.taken);
    expect(micProblemText(snap({ mode: 'IN_COMMUNICATION' }))).toBe(MIC_TEXTS.taken);
    expect(micProblemText(snap({ mode: 'RINGTONE' }))).toBe(MIC_TEXTS.taken);
  });

  it('says the mic hears nothing otherwise (privacy switch, dead mic, or no phone data)', () => {
    expect(micProblemText(snap())).toBe(MIC_TEXTS.dead);
    expect(micProblemText(null)).toBe(MIC_TEXTS.taken);
  });

  it('keeps the texts the owner approved', () => {
    expect(MIC_TEXTS).toEqual({
      taken: 'الميكروفون مستخدم من تطبيق آخر أو مكالمة',
      dead: 'الميكروفون لا يلتقط صوتاً — تأكد من السماح للميكروفون',
      restarting: 'جارٍ إعادة تشغيل الميكروفون',
      bluetooth: 'تم التحويل إلى ميكروفون البلوتوث',
    });
  });
});

describe('newClientSessionId', () => {
  it('is a UUID, new each time', () => {
    const a = newClientSessionId();
    expect(a).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(newClientSessionId()).not.toBe(a);
  });
});

describe('pruneLogs', () => {
  const day = 24 * 3600 * 1000;
  it('keeps the newest 30 logs of the last 7 days', () => {
    const now = 100 * day;
    const files = Array.from({ length: 35 }, (_, i) => ({ name: `f${i}.jsonl`, modified: now - i * 3600 * 1000 }));
    files.push({ name: 'old.jsonl', modified: now - 8 * day });
    const gone = pruneLogs(files, now);
    expect(gone).toHaveLength(6);
    expect(gone).toContain('old.jsonl');
    expect(gone).toContain('f34.jsonl');
    expect(gone).not.toContain('f29.jsonl');
  });
});
