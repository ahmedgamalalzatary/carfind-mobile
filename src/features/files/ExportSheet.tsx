// Getting a file from the server onto the phone (contract 4): download it, then save it to a place
// the user picks or share it.
import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react';
import { ActivityIndicator, View } from 'react-native';

import { toApiError } from '@/api/errors';
import { AppText, Button, SectionHeader, Sheet, useToast } from '@/components/ui';
import { MIME, saveToDevice, shareFile } from '@/lib/files';
import { useTheme } from '@/theme';

import { downloadTarget, fileNameOf } from './pick';

/** Downloads to the given local file and returns its URI. */
export type Download = (target: string, signal: AbortSignal) => Promise<string>;

/** `fileName` is the name the user sees when saving or sharing. */
type ExportApi = (title: string, fileName: string, download: Download, mimeType?: string) => void;

const ExportContext = createContext<ExportApi | null>(null);

type State =
  | { step: 'idle' }
  | { step: 'downloading'; title: string }
  | { step: 'ready'; title: string; uri: string; mimeType: string };

export function ExportProvider({ children }: { children: ReactNode }) {
  const { colors, spacing } = useTheme();
  const toast = useToast();
  const [state, setState] = useState<State>({ step: 'idle' });
  const controller = useRef<AbortController | null>(null);

  const start = useCallback<ExportApi>(
    (title, fileName, download, mimeType = MIME.xlsx) => {
      controller.current = new AbortController();
      setState({ step: 'downloading', title });
      download(downloadTarget(fileName), controller.current.signal).then(
        (uri) => setState({ step: 'ready', title, uri, mimeType }),
        (error: unknown) => {
          setState({ step: 'idle' });
          const apiError = toApiError(error);
          if (apiError.kind !== 'cancelled') toast.show(apiError.message, 'error');
        },
      );
    },
    [toast],
  );

  const close = () => {
    controller.current?.abort();
    setState({ step: 'idle' });
  };

  const save = async () => {
    if (state.step !== 'ready') return;
    const result = await saveToDevice(state.uri, fileNameOf(state.uri), state.mimeType).catch(() => 'failed' as const);
    if (result === 'saved') toast.show('تم حفظ الملف.', 'success');
    else if (result === 'failed') toast.show('تعذّر حفظ الملف. جرّب المشاركة.', 'error');
    // Stays open after a cancel or failure, so the file is not downloaded again.
    if (result === 'saved' || result === 'shared') setState({ step: 'idle' });
  };

  const share = async () => {
    if (state.step !== 'ready') return;
    try {
      await shareFile(state.uri, state.mimeType);
      setState({ step: 'idle' });
    } catch {
      toast.show('تعذّرت مشاركة الملف. جرّب الحفظ على الهاتف.', 'error');
    }
  };

  return (
    <ExportContext.Provider value={start}>
      {children}
      <Sheet visible={state.step !== 'idle'} title={state.step === 'idle' ? '' : state.title} icon="download-outline" onClose={close}>
        {state.step === 'downloading' ? (
          <View style={{ alignItems: 'center', gap: spacing.md }} accessibilityLiveRegion="polite">
            <ActivityIndicator size="large" color={colors.primary} />
            <AppText>جارٍ تجهيز الملف…</AppText>
            <Button label="إلغاء" variant="secondary" onPress={close} />
          </View>
        ) : state.step === 'ready' ? (
          <View style={{ gap: spacing.md }}>
            <SectionHeader title={fileNameOf(state.uri)} subtitle="الملف جاهز" icon="file-check-outline" tone="success" />
            <Button label="حفظ على الهاتف" icon="content-save-outline" onPress={() => void save()} fullWidth />
            <Button label="مشاركة" icon="share-variant" variant="secondary" onPress={() => void share()} fullWidth />
          </View>
        ) : null}
      </Sheet>
    </ExportContext.Provider>
  );
}

export function useExport(): ExportApi {
  const api = useContext(ExportContext);
  if (!api) throw new Error('useExport must be used inside ExportProvider');
  return api;
}
