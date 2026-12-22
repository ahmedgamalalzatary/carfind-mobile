// The shell of each role (contract 4): bottom tabs and the side menu, as in the first app.
import type { IconName } from '@/components/ui';
import type { Permissions, Role } from '@/features/auth/types';

import { hasPermission, type PermissionKey } from '../account/permissions';
import type { AccountPopup } from '../account/popups';

export type TabSpec = {
  name: string;
  /** The short name on the bar. */
  title: string;
  /** The longer title in the header. */
  heading: string;
  icon: IconName;
  /** The filled icon of the chosen tab. */
  activeIcon: IconName;
  needs?: PermissionKey;
  /**
   * Opened from the side menu, with a back button and no bar. It stays a tab, so the page is kept
   * alive: a recording or a live check goes on when the user looks at another page.
   */
  inMenu?: boolean;
  /** On the bar. */
  visible: boolean;
};

type TabDef = Omit<TabSpec, 'visible'>;

const RECORDING: TabDef = {
  name: 'recording',
  title: 'التسجيل',
  heading: 'جلسات التسجيل والرصد الميداني',
  icon: 'microphone-outline',
  activeIcon: 'microphone',
  needs: 'canRecord',
};
const CHECK: TabDef = {
  name: 'check',
  title: 'التشييك',
  heading: 'التشييك المباشر',
  icon: 'text-box-check-outline',
  activeIcon: 'text-box-check',
  needs: 'canCheck',
};

const WORK_TABS: TabDef[] = [
  { name: 'sorting', title: 'الفرز والإحالة', heading: 'الفرز والإحالة التمويلية', icon: 'layers-outline', activeIcon: 'layers' },
  RECORDING,
  CHECK,
  { name: 'maps', title: 'الخرائط', heading: 'الخرائط', icon: 'map-outline', activeIcon: 'map' },
];

const TABS: Record<Role, TabDef[]> = {
  User: WORK_TABS,
  Admin: [
    ...WORK_TABS,
    { name: 'team', title: 'الفريق', heading: 'إدارة أعضاء الفريق', icon: 'account-group-outline', activeIcon: 'account-group', inMenu: true },
  ],
  SuperAdmin: [
    { name: 'groups', title: 'المجموعات', heading: 'إدارة مجموعات العمل', icon: 'hub-outline', activeIcon: 'hub' },
    { name: 'admins', title: 'المشرفين', heading: 'إدارة مشرفي المجموعات', icon: 'shield-outline', activeIcon: 'shield' },
    { name: 'users', title: 'الباحثين', heading: 'إدارة الباحثين والمستخدمين', icon: 'account-group-outline', activeIcon: 'account-group' },
    { name: 'system', title: 'النظام والحساب', heading: 'نظرة عامة على النظام', icon: 'view-dashboard-outline', activeIcon: 'view-dashboard' },
    { ...RECORDING, inMenu: true },
    { ...CHECK, inMenu: true },
  ],
};

/** The role's tabs; one from the side menu, or without its permission, stays defined but off the bar. */
export function tabsFor(role: Role, permissions: Permissions | undefined): TabSpec[] {
  return TABS[role].map((tab) => ({
    ...tab,
    // The super admin can always record and check (contract 2).
    visible: !tab.inMenu && (role === 'SuperAdmin' || !tab.needs || hasPermission(permissions, tab.needs)),
  }));
}

/** Opens a page, or a popup over the page the user is on. */
export type DrawerItem = { key: string; label: string; about: string; icon: IconName; badge?: string } & ({ href: string } | { popup: AccountPopup });
export type DrawerSection = { title: string; items: DrawerItem[] };

const PASSWORD: DrawerItem = {
  key: 'change-password',
  label: 'تغيير كلمة المرور',
  about: 'تحديث وتأمين كلمة مرور حسابك',
  icon: 'lock-reset',
  popup: 'password',
};

const profile = (label: string, about: string): DrawerItem => ({ key: 'profile', label, about, icon: 'account-outline', href: '/profile' });

const PREFERENCES: DrawerSection = {
  title: 'التفضيلات والإعدادات',
  items: [
    { key: 'guidelines', label: 'دليل استخدام المنظومة', about: 'إرشادات للباحث والمشرف والإدارة', icon: 'book-open-variant', href: '/guidelines' },
    { key: 'settings', label: 'إعدادات التطبيق', about: 'المظهر والتنبيهات ومعلومات النظام', icon: 'cog', popup: 'settings' },
  ],
};

const SECTIONS: Record<Role, DrawerSection[]> = {
  User: [{ title: 'الحساب والملف الشخصي', items: [profile('الملف الشخصي والحساب', 'بياناتك وصلاحياتك وسجل الرصد'), PASSWORD] }, PREFERENCES],
  Admin: [
    {
      title: 'إدارة الفريق الميداني',
      items: [
        { key: 'team', label: 'إدارة أعضاء الفريق', about: 'الباحثون وصلاحياتهم وبياناتهم', icon: 'account-group', badge: 'المشرف', href: '/admin/team' },
        { key: 'member-locations', label: 'مكان الأعضاء على الخريطة', about: 'طلب مواقع الباحثين لحظياً', icon: 'map-marker-radius', badge: 'موقع آني', href: '/member-locations' },
        { key: 'matched-plates', label: 'اللوحات المطابقة للمجموعة', about: 'مطابقات الأرشيف والتشييك', icon: 'text-box-check', badge: 'شامل', href: '/matched-plates' },
      ],
    },
    {
      title: 'لوحة المشرف والمجموعة',
      items: [
        { key: 'overview', label: 'بيانات المشرف والمجموعة', about: 'المجموعة وما يسمح به حسابك', icon: 'shield', href: '/admin-overview' },
        profile('الملف الشخصي للحساب', 'بياناتك وصلاحياتك وسجل الرصد'),
        PASSWORD,
      ],
    },
    PREFERENCES,
  ],
  SuperAdmin: [
    { title: 'الحساب والملف الشخصي', items: [profile('الملف الشخصي للحساب', 'بيانات الحساب الإداري والصلاحيات'), PASSWORD] },
    {
      title: 'الإشعارات والتواصل',
      items: [{ key: 'broadcast', label: 'إرسال إشعار عام للجميع', about: 'رسالة فورية لكل مستخدمي التطبيق', icon: 'bullhorn', popup: 'broadcast' }],
    },
    {
      title: 'العمل الميداني',
      items: [
        { key: 'recording', label: 'التسجيل', about: 'جلسات التسجيل والرصد الميداني', icon: 'microphone', href: '/super-admin/recording' },
        { key: 'check', label: 'التشييك', about: 'التشييك المباشر واليدوي', icon: 'text-box-check', href: '/super-admin/check' },
      ],
    },
    PREFERENCES,
  ],
};

/** The side menu of each role (contract 4). Sign out sits apart, at the foot of the menu. */
export const drawerSectionsFor = (role: Role): DrawerSection[] => SECTIONS[role];
