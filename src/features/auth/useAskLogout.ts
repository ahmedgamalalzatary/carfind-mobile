import { useCallback } from 'react';

import { useConfirm } from '@/components/ui';

import { logout } from './logout';

/** The first app's sign-out question, the same from the side menu, the profile and the system page. */
export function useAskLogout(): () => void {
  const confirm = useConfirm();
  return useCallback(() => {
    void confirm({
      title: 'تأكيد تسجيل الخروج',
      message: 'هل أنت متأكد من رغبتك في تسجيل الخروج من الحساب؟ يمكنك إعادة تسجيل الدخول في أي وقت.',
      icon: 'logout',
      danger: true,
      confirmLabel: 'تسجيل الخروج',
    }).then((yes) => {
      if (yes) void logout();
    });
  }, [confirm]);
}
