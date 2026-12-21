// Getting a file from the server onto the phone (contract 4): download it, then save it to a place
// the user picks or share it.
import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react';
import { Platform, View } from 'react-native';

import { toApiError } from '@/api/errors';
import { Button, SectionHeader, Sheet, useToast, WaitingDialog } from '@/components/ui';
import { MIME, saveToDevice, shareFile } from '@/lib/files';
import { useTheme } from '@/theme';

import { downloadTarget, fileNameOf } from './pick';

/** Downloads to the given local file and returns its URI. */
export type Download = (target: string, signal: AbortSignal) => Promise<string>;

/**
 * `fileName` is the name the user sees when saving or sharing. `then: 'share'` opens the phone's share
 * menu straight away; otherwise the user picks between saving and sharing.
 */
type ExportApi = (title: string, fileName: string, download: Download, mimeType?: string, then?: 'share') => void;

/** iOS shows one thing at a time: the "please wait" popup has to be gone before the share menu opens. */
const CLOSE_POPUP_MS = Platform.OS === 'ios' ? 450 : 0;

const ExportContext = createContext<ExportApi | null>(null);

type State =
  | { step: 'idle' }
  | { step: 'downloading'; title: string }
  | { step: 'ready'; title: string; uri: string; mimeType: string };

export function ExportProvider({ children }: { children: ReactNode }) {
  const { spacing } = useTheme();
  const toast = useToast();
  const [state, setState] = useState<State>({ step: 'idle' });
  const controller = useRef<AbortController | null>(null);

  const start = useCallback<ExportApi>(
    (title, fileName, download, mimeType = MIME.xlsx, then) => {
      controller.current = new AbortController();
      setState({ step: 'downloading', title });
      download(downloadTarget(fileName), controller.current.signal).then(
        (uri) => {
          if (then !== 'share') return setState({ step: 'ready', title, uri, mimeType });
          setState({ step: 'idle' });
          setTimeout(() => {
            shareFile(uri, mimeType, title).catch(() => {
              toast.show('تعذّرت مشاركة الملف. جرّب الحفظ على الهاتف.', 'error');
              setState({ step: 'ready', title, uri, mimeType });
            });
          }, CLOSE_POPUP_MS);
        },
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
      <WaitingDialog visible={state.step === 'downloading'} title={state.step === 'downloading' ? state.title : undefined} message="جارٍ تجهيز الملف…" onAction={close} />
      <Sheet visible={state.step === 'ready'} title={state.step === 'ready' ? state.title : ''} icon="download-outline" onClose={close}>
        {state.step === 'ready' ? (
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
