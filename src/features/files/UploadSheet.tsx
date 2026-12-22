// One upload, start to end (contract 0, 8): pick a spreadsheet, check it like the server does, set
// the name (and extras such as a password), upload with progress and cancel. A duplicate name (409)
// keeps the sheet open and asks for a new name.
import { useRef, useState, type ReactNode } from 'react';
import { View } from 'react-native';

import type { TransferProgress } from '@/api/client';
import { ApiError, toApiError } from '@/api/errors';
import { Banner, Button, Card, DropZone, ProgressBar, SectionHeader, Sheet, TextField, type IconName } from '@/components/ui';
import { formatBytes } from '@/lib/format';
import { useTheme } from '@/theme';

import { pickSpreadsheet, stageForUpload, type PickedFile } from './pick';
import { checkFileProblem, withName, type UploadRules } from './rules';

export type UploadRun = (args: {
  fileUri: string;
  onProgress: (progress: TransferProgress) => void;
  signal: AbortSignal;
}) => Promise<void>;

export const DUPLICATE_NAME_MESSAGE = 'يوجد ملف بنفس الاسم. غيّر الاسم ثم أعد الرفع.';

export function UploadSheet({
  visible,
  title,
  subtitle,
  icon = 'cloud-upload-outline',
  rules,
  onClose,
  run,
  before,
  extra,
  pickLabel = 'اختيار ملف',
  onPicked,
  canSubmit = true,
  submitLabel = 'رفع',
  submitIcon = 'cloud-upload',
  renameable = true,
}: {
  visible: boolean;
  title: string;
  subtitle?: string;
  icon?: IconName;
  rules: UploadRules;
  onClose: () => void;
  /** Uploads the staged file; throws ApiError on refusal. The sheet closes when it resolves. */
  run: UploadRun;
  /** Fields over the file (which bank). */
  before?: ReactNode;
  pickLabel?: string;
  onPicked?: (file: PickedFile) => void;
  /** Extra fields under the file (password). */
  extra?: ReactNode;
  canSubmit?: boolean;
  submitLabel?: string;
  submitIcon?: IconName;
  /** Let the user choose the name the server keeps. */
  renameable?: boolean;
}) {
  const { spacing } = useTheme();
  const [file, setFile] = useState<PickedFile | null>(null);
  const [name, setName] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const [duplicate, setDuplicate] = useState(false);
  const [progress, setProgress] = useState<TransferProgress | null>(null);
  const controller = useRef<AbortController | null>(null);
  /** Bumped on close: a closed upload that settles late must not touch the next one. */
  const attempt = useRef(0);
  const uploading = progress !== null;

  const reset = () => {
    setFile(null);
    setName('');
    setProblem(null);
    setDuplicate(false);
    setProgress(null);
  };

  const close = () => {
    attempt.current += 1;
    controller.current?.abort();
    reset();
    onClose();
  };

  const choose = async () => {
    setProblem(null);
    setDuplicate(false);
    const picked = await pickSpreadsheet();
    if (!picked) return;
    const issue = checkFileProblem(picked, rules);
    if (issue) {
      setFile(null);
      setProblem(issue);
      return;
    }
    setFile(picked);
    setName(picked.name);
    onPicked?.(picked);
  };

  const submit = async () => {
    if (!file || uploading) return;
    const mine = ++attempt.current;
    const current = () => mine === attempt.current;
    setProblem(null);
    setDuplicate(false);
    const abort = new AbortController();
    controller.current = abort;
    setProgress({ loaded: 0, total: file.size ?? 0, fraction: 0 });
    try {
      const finalName = renameable ? withName(file.name, name) : file.name;
      const staged = await stageForUpload(file, finalName);
      if (!current()) return;
      await run({ fileUri: staged, onProgress: (p) => current() && setProgress(p), signal: abort.signal });
      if (!current()) return;
      reset();
      onClose();
    } catch (error) {
      if (!current()) return;
      const apiError = error instanceof ApiError ? error : toApiError(error);
      setProgress(null);
      if (apiError.kind === 'cancelled') return;
      if (apiError.status === 409) {
        setDuplicate(true);
        setProblem(DUPLICATE_NAME_MESSAGE);
      } else {
        setProblem(apiError.message);
      }
    }
  };

  return (
    <Sheet visible={visible} title={title} subtitle={subtitle} icon={icon} onClose={close}>
      <View style={{ gap: spacing.md }}>
        {before}
        {file ? (
          <Card>
            <SectionHeader title={file.name} subtitle={file.size ? formatBytes(file.size) : undefined} icon="file-excel-outline" tone="success" />
          </Card>
        ) : null}

        <DropZone label={file ? 'اختيار ملف آخر' : pickLabel} hint={`Excel أو CSV، حتى ${formatBytes(rules.maxBytes)}.`} onPress={() => void choose()} disabled={uploading} />

        {file && renameable ? (
          <TextField
            label="اسم الملف"
            value={name}
            onChangeText={setName}
            error={duplicate ? DUPLICATE_NAME_MESSAGE : null}
            editable={!uploading}
          />
        ) : null}

        {extra}

        {problem && !duplicate ? (
          <Banner tone="danger" message={problem} />
        ) : null}

        {progress ? (
          <ProgressBar
            label="جارٍ الرفع"
            fraction={progress.fraction}
            detail={progress.total ? `${formatBytes(progress.loaded)} من ${formatBytes(progress.total)}` : undefined}
            onCancel={() => controller.current?.abort()}
          />
        ) : (
          <Button
            label={duplicate ? 'تغيير اسم الملف وإعادة الرفع' : submitLabel}
            icon={submitIcon}
            onPress={() => void submit()}
            disabled={!file || !canSubmit}
            fullWidth
          />
        )}
      </View>
    </Sheet>
  );
}
