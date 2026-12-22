// What can be done with checked plates, the same on the live check page and in its history: delete one, delete
// everything, export everything.
import { useQueryClient } from '@tanstack/react-query';

import { api } from '@/api';
import { toApiError } from '@/api/errors';
import { useConfirm, useToast } from '@/components/ui';
import { useExport } from '@/features/files/ExportSheet';
import { useLiveStore } from '@/features/live/store';
import { exportFileName, MIME } from '@/lib/files';
import { formatNumber } from '@/lib/format';
import { formatPlate } from '@/lib/plate';

import { deleteAllSessions, deleteRow, exportAllPlates } from './api';
import { refreshChecks } from './queries';
import type { CheckRow } from './rules';

export function useCheckActions() {
  const toast = useToast();
  const confirm = useConfirm();
  const startExport = useExport();
  const queryClient = useQueryClient();

  const removeRow = async (row: CheckRow) => {
    const yes = await confirm({
      title: 'حذف اللوحة',
      itemName: `رقم اللوحة: ${formatPlate(row.normalizedPlate)}`,
      message: 'تُحذف هذه اللوحة من السجل نهائياً. لا يمكن التراجع.',
      confirmLabel: 'حذف نهائي',
      destructive: true,
    });
    if (!yes) return;
    try {
      await deleteRow(api(), row.id);
      useLiveStore.getState().removePlate(row.id);
      toast.show('تم حذف اللوحة.', 'success');
      void refreshChecks(queryClient);
    } catch (error) {
      toast.show(toApiError(error).message, 'error');
    }
  };

  const removeAll = async () => {
    // The server would delete the running session too, under the driver's feet.
    if (useLiveStore.getState().status !== 'idle') {
      toast.show('أنهِ جلسة التشييك المباشر أولاً.', 'warning');
      return;
    }
    const yes = await confirm({
      title: 'مسح كل تسجيلات التشييك',
      itemName: 'جميع الجلسات واللوحات',
      message: 'تُحذف كل جلسات التشييك ولوحاتها من السجل نهائياً. لا يمكن التراجع.',
      confirmLabel: 'مسح الكل',
      destructive: true,
    });
    if (!yes) return;
    try {
      const count = await deleteAllSessions(api());
      useLiveStore.getState().clearPlates();
      toast.show(count ? `تم حذف ${formatNumber(count)} جلسة.` : 'لا توجد جلسات للحذف.', 'success');
      void refreshChecks(queryClient);
    } catch (error) {
      toast.show(toApiError(error).message, 'error');
    }
  };

  const exportAll = (then?: 'share') =>
    startExport('تصدير كل لوحات التشييك', exportFileName('لوحات التشييك', 'xlsx'), (target, signal) => exportAllPlates(api(), target, signal), MIME.xlsx, then);

  return { removeRow, removeAll, exportAll };
}
