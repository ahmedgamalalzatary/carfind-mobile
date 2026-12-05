// Recordings kept on the phone until uploaded (contract 6), and their upload ("تفريغ"): create the
// session, send the GPS points, upload the audio, then watch the transcription. Each step is
// remembered, so a failed upload continues where it stopped. Uploads run one at a time in the
// background while the user records the next one.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { api } from '@/api';
import type { ApiClient } from '@/api/client';
import { toApiError } from '@/api/errors';

import { addGpsPoints, completeRecording, createRecording, matchedPlates, recordingProgress } from './api';
import type { RecordingDraft, RecordingSetup } from './recorder';
import type { GpsPoint, RecordedPlate, RecordingInfo, TrackingMode } from './rules';
import { copyRecordingFile, deleteRecordingFile, keepRecordingFile } from './storage';

export type PendingRecording = {
  id: string;
  fileUri: string;
  info: RecordingInfo;
  trackingMode: TrackingMode;
  trackingIntervalSeconds: number;
  points: GpsPoint[];
  durationMs: number | null;
  recordedAt: number;
  /** Set once the server session exists. */
  serverId: string | null;
  displayName: string | null;
  /** How many points the server already has. */
  pointsSent: number;
  state: 'waiting' | 'uploading' | 'failed';
  error: string | null;
};

type PendingState = {
  items: PendingRecording[];
  add: (item: PendingRecording) => void;
  patch: (id: string, patch: Partial<PendingRecording>) => void;
  remove: (id: string) => void;
};

export const usePendingRecordings = create<PendingState>()(
  persist(
    (set) => ({
      items: [],
      add: (item) => set((s) => ({ items: [...s.items, item] })),
      patch: (id, patch) => set((s) => ({ items: s.items.map((i) => (i.id === id ? { ...i, ...patch } : i)) })),
      remove: (id) => set((s) => ({ items: s.items.filter((i) => i.id !== id) })),
    }),
    {
      name: 'pending-recordings',
      version: 1,
      storage: createJSONStorage(() => AsyncStorage),
      partialize: ({ items }) => ({ items }),
      // An upload cut off by the app closing waits for the next try.
      merge: (persisted, current) => ({
        ...current,
        items: ((persisted as { items?: PendingRecording[] } | undefined)?.items ?? []).map((i) =>
          i.state === 'uploading' ? { ...i, state: 'waiting' as const } : i,
        ),
      }),
    },
  ),
);

const pending = () => usePendingRecordings.getState();
const find = (id: string) => pending().items.find((i) => i.id === id);

export const newRecordingId = () => `${Date.now()}-${Math.floor(Math.random() * 1e6)}`;

/** Keeps a finished recording on the phone; returns its id. */
export async function savePending(draft: RecordingDraft, id = newRecordingId()): Promise<string> {
  const fileUri = await keepRecordingFile(draft.uri, id).catch(() => draft.uri);
  pending().add({
    id,
    fileUri,
    info: draft.info,
    trackingMode: draft.trackingMode,
    trackingIntervalSeconds: draft.trackingIntervalSeconds,
    points: draft.points,
    durationMs: draft.durationMs,
    recordedAt: draft.recordedAt,
    serverId: null,
    displayName: null,
    pointsSent: 0,
    state: 'waiting',
    error: null,
  });
  return id;
}

/** "Finish from an existing audio file": a copy of the picked file waits like a recording. */
export async function addPickedRecording(file: { uri: string; name: string }, setup: RecordingSetup, id = newRecordingId()): Promise<string> {
  const fileUri = await copyRecordingFile(file.uri, id, file.name);
  pending().add({
    id,
    fileUri,
    info: setup.info,
    trackingMode: setup.trackingMode,
    trackingIntervalSeconds: setup.trackingIntervalSeconds,
    points: [],
    durationMs: null,
    recordedAt: Date.now(),
    serverId: null,
    displayName: null,
    pointsSent: 0,
    state: 'waiting',
    error: null,
  });
  return id;
}

/** "حذف": the recording leaves the phone. Not while it uploads. */
export function discardPending(id: string): boolean {
  const item = find(id);
  if (!item || item.state === 'uploading') return false;
  pending().remove(id);
  deleteRecordingFile(item.fileUri);
  return true;
}

export type UploadEvent =
  | { kind: 'done'; serverId: string; displayName: string; plates: number; matched: RecordedPlate[] }
  | { kind: 'failed'; serverId: string; displayName: string; error: string | null }
  | { kind: 'slow'; serverId: string; displayName: string }
  | { kind: 'uploadFailed'; id: string; message: string };

type UploadDeps = {
  client: () => ApiClient;
  deleteFile: (uri: string) => void;
  pollEveryMs: number;
  pollForMs: number;
};

const POINTS_PER_REQUEST = 200;

export class RecordingUploads {
  private queue: string[] = [];
  private running = false;
  private listeners = new Set<(event: UploadEvent) => void>();

  constructor(private readonly deps: UploadDeps) {}

  subscribe(listener: (event: UploadEvent) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  enqueue(id: string): void {
    const item = find(id);
    if (!item || item.state === 'uploading' || this.queue.includes(id)) return;
    pending().patch(id, { state: 'uploading', error: null });
    this.queue.push(id);
    void this.drain();
  }

  /** "تفريغ الكل". */
  enqueueAll(): void {
    for (const item of pending().items) if (item.state !== 'uploading') this.enqueue(item.id);
  }

  private emit(event: UploadEvent) {
    for (const listener of this.listeners) listener(event);
  }

  private async drain() {
    if (this.running) return;
    this.running = true;
    try {
      while (this.queue.length) await this.upload(this.queue.shift()!);
    } finally {
      this.running = false;
    }
  }

  private async upload(id: string) {
    const item = find(id);
    if (!item) return;
    const client = this.deps.client();
    try {
      let { serverId, displayName } = item;
      if (!serverId) {
        const created = await createRecording(client, {
          ...item.info,
          trackingMode: item.trackingMode,
          trackingIntervalSeconds: item.trackingIntervalSeconds,
        });
        serverId = created.id;
        displayName = created.displayName;
        pending().patch(id, { serverId, displayName });
      }
      for (let sent = item.pointsSent; sent < item.points.length; sent += POINTS_PER_REQUEST) {
        await addGpsPoints(client, serverId, item.points.slice(sent, sent + POINTS_PER_REQUEST));
        pending().patch(id, { pointsSent: Math.min(sent + POINTS_PER_REQUEST, item.points.length) });
      }
      await completeRecording(client, serverId, item.fileUri);
      pending().remove(id);
      this.deps.deleteFile(item.fileUri);
      void this.watch(serverId, displayName ?? item.info.street);
    } catch (error) {
      const apiError = toApiError(error);
      // The server session was deleted meanwhile: the next try starts a new one.
      const restart = apiError.status === 404 ? { serverId: null, displayName: null, pointsSent: 0 } : {};
      pending().patch(id, { state: 'failed', error: apiError.message, ...restart });
      this.emit({ kind: 'uploadFailed', id, message: apiError.message });
    }
  }

  /** Reads the transcription's status about every second until it ends (or takes too long). */
  async watch(serverId: string, displayName: string): Promise<void> {
    const client = this.deps.client();
    const deadline = Date.now() + this.deps.pollForMs;
    while (Date.now() < deadline) {
      await new Promise((resolve) => setTimeout(resolve, this.deps.pollEveryMs));
      try {
        const progress = await recordingProgress(client, serverId);
        if (progress.status === 'Completed') {
          const matched = progress.matchedCount > 0 ? (await matchedPlates(client, serverId)).items : [];
          this.emit({ kind: 'done', serverId, displayName, plates: progress.totalPlates, matched });
          return;
        }
        if (progress.status === 'Failed' || progress.status === 'Cancelled') {
          this.emit({ kind: 'failed', serverId, displayName, error: progress.processingError });
          return;
        }
      } catch {
        // A dropped poll; the next one tries again.
      }
    }
    this.emit({ kind: 'slow', serverId, displayName });
  }
}

export const recordingUploads = new RecordingUploads({
  client: api,
  deleteFile: deleteRecordingFile,
  pollEveryMs: 1000,
  pollForMs: 10 * 60_000,
});
