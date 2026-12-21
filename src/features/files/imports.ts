// Watching one data-file import at a time (contract 8.1): an upload or added rows. The server reads the
// file after the upload ends; the user is told once, when it is done or refused.
import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useRef, useState } from 'react';

import { useToast } from '@/components/ui';
import { formatNumber } from '@/lib/format';

import { fileKeys, useImportStatus } from './queries';
import { importOutcome, type WatchedImport } from './rules';

export type DataFileImports = {
  /** The import still running, if any. */
  waiting: WatchedImport | null;
  watch: (started: WatchedImport) => void;
  refresh: () => Promise<void>;
};

export function useDataFileImports(): DataFileImports {
  const toast = useToast();
  const queryClient = useQueryClient();
  const [watched, setWatched] = useState<WatchedImport | null>(null);
  const status = useImportStatus(watched);
  const outcome = watched && status.data ? importOutcome(watched, status.data) : null;
  const reported = useRef<WatchedImport | null>(null);
  const refresh = useCallback(() => queryClient.invalidateQueries({ queryKey: fileKeys.dataFiles }), [queryClient]);

  useEffect(() => {
    if (!watched || !outcome?.done || reported.current === watched) return;
    reported.current = watched;
    if (outcome.ok) {
      toast.show(
        watched.kind === 'upload'
          ? `تم اعتماد ملف البيانات بنجاح (${formatNumber(outcome.rowCount)} لوحة)`
          : `تمت إضافة ${formatNumber(outcome.added)} لوحة إلى «${watched.name}».`,
        'success',
      );
    } else {
      toast.show(outcome.error ? `تعذّر استيراد الملف: ${outcome.error}` : 'تعذّر استيراد الملف.', 'error');
    }
    void refresh();
  }, [watched, outcome, toast, refresh]);

  return { waiting: watched && !outcome?.done ? watched : null, watch: setWatched, refresh };
}
