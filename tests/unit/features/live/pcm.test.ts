import { CHUNK_BYTES, loudness, PcmChunker, TARGET_RATE, toBase64, toMono16k } from '@/features/live/pcm';

describe('toMono16k', () => {
  it('keeps 16 kHz mono as it is', () => {
    const input = new Int16Array([1, -2, 3, -4]);
    expect(Array.from(toMono16k(input, 16000, 1))).toEqual([1, -2, 3, -4]);
  });

  it('averages stereo into mono', () => {
    expect(Array.from(toMono16k(new Int16Array([100, 300, -100, -300]), 16000, 2))).toEqual([200, -200]);
  });

  it('downsamples 48 kHz to 16 kHz (one sample in three, averaged)', () => {
    const input = new Int16Array([3, 3, 3, 9, 9, 9, -6, -6, -6]);
    expect(Array.from(toMono16k(input, 48000, 1))).toEqual([3, 9, -6]);
  });

  it('handles rates that do not divide evenly (44.1 kHz)', () => {
    const second = new Int16Array(44100).fill(1000);
    const out = toMono16k(second, 44100, 1);
    expect(out.length).toBe(TARGET_RATE);
    expect(out.every((v) => v === 1000)).toBe(true);
  });
});

describe('loudness', () => {
  it('goes from 0 for silence to 1 for the loudest sound', () => {
    expect(loudness(new Int16Array(100))).toBe(0);
    expect(loudness(new Int16Array([0, -32768, 5]))).toBe(1);
    const spoken = loudness(new Int16Array([0, 3277, -200]));
    expect(spoken).toBeGreaterThan(0.5);
    expect(spoken).toBeLessThan(0.7);
    expect(loudness(new Int16Array())).toBe(0);
  });
});

describe('PcmChunker', () => {
  it('cuts the stream into 200 ms chunks (6,400 bytes of 16 kHz PCM16)', () => {
    expect(CHUNK_BYTES).toBe(6400);
    const chunker = new PcmChunker();
    expect(chunker.push(new Int16Array(2000))).toEqual([]);
    const chunks = chunker.push(new Int16Array(5000));
    expect(chunks).toHaveLength(2);
    expect(chunks.every((c) => c.byteLength === CHUNK_BYTES)).toBe(true);
  });

  it('keeps samples little-endian and in order across chunks', () => {
    const chunker = new PcmChunker();
    const samples = new Int16Array(3200);
    samples[0] = 0x0102;
    samples[3199] = -2;
    const [chunk] = chunker.push(samples);
    expect(chunk![0]).toBe(0x02);
    expect(chunk![1]).toBe(0x01);
    expect(chunk![6398]).toBe(0xfe);
    expect(chunk![6399]).toBe(0xff);
  });

  it('flushes the last part and resets', () => {
    const chunker = new PcmChunker();
    chunker.push(new Int16Array(100));
    expect(chunker.flush()?.byteLength).toBe(200);
    expect(chunker.flush()).toBeNull();
  });
});

describe('toBase64', () => {
  it('matches the standard encoding', () => {
    expect(toBase64(new Uint8Array([]))).toBe('');
    expect(toBase64(new Uint8Array([77]))).toBe('TQ==');
    expect(toBase64(new Uint8Array([77, 97]))).toBe('TWE=');
    expect(toBase64(new Uint8Array([77, 97, 110]))).toBe('TWFu');
    const bytes = new Uint8Array(1000).map((_, i) => (i * 37) % 256);
    expect(toBase64(bytes)).toBe(Buffer.from(bytes).toString('base64'));
  });
});
