// The live-check log kept on the phone (owner's plan, 2026-12-31): one JSONL file per phone session (every event,
// heartbeat, hub message and warning shown; never audio), the last 30 sessions / 7 days. After each session it is
// uploaded to every server session it covered (POST /check-sessions/{id}/client-log); what fails is retried at the
// next start, and «إرسال سجل التشخيص» sends it again by hand.
import NetInfo from '@react-native-community/netinfo';
import * as Application from 'expo-application';
import * as Device from 'expo-device';
import { Directory, File, Paths } from 'expo-file-system';
import { AppState, Platform } from 'react-native';

import { api } from '@/api';

import { nativeDiagnostics } from '../../../modules/carfind-foreground';
import { pruneLogs } from './diagnostics';
import type { DiagnosticsDeps, PhoneLog } from './session';

const FOLDER = 'live-logs';
const PENDING = 'pending.json';
const FLUSH_MS = 2_000;
const FLUSH_LINES = 50;

type Pending = { file: string; sessions: string[]; uploaded: string[]; at: number };

function folder(): Directory {
  const dir = new Directory(Paths.document, FOLDER);
  dir.create({ intermediates: true, idempotent: true });
  return dir;
}

async function readPending(): Promise<Pending[]> {
  try {
    const file = new File(folder(), PENDING);
    if (!file.exists) return [];
    const list = JSON.parse(await file.text()) as Pending[];
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

async function writePending(list: Pending[]): Promise<void> {
  try {
    await new File(folder(), PENDING).write(JSON.stringify(list));
  } catch {
    // Kept in memory until the next try.
  }
}

/** Uploads one log to one server session; true when the server has it. */
async function uploadOne(fileName: string, sessionId: string): Promise<boolean> {
  try {
    const file = new File(folder(), fileName);
    if (!file.exists) return true;
    await api().upload(`/check-sessions/${sessionId}/client-log`, { fileUri: file.uri, fieldName: 'file', mimeType: 'application/x-ndjson' });
    return true;
  } catch {
    return false;
  }
}

let uploading: Promise<{ sent: number; failed: number }> | null = null;

/** Sends what is still waiting. `again` re-sends the newest log too (the button). */
export function uploadPendingLogs(again = false): Promise<{ sent: number; failed: number }> {
  uploading ??= (async () => {
    const list = await readPending();
    let sent = 0;
    let failed = 0;
    const newest = list.reduce<Pending | null>((a, b) => (!a || b.at > a.at ? b : a), null);
    if (again && newest) newest.uploaded = [];
    for (const entry of list) {
      for (const id of entry.sessions) {
        if (entry.uploaded.includes(id)) continue;
        if (await uploadOne(entry.file, id)) {
          entry.uploaded.push(id);
          sent += 1;
        } else failed += 1;
      }
    }
    // Uploaded everywhere: no longer waiting, but the newest stays listed for the button.
    await writePending(list.filter((e) => e === newest || e.uploaded.length < e.sessions.length));
    return { sent, failed };
  })().finally(() => {
    uploading = null;
  });
  return uploading;
}

function prune() {
  try {
    const files = folder()
      .list()
      .filter((f): f is File => f instanceof File && f.name.endsWith('.jsonl'))
      .map((f) => ({ file: f, name: f.name, modified: f.modificationTime ?? 0 }));
    const gone = new Set(pruneLogs(files, Date.now()));
    for (const f of files) if (gone.has(f.name)) f.file.delete();
  } catch {
    // Next time.
  }
}

/** The PhoneLog the live session writes to. */
export function createPhoneLog(): PhoneLog {
  let file: File | null = null;
  let lines: string[] = [];
  let timer: ReturnType<typeof setTimeout> | null = null;
  let writing: Promise<void> = Promise.resolve();

  const flush = () => {
    if (timer) clearTimeout(timer);
    timer = null;
    const target = file;
    if (!target || !lines.length) return writing;
    const text = lines.join('');
    lines = [];
    writing = writing.then(() => target.write(text, { append: true })).catch(() => undefined);
    return writing;
  };

  return {
    open(clientSessionId) {
      void flush();
      try {
        file = new File(folder(), `${clientSessionId}.jsonl`);
        if (!file.exists) file.create();
      } catch {
        file = null;
      }
      void uploadPendingLogs();
    },
    write(kind, data) {
      if (!file) return;
      lines.push(JSON.stringify({ t: Date.now(), kind, data }) + '\n');
      if (lines.length >= FLUSH_LINES) void flush();
      else timer ??= setTimeout(() => void flush(), FLUSH_MS);
    },
    close(sessionIds) {
      const done = file;
      void flush().then(async () => {
        file = null;
        if (done && sessionIds.length) {
          const list = await readPending();
          list.push({ file: done.name, sessions: sessionIds, uploaded: [], at: Date.now() });
          await writePending(list);
          await uploadPendingLogs();
        }
        prune();
      });
    },
  };
}

let netType: string | null = null;
let netWatched = false;

function watchNetwork() {
  if (netWatched) return;
  netWatched = true;
  try {
    NetInfo.addEventListener((state) => {
      netType = state.isConnected === false ? 'none' : state.type;
    });
  } catch {
    // Unknown network.
  }
}

/** The real diagnostics for the live session (Android's view through the native module). */
export function liveDiagnostics(): DiagnosticsDeps {
  watchNetwork();
  return {
    snapshot: nativeDiagnostics,
    client: () => ({
      app: 'carfind-rn',
      version: Application.nativeApplicationVersion,
      build: Application.nativeBuildVersion,
      device: [Device.manufacturer, Device.modelName].filter(Boolean).join(' ') || null,
      os: Platform.OS,
      android: Platform.OS === 'android' ? Device.osVersion ?? null : null,
      sdk: Platform.OS === 'android' ? Platform.Version : null,
      osBuild: Device.osBuildId ?? null,
    }),
    appState: () => AppState.currentState ?? 'unknown',
    network: () => netType,
    log: createPhoneLog(),
  };
}
