// Every area of the shells, as placeholders until its phase (docs/phases.md). Areas behind a
// permission explain themselves when it is off.
import { PermissionGate } from '@/features/account/PermissionGate';

import { ComingSoon } from './ComingSoon';

export const SortingArea = () => (
  <ComingSoon title="الفرز والإحالة" phase={8} about="ارفع قائمة إحالة وطابقها مع ملفات البيانات لتعرف أين شوهدت السيارات." />
);

export const RecordingArea = () => (
  <PermissionGate needs="canRecord">
    <ComingSoon title="التسجيل" phase={6} about="سجّل اللوحات بصوتك حتى 5 دقائق، ثم ارفع التسجيل للتفريغ." />
  </PermissionGate>
);

export const CheckArea = () => (
  <PermissionGate needs="canCheck">
    <ComingSoon title="التشييك" phase={4} about="انطق اللوحات أثناء القيادة لتعرف فوراً إن كانت مطلوبة، أو افحص لوحة يدوياً." />
  </PermissionGate>
);

export const MapsArea = () => <ComingSoon title="الخرائط" phase={10} about="أماكن اللوحات المطابقة على الخريطة." />;

export const TeamArea = () => (
  <ComingSoon title="الفريق" phase={12} about="أعضاء مجموعتك وصلاحياتهم وأجهزتهم واللوحات المطابقة." />
);

export const GroupsArea = () => <ComingSoon title="المجموعات" phase={13} about="إنشاء المجموعات وتعيين مشرفيها وحدود البيانات." />;
export const AdminsArea = () => <ComingSoon title="المشرفون" phase={13} about="حسابات المشرفين واشتراكاتهم وميزاتهم." />;
export const UsersArea = () => <ComingSoon title="المستخدمون" phase={13} about="حسابات الباحثين الميدانيين وصلاحياتهم ومجموعاتهم." />;

export const PAGES = {
  certificates: { title: 'شهادات التأجير', phase: 11, about: 'شهادات التأجير المستخرجة من Drive، مجمّعة في دفعات.' },
  guidelines: { title: 'الإرشادات', phase: 14, about: 'شرح خطوة بخطوة لكل ميزة في التطبيق.' },
  settings: { title: 'الإعدادات', phase: 14, about: 'المظهر، تجربة التنبيهات، الإشعارات وحالة الـ GPS.' },
  account: { title: 'النظام والحساب', phase: 13, about: 'أرقام النظام وحسابك.' },
  'member-locations': { title: 'مواقع الأعضاء', phase: 12, about: 'اطلب مواقع أعضاء فريقك في لحظة واحدة وشاهدها على الخريطة.' },
  'matched-plates': { title: 'اللوحات المطابقة للمجموعة', phase: 12, about: 'كل لوحة مطلوبة وجدها فريقك، مع مكانها ووقتها.' },
  'admin-overview': { title: 'المشرف والمجموعة', phase: 12, about: 'بياناتك ومجموعتك وعدد الأعضاء وحدود صلاحياتك.' },
} as const;

export type PageKey = keyof typeof PAGES;

export function PlaceholderPage({ page }: { page: PageKey }) {
  return <ComingSoon {...PAGES[page]} />;
}
