import { api } from '@/api';
import { afterPopup } from '@/components/ui';
import { useExport } from '@/features/files/ExportSheet';
import { baseName } from '@/features/files/rules';

import { downloadScopeFile } from './api';
import type { ScopeFile } from './FilesPanel';

/** Downloads or shares one of the listed files once the sheet over the page is closed. The server sends Excel. */
export function useTakeFile(onClose: () => void) {
  const startExport = useExport();
  return (file: ScopeFile, share: boolean) => {
    onClose();
    afterPopup(() =>
      startExport(
        file.fileName,
        `${baseName(file.fileName)}.xlsx`,
        (target, signal) => downloadScopeFile(api(), file.kind, file.id, target, signal),
        undefined,
        share ? 'share' : undefined,
      ),
    );
  };
}
