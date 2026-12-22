// Live-check audio (contract 5): PCM16, 16 kHz, mono, about 200 ms per chunk. The phone's microphone
// may deliver another rate or stereo, so the stream is converted here before it is sent.

import { levelOf } from '@/lib/voiceMeter';

export const TARGET_RATE = 16_000;
const CHUNK_MS = 200;
const CHUNK_SAMPLES = (TARGET_RATE * CHUNK_MS) / 1000;
/** 200 ms of 16 kHz PCM16 mono. */
export const CHUNK_BYTES = CHUNK_SAMPLES * 2;

const clamp16 = (value: number) => Math.max(-32768, Math.min(32767, Math.round(value)));

/** Downmixes to mono and resamples to 16 kHz (averaging each output sample's input span). */
export function toMono16k(input: Int16Array, sampleRate: number, channels: number): Int16Array {
  const frames = Math.floor(input.length / Math.max(1, channels));
  const mono = new Float32Array(frames);
  for (let f = 0; f < frames; f++) {
    let sum = 0;
    for (let c = 0; c < channels; c++) sum += input[f * channels + c]!;
    mono[f] = sum / channels;
  }
  if (sampleRate === TARGET_RATE) return Int16Array.from(mono, clamp16);

  const ratio = sampleRate / TARGET_RATE;
  const outLength = Math.floor(frames / ratio);
  const out = new Int16Array(outLength);
  for (let i = 0; i < outLength; i++) {
    const start = i * ratio;
    const end = Math.min(frames, start + ratio);
    let sum = 0;
    let weight = 0;
    for (let p = Math.floor(start); p < end; p++) {
      const w = Math.min(p + 1, end) - Math.max(p, start);
      sum += mono[p]! * w;
      weight += w;
    }
    out[i] = clamp16(weight > 0 ? sum / weight : 0);
  }
  return out;
}

/** How loud these samples are, 0 to 1: their peak, as the phone's own recorder measures it. */
export function loudness(samples: Int16Array): number {
  let peak = 0;
  for (const sample of samples) peak = Math.max(peak, Math.abs(sample));
  return peak ? levelOf(20 * Math.log10(peak / 32768)) : 0;
}

/** Collects 16 kHz samples and hands out 200 ms chunks as little-endian bytes. */
export class PcmChunker {
  private pending = new Int16Array(CHUNK_SAMPLES);
  private filled = 0;

  push(samples: Int16Array): Uint8Array[] {
    const chunks: Uint8Array[] = [];
    let offset = 0;
    while (offset < samples.length) {
      const take = Math.min(CHUNK_SAMPLES - this.filled, samples.length - offset);
      this.pending.set(samples.subarray(offset, offset + take), this.filled);
      this.filled += take;
      offset += take;
      if (this.filled === CHUNK_SAMPLES) {
        chunks.push(toBytes(this.pending, CHUNK_SAMPLES));
        this.filled = 0;
      }
    }
    return chunks;
  }

  /** The unfinished last chunk, if any. */
  flush(): Uint8Array | null {
    if (!this.filled) return null;
    const bytes = toBytes(this.pending, this.filled);
    this.filled = 0;
    return bytes;
  }
}

function toBytes(samples: Int16Array, count: number): Uint8Array {
  const bytes = new Uint8Array(count * 2);
  const view = new DataView(bytes.buffer);
  for (let i = 0; i < count; i++) view.setInt16(i * 2, samples[i]!, true);
  return bytes;
}

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

/** Base64, as SignalR's JSON protocol carries byte[] arguments. */
export function toBase64(bytes: Uint8Array): string {
  let out = '';
  let i = 0;
  for (; i + 2 < bytes.length; i += 3) {
    const n = (bytes[i]! << 16) | (bytes[i + 1]! << 8) | bytes[i + 2]!;
    out += ALPHABET[(n >> 18) & 63]! + ALPHABET[(n >> 12) & 63]! + ALPHABET[(n >> 6) & 63]! + ALPHABET[n & 63]!;
  }
  const rest = bytes.length - i;
  if (rest === 1) {
    const n = bytes[i]! << 16;
    out += ALPHABET[(n >> 18) & 63]! + ALPHABET[(n >> 12) & 63]! + '==';
  } else if (rest === 2) {
    const n = (bytes[i]! << 16) | (bytes[i + 1]! << 8);
    out += ALPHABET[(n >> 18) & 63]! + ALPHABET[(n >> 12) & 63]! + ALPHABET[(n >> 6) & 63]! + '=';
  }
  return out;
}
