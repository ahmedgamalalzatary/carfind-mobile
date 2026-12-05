// The shell of each role (contract 4): bottom tabs and the side menu.
import type { Permissions, Role } from '@/features/auth/types';

import { hasPermission, type PermissionKey } from '../account/permissions';

export type IconName =
  | 'filter-variant'
  | 'microphone'
  | 'car-search'
  | 'map-marker-radius'
  | 'account-circle'
  | 'account-group'
  | 'account-tie'
  | 'account-multiple'
  | 'sitemap'
  | 'lock-reset'
  | 'certificate'
  | 'book-open-variant'
  | 'cog'
  | 'logout'
  | 'map-marker-multiple'
  | 'alert-decagram'
  | 'information'
  | 'card-account-details';

export type TabSpec = { name: string; title: string; icon: IconName; needs?: PermissionKey; visible: boolean };

type TabDef = Omit<TabSpec, 'visible'>;

const WORK_TABS: TabDef[] = [
  { name: 'sorting', title: 'الفرز والإحالة', icon: 'filter-variant' },
  { name: 'recording', title: 'التسجيل', icon: 'microphone', needs: 'canRecord' },
  { name: 'check', title: 'التشييك', icon: 'car-search', needs: 'canCheck' },
  { name: 'maps', title: 'الخرائط', icon: 'map-marker-radius' },
];

const TABS: Record<Role, TabDef[]> = {
  User: [...WORK_TABS, { name: 'profile', title: 'الملف الشخصي', icon: 'account-circle' }],
  Admin: [...WORK_TABS, { name: 'team', title: 'الفريق', icon: 'account-group' }],
  SuperAdmin: [
    { name: 'groups', title: 'المجموعات', icon: 'sitemap' },
    { name: 'admins', title: 'المشرفون', icon: 'account-tie' },
    { name: 'users', title: 'المستخدمون', icon: 'account-multiple' },
    { name: 'recording', title: 'التسجيل', icon: 'microphone' },
    { name: 'check', title: 'التشييك', icon: 'car-search' },
  ],
};

/** The role's tabs; a tab whose permission is off stays defined but hidden. */
export function tabsFor(role: Role, permissions: Permissions | undefined): TabSpec[] {
  return TABS[role].map((tab) => ({
    ...tab,
    // The super admin can always record and check (contract 2).
    visible: role === 'SuperAdmin' || !tab.needs || hasPermission(permissions, tab.needs),
  }));
}

export type DrawerItem = { key: string; label: string; icon: IconName; href?: string; action?: 'logout' };

const COMMON_TOP: DrawerItem[] = [
  { key: 'profile', label: 'الملف الشخصي', icon: 'account-circle', href: '/profile' },
  { key: 'change-password', label: 'تغيير كلمة المرور', icon: 'lock-reset', href: '/change-password' },
];
const COMMON_BOTTOM: DrawerItem[] = [
  { key: 'guidelines', label: 'الإرشادات', icon: 'book-open-variant', href: '/guidelines' },
  { key: 'settings', label: 'الإعدادات', icon: 'cog', href: '/settings' },
  { key: 'logout', label: 'تسجيل الخروج', icon: 'logout', action: 'logout' },
];
const CERTIFICATES: DrawerItem = { key: 'certificates', label: 'شهادات التأجير', icon: 'certificate', href: '/certificates' };

/** The side menu of each role (contract 4). */
export function drawerItemsFor(role: Role): DrawerItem[] {
  if (role === 'Admin') {
    return [
      ...COMMON_TOP,
      CERTIFICATES,
      { key: 'team', label: 'أعضاء الفريق', icon: 'account-group', href: '/admin/team' },
      { key: 'member-locations', label: 'مواقع الأعضاء', icon: 'map-marker-multiple', href: '/member-locations' },
      { key: 'matched-plates', label: 'اللوحات المطابقة للمجموعة', icon: 'alert-decagram', href: '/matched-plates' },
      { key: 'overview', label: 'المشرف والمجموعة', icon: 'information', href: '/admin-overview' },
      ...COMMON_BOTTOM,
    ];
  }
  if (role === 'SuperAdmin') {
    return [
      ...COMMON_TOP,
      { key: 'account', label: 'النظام والحساب', icon: 'card-account-details', href: '/account' },
      { ...CERTIFICATES, label: 'الشهادات ومزامنة Drive' },
      ...COMMON_BOTTOM,
    ];
  }
  return [...COMMON_TOP, CERTIFICATES, ...COMMON_BOTTOM];
}
