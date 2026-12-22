// Everything the sorting page holds before a sort starts (contract 8.3): the filter type, the data columns,
// a referral file with its password, sheets and columns, and pasted plates. The three ways to start
// (file, paste, active check file) go through here, one at a time.
import { useQueryClient } from '@tanstack/react-query';
import { File } from 'expo-file-system';
import { useRef, useState } from 'react';

import { api } from '@/api';
import { toApiError, type ApiError } from '@/api/errors';
import { useToast } from '@/components/ui';
import { pickSpreadsheet, stageForUpload } from '@/features/files/pick';

import { inspectReferralFile, pasteReferralJob, sortActiveCheckFile, startReferralJob } from './api';
import { refreshJobs } from './queries';
import {
  columnsToSend,
  HISTORICAL_COLUMNS,
  incomingFileName,
  parsePastedPlates,
  referralColumnOptions,
  REFERRAL_EXTENSIONS,
  sheetDefaults,
  uploadJobFields,
  type FilterType,
  type HistoricalColumn,
  type SheetChoices,
  type SheetInfo,
} from './rules';
import { useIncomingFile, useSortingStore } from './store';

export const PASSWORD_NEEDED = 'مطلوب إدخال كلمة المرور للملف. اضغط هنا لإدخالها.';
export const PASSWORD_WRONG = 'كلمة مرور الملف غير صحيحة.';

type LocalFile = { uri: string; name: string };
export type SortSource = 'file' | 'paste' | 'checkFile';

/** The server says so in words, or (older ones) only in its Excel reader's error text. */
const isPasswordError = (error: ApiError) => /كلمة مرور الملف/.test(error.serverMessage ?? '') || error.serverErrors.some((e) => /password|encrypt/i.test(e));

const NO_CHOICES: SheetChoices = { selected: [], plateColumn: {}, referralColumns: [] };

export function useSortForm() {
  const toast = useToast();
  const queryClient = useQueryClient();
  const [filterType, setFilterType] = useState<FilterType>('New');
  const [columns, setColumns] = useState<HistoricalColumn[]>(HISTORICAL_COLUMNS.map((c) => c.value));
  const [pasted, setPasted] = useState('');
  const [file, setFile] = useState<LocalFile | null>(null);
  const [password, setPassword] = useState('');
  const [locked, setLocked] = useState<'needed' | 'wrong' | null>(null);
  const [sheets, setSheets] = useState<SheetInfo[] | null>(null);
  /** What the server kept of the file it read, so starting does not send it again. */
  const [uploadId, setUploadId] = useState<string | null>(null);
  const [choices, setChoices] = useState<SheetChoices>(NO_CHOICES);
  const [reading, setReading] = useState(false);
  const [starting, setStarting] = useState<SortSource | null>(null);
  const [progress, setProgress] = useState(0);
  const [problem, setProblem] = useState<{ source: SortSource; text: string } | null>(null);
  const controller = useRef<AbortController | null>(null);

  const plates = parsePastedPlates(pasted);
  const busy = reading || starting !== null;

  const dropFile = () => {
    controller.current?.abort();
    setFile(null);
    setPassword('');
    setLocked(null);
    setSheets(null);
    setChoices(NO_CHOICES);
    setProblem((p) => (p?.source === 'file' ? null : p));
  };

  const inspect = async (target: LocalFile, pass: string) => {
    const mine = new AbortController();
    controller.current = mine;
    setReading(true);
    setProblem(null);
    setLocked(null);
    setSheets(null);
    try {
      const result = await inspectReferralFile(api(), target.uri, pass, { signal: mine.signal });
      if (mine.signal.aborted) return;
      if (!result.sheets.length) return setProblem({ source: 'file', text: 'لا توجد أوراق فيها بيانات في هذا الملف.' });
      setSheets(result.sheets);
      setUploadId(result.uploadId ?? null);
      setChoices(sheetDefaults(result.sheets));
    } catch (error) {
      const apiError = toApiError(error);
      if (apiError.kind === 'cancelled' || mine.signal.aborted) return;
      if (isPasswordError(apiError)) setLocked(pass.trim() ? 'wrong' : 'needed');
      else setProblem({ source: 'file', text: apiError.message });
    } finally {
      // A newer read keeps its own spinner.
      if (controller.current === mine) setReading(false);
    }
  };

  const take = async (target: LocalFile) => {
    setFile(target);
    setPassword('');
    await inspect(target, '');
  };

  const pickFile = async () => {
    const picked = await pickSpreadsheet();
    if (!picked) return;
    const extension = picked.name.split('.').at(-1)?.toLowerCase() ?? '';
    if (!REFERRAL_EXTENSIONS.includes(extension)) return setProblem({ source: 'file', text: 'اختر ملف Excel أو CSV.' });
    await take({ uri: await stageForUpload(picked, picked.name), name: picked.name });
  };

  /** A file opened with the app: copied under a name with the right extension (the server checks it). */
  const takeIncoming = async (uri: string) => {
    useIncomingFile.getState().clear();
    try {
      let name: string | null = null;
      let type: string | null = null;
      try {
        const source = new File(uri);
        name = source.name || null;
        type = source.type || null;
      } catch {
        // Unknown name: one is made from the type.
      }
      const fileName = incomingFileName(uri, name, type);
      await take({ uri: await stageForUpload({ uri, name: fileName, size: null }, fileName), name: fileName });
    } catch {
      setProblem({ source: 'file', text: 'تعذّر فتح الملف الذي أُرسل إلى التطبيق.' });
    }
  };

  const confirmPassword = () => {
    if (file) void inspect(file, password);
    else if (password.trim()) toast.show('ستُستخدم كلمة المرور مع ملف الإحالة الذي تختاره.', 'success');
  };

  /** Runs one start; true when the server took the job. */
  const start = async (source: SortSource, send: (signal: AbortSignal) => Promise<string>): Promise<boolean> => {
    if (busy) return false;
    const mine = new AbortController();
    controller.current = mine;
    setStarting(source);
    setProgress(0);
    setProblem(null);
    try {
      const jobId = await send(mine.signal);
      useSortingStore.getState().watch(jobId);
      void refreshJobs(queryClient);
      toast.show('بدأت معالجة مهمة الفرز. سنخبرك عند اكتمالها.', 'success');
      return true;
    } catch (error) {
      const apiError = toApiError(error);
      if (apiError.kind !== 'cancelled') setProblem({ source, text: apiError.message });
      return false;
    } finally {
      setStarting(null);
    }
  };

  const fileReady = file !== null && sheets !== null && choices.selected.length > 0 && !busy;

  const startFile = async () => {
    if (!file || !sheets || !choices.selected.length) return;
    const fields = uploadJobFields({ ...choices, sheets, historicalColumns: columnsToSend(columns), filterType, password });
    const taken = await start('file', (signal) => startReferralJob(api(), { uri: file.uri, uploadId }, fields, { onProgress: (p) => setProgress(p.fraction), signal }));
    if (taken) dropFile();
  };

  const startPaste = async () => {
    if (!plates.plates.length) return;
    if (await start('paste', () => pasteReferralJob(api(), plates.text, filterType, columnsToSend(columns)))) setPasted('');
  };

  const startCheckFile = () => start('checkFile', () => sortActiveCheckFile(api()));

  return {
    filterType,
    setFilterType,
    columns,
    setColumns,
    pasted,
    setPasted,
    plates: plates.plates,
    file,
    password,
    setPassword,
    confirmPassword,
    locked,
    sheets,
    choices,
    setChoices,
    referralOptions: sheets ? referralColumnOptions(sheets, choices) : [],
    pickFile,
    takeIncoming,
    dropFile,
    reading,
    starting,
    busy,
    progress,
    problem,
    fileReady,
    startFile,
    startPaste,
    startCheckFile,
    cancelUpload: () => controller.current?.abort(),
  };
}

export type SortForm = ReturnType<typeof useSortForm>;
