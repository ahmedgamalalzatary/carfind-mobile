// What each permission allows, and what the user is told when it is off (contract 2). The backend
// enforces them; the app hides what it can and explains the rest.
import type { Permissions } from '@/features/auth/types';

export type PermissionKey = 'canManageCheckFiles' | 'canUploadDataFiles' | 'canSort' | 'canRecord' | 'canCheck';

type PermissionInfo = {
  label: string;
  explains: string;
  denied: string;
  /** On the profile: its full name, and what the user can or cannot do. */
  name: string;
  on: string;
  off: string;
  /** Instead of "not enabled", when something still works without it. */
  offState?: string;
};

export const PERMISSION_INFO: Record<PermissionKey, PermissionInfo> = {
  canSort: {
    label: 'الفرز',
    explains: 'مطابقة قوائم الإحالة مع ملفات البيانات.',
    denied: 'صلاحية الفرز غير مفعلة لحسابك (CanSort). تواصل مع المشرف لتفعيلها.',
    name: 'صلاحية الفرز والمطابقة',
    on: 'مصرح لك بفرز ملف إحالة أو لوحات ملصوقة أو ملف التشييك على ملفات البيانات المسموحة لك.',
    off: 'تشغيل الفرز مقفل لحسابك؛ يمكنك استعراض عمليات الفرز السابقة فقط.',
  },
  canRecord: {
    label: 'التسجيل',
    explains: 'تسجيل اللوحات صوتياً ورفعها للتفريغ.',
    denied: 'التسجيل غير مفعّل لحسابك. تواصل مع المشرف لتفعيله.',
    name: 'التسجيل الصوتي الميداني',
    on: 'مصرح لك بإنشاء جلسات التسجيل الصوتي وتفريغها.',
    off: 'التسجيل الصوتي متوقف لحسابك من قبل الإدارة.',
  },
  canCheck: {
    label: 'التشييك',
    explains: 'التشييك المباشر بالصوت والتشييك اليدوي.',
    denied: 'التشييك غير مفعّل لحسابك. تواصل مع المشرف لتفعيله.',
    name: 'التشييك والفحص الميداني',
    on: 'مصرح لك بالتشييك المباشر والتشييك اليدوي.',
    off: 'التشييك المباشر واليدوي متوقف لحسابك من قبل الإدارة.',
  },
  canManageCheckFiles: {
    label: 'إدارة ملفات التشييك',
    explains: 'رفع ملفات البنوك وحذفها وتصديرها وتحديد المرجع النشط.',
    denied: 'إدارة ملفات التشييك غير مفعّلة لحسابك (ManageCheckFiles). تواصل مع المشرف لتفعيلها.',
    name: 'إضافة وحذف ملف تشييك',
    on: 'مصرح لك برفع ملفات التشييك وحذفها وتصديرها.',
    off: 'يمكنك استخدام ملف التشييك النشط في المطابقة، دون رفع ملفات أو حذفها.',
    offState: 'مطالعة فقط',
  },
  canUploadDataFiles: {
    label: 'رفع ملفات البيانات',
    explains: 'رفع ملفات البيانات، وحذف وتنزيل والإضافة إلى ما رفعته أنت.',
    denied: 'رفع ملفات البيانات غير مفعّل لحسابك (UploadDataFiles). تواصل مع المشرف لتفعيله.',
    name: 'رفع ملفات البيانات والعمليات عليها',
    on: 'مصرح لك برفع ملفات البيانات، مع الحذف والتنزيل والإضافة على الملفات التي رفعتها أنت.',
    off: 'ملفات البيانات يديرها المشرف، ولا يمكنك رفع أي ملف أو تعديله.',
  },
};

export const PERMISSION_ORDER: PermissionKey[] = ['canSort', 'canManageCheckFiles', 'canUploadDataFiles', 'canRecord', 'canCheck'];

/**
 * Whether the permission is on. Before the permissions arrive, record and check count as on (the
 * backend's default), the rest as off, so tabs do not flicker for most users.
 */
export function hasPermission(permissions: Permissions | undefined, key: PermissionKey): boolean {
  if (!permissions) return key === 'canRecord' || key === 'canCheck';
  return permissions[key];
}
