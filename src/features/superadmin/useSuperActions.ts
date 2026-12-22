// What the super admin does to a group or an account after a question (contract 13): turn it on or off, reset
// its phone, take it out of a group, make it an admin, delete it. Used from the cards and from the sheets, which close first.
import { useQueryClient } from '@tanstack/react-query';

import { api } from '@/api';
import { toApiError } from '@/api/errors';
import { useConfirm, useToast } from '@/components/ui';
import { formatNumber } from '@/lib/format';
import { useSession } from '@/stores/session';

import { deleteAccount, deleteGroup, promoteUser, removeFromGroup, resetDevice, toggleAccount, toggleGroup, type AccountKind } from './api';
import { refreshAll } from './queries';
import type { AdminRow, GroupRow, UserRow } from './rules';

type Account = AdminRow | UserRow;

const WHO: Record<AccountKind, string> = { admins: 'المشرف', users: 'الباحث' };
const TITLE = 'إدارة النظام';

export function useSuperActions() {
  const toast = useToast();
  const confirm = useConfirm();
  const queryClient = useQueryClient();
  const myId = useSession((s) => s.session?.user.id);

  const run = async <T,>(action: () => Promise<T>, done: string | ((result: T) => string), after?: () => void) => {
    try {
      const result = await action();
      after?.();
      toast.show(typeof done === 'string' ? done : done(result), 'success', TITLE);
      void refreshAll(queryClient);
    } catch (error) {
      toast.show(toApiError(error).message, 'error', 'تعذر إتمام العملية');
    }
  };

  /** Your own account: the server would lock you out. */
  const refuseSelf = (account: Account) => {
    if (account.id !== myId) return false;
    toast.show('لا يمكنك تنفيذ هذا على حسابك أنت.', 'warning', 'إجراء محظور');
    return true;
  };

  return {
    async toggleGroup(g: GroupRow) {
      const yes = await confirm({
        title: g.isActive ? 'تعطيل المجموعة' : 'تنشيط المجموعة',
        message: g.isActive
          ? `هل أنت متأكد من تعطيل «${g.name}»؟ لن يستطيع أعضاؤها الدخول حتى تُنشّط من جديد.`
          : `هل تريد تنشيط «${g.name}»؟ يستطيع أعضاؤها الدخول من جديد.`,
        icon: g.isActive ? 'alert-outline' : 'check-circle-outline',
        confirmLabel: g.isActive ? 'نعم، تعطيل' : 'نعم، تنشيط',
        danger: g.isActive,
      });
      if (yes) await run(() => toggleGroup(api(), g.id), g.isActive ? 'تم تعطيل المجموعة.' : 'تم تنشيط المجموعة.');
    },

    async deleteGroup(g: GroupRow, after?: () => void) {
      if (g.membersCount > 0) return toast.show('لا تُحذف المجموعة إلا وهي فارغة. أزل أعضاءها أولاً.', 'warning', 'المجموعة فيها أعضاء');
      const yes = await confirm({
        title: 'حذف المجموعة',
        itemName: g.name,
        message: 'هل أنت متأكد من حذف هذه المجموعة نهائياً؟ تبقى ملفاتها ملفات شخصية لأصحابها.',
        confirmLabel: 'حذف المجموعة',
        destructive: true,
      });
      if (yes) await run(() => deleteGroup(api(), g.id), 'حُذفت المجموعة.', after);
    },

    async toggleAccount(kind: AccountKind, a: Account) {
      if (refuseSelf(a)) return;
      const yes = await confirm({
        title: a.isActive ? `تعطيل حساب ${WHO[kind]}` : `تنشيط حساب ${WHO[kind]}`,
        message: a.isActive ? `لن يستطيع ${a.fullName} الدخول حتى يُنشّط حسابه من جديد.` : `يستطيع ${a.fullName} الدخول من جديد.`,
        icon: a.isActive ? 'alert-outline' : 'check-circle-outline',
        confirmLabel: a.isActive ? 'نعم، تعطيل' : 'نعم، تنشيط',
        danger: a.isActive,
      });
      if (yes) await run(() => toggleAccount(api(), kind, a.id), a.isActive ? 'تم تعطيل الحساب.' : 'تم تنشيط الحساب.');
    },

    async resetDevice(kind: AccountKind, a: Account) {
      const yes = await confirm({
        title: 'فك ارتباط الجهاز',
        message: `يُفك ربط ${a.fullName} بهاتفه الحالي، ويربط هاتفه الجديد عند تسجيل الدخول القادم.`,
        icon: 'cellphone-remove',
        tone: 'warning',
        confirmLabel: 'فك الارتباط',
      });
      if (yes) await run(() => resetDevice(api(), kind, a.id), 'تم فك ارتباط الجهاز.');
    },

    async leaveGroup(u: Pick<UserRow, 'id' | 'fullName'>, groupName: string) {
      const yes = await confirm({
        title: 'إزالة من المجموعة',
        itemName: u.fullName,
        message: `هل أنت متأكد من إزالة هذا الباحث من «${groupName}»؟ تنتقل ملفاته في المجموعة إلى مشرفها.`,
        icon: 'account-remove',
        confirmIcon: 'account-remove',
        confirmLabel: 'تأكيد الإزالة',
        destructive: true,
      });
      if (yes) await run(() => removeFromGroup(api(), u.id), 'أُزيل المستخدم من المجموعة.');
    },

    /** Only someone outside any group; the server signs them out. */
    async promote(u: Pick<Account, 'id' | 'fullName' | 'isActive'>) {
      const yes = await confirm({
        title: 'ترقية المستخدم إلى مشرف',
        itemName: u.fullName,
        message: `ينتقل الحساب من قائمة الباحثين إلى قائمة المشرفين، ويستطيع إدارة مجموعة بعد تعيينه عليها. يسجّل الدخول من جديد.${u.isActive ? '' : ' الحساب معطل الآن، ويبقى معطلاً بعد الترقية.'}`,
        icon: 'shield-crown',
        confirmIcon: 'shield-crown',
        tone: 'violet',
        confirmLabel: 'تأكيد الترقية',
      });
      if (yes) await run(() => promoteUser(api(), u.id), `أصبح ${u.fullName} مشرفاً. تجده في تبويب «المشرفين».`);
    },

    async deleteAccount(kind: AccountKind, a: Account) {
      if (refuseSelf(a)) return;
      if (kind === 'admins' && (a as AdminRow).administeredGroupId) {
        return toast.show('هذا المشرف يدير مجموعة. انقل إشرافها أو احذفها أولاً.', 'warning', 'لا يمكن الحذف');
      }
      const inGroup = kind === 'users' && Boolean((a as UserRow).groupId);
      const yes = await confirm({
        title: `حذف حساب ${WHO[kind]}`,
        itemName: a.fullName,
        message: inGroup
          ? 'يُحذف الحساب نهائياً مع تسجيلاته وسجل تشييكه، وتنتقل ملفات البيانات والتشييك التي رفعها إلى مشرف مجموعته.'
          : 'يُحذف الحساب نهائياً مع ملفاته وتسجيلاته وسجل تشييكه. لا يمكن التراجع.',
        confirmLabel: 'حذف نهائي',
        destructive: true,
      });
      if (yes)
        await run(
          () => deleteAccount(api(), a.id),
          (r) =>
            r.transferredToAdminName
              ? `حُذف المستخدم. نُقل ${formatNumber(r.transferredDataFiles)} ملف بيانات و${formatNumber(r.transferredCheckFiles)} ملف تشييك إلى ${r.transferredToAdminName}.`
              : 'حُذف الحساب.',
        );
    },
  };
}
