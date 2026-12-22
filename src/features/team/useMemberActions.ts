// Resetting a member's phone and removing them from the group (contract 11), each after a question.
import { useQueryClient } from '@tanstack/react-query';

import { api } from '@/api';
import { toApiError } from '@/api/errors';
import { useConfirm, useToast } from '@/components/ui';

import { removeFromGroup, resetMemberDevice } from './api';
import { teamKeys } from './queries';
import type { Member } from './rules';

export function useMemberActions(onRemoved: () => void) {
  const toast = useToast();
  const confirm = useConfirm();
  const queryClient = useQueryClient();

  const run = async (action: () => Promise<unknown>, done: string): Promise<boolean> => {
    try {
      await action();
      toast.show(done, 'success', 'إدارة أعضاء الفريق');
      return true;
    } catch (error) {
      toast.show(toApiError(error).message, 'error', 'تعذر إتمام العملية');
      return false;
    }
  };

  return {
    async resetDevice(m: Member) {
      const yes = await confirm({
        title: 'إعادة تعيين الجهاز؟',
        message: `يُفك ربط حساب ${m.fullName} بهاتفه الحالي، ويربط العضو هاتفه الجديد عند تسجيل الدخول القادم.`,
        icon: 'cellphone-remove',
        tone: 'warning',
        confirmLabel: 'إعادة التعيين',
      });
      if (yes) await run(() => resetMemberDevice(api(), m.id), 'تمت إعادة تعيين الجهاز.');
    },
    async remove(m: Member) {
      const yes = await confirm({
        title: 'إزالة عضو من المجموعة',
        itemName: m.fullName,
        message: 'هل أنت متأكد من إزالة هذا العضو من مجموعتك؟ لن يرى ملفاتها بعد ذلك، ولن يظهر في فريقك.',
        icon: 'account-remove',
        confirmIcon: 'account-remove',
        confirmLabel: 'تأكيد الإزالة',
        destructive: true,
      });
      if (yes && (await run(() => removeFromGroup(api(), m.id), 'أُزيل العضو من المجموعة.'))) {
        onRemoved();
        void queryClient.invalidateQueries({ queryKey: teamKeys.all });
      }
    },
  };
}
