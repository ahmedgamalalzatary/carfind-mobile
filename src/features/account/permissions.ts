// What each permission allows, and what the user is told when it is off (contract 2). The backend
// enforces them; the app hides what it can and explains the rest.
import type { Permissions } from '@/features/auth/types';

export type PermissionKey = 'canManageCheckFiles' | 'canUploadDataFiles' | 'canSort' | 'canRecord' | 'canCheck';

export const PERMISSION_INFO: Record<PermissionKey, { label: string; explains: string; denied: string }> = {
  canSort: {
    label: 'الفرز',
    explains: 'مطابقة قوائم الإحالة مع ملفات البيانات.',
    denied: 'صلاحية الفرز غير مفعلة لحسابك (CanSort). تواصل مع المشرف لتفعيلها.',
  },
  canRecord: {
    label: 'التسجيل',
    explains: 'تسجيل اللوحات صوتياً ورفعها للتفريغ.',
    denied: 'التسجيل غير مفعّل لحسابك. تواصل مع المشرف لتفعيله.',
  },
  canCheck: {
    label: 'التشييك',
    explains: 'التشييك المباشر بالصوت والتشييك اليدوي.',
    denied: 'التشييك غير مفعّل لحسابك. تواصل مع المشرف لتفعيله.',
  },
  canManageCheckFiles: {
    label: 'إدارة ملفات التشييك',
    explains: 'رفع ملفات البنوك وحذفها وتصديرها وتحديد المرجع النشط.',
    denied: 'إدارة ملفات التشييك غير مفعّلة لحسابك (ManageCheckFiles). تواصل مع المشرف لتفعيلها.',
  },
  canUploadDataFiles: {
    label: 'رفع ملفات البيانات',
    explains: 'رفع ملفات البيانات، وحذف وتنزيل والإضافة إلى ما رفعته أنت.',
    denied: 'رفع ملفات البيانات غير مفعّل لحسابك (UploadDataFiles). تواصل مع المشرف لتفعيله.',
  },
};

export const PERMISSION_ORDER: PermissionKey[] = ['canSort', 'canRecord', 'canCheck', 'canManageCheckFiles', 'canUploadDataFiles'];

/**
 * Whether the permission is on. Before the permissions arrive, record and check count as on (the
 * backend's default), the rest as off, so tabs do not flicker for most users.
 */
export function hasPermission(permissions: Permissions | undefined, key: PermissionKey): boolean {
  if (!permissions) return key === 'canRecord' || key === 'canCheck';
  return permissions[key];
}
