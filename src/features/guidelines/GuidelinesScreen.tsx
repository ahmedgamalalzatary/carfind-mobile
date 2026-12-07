// Guidelines (contract 12): searchable help, filtered by audience (the user's own at first), each
// topic opening to its steps, tip and warning; open or close them all.
import { useState } from 'react';
import { ScrollView, View } from 'react-native';

import { AppText, Banner, Button, CollapsibleCard, EmptyState, FilterChips, ListHeading, SearchBox, type IconName } from '@/components/ui';
import type { Role } from '@/features/auth/types';
import { useSession } from '@/stores/session';
import { useTheme, type Tone } from '@/theme';

import { AUDIENCE_LABELS, filterGuides, GUIDES, HELP_FOOTER, type Guide } from './content';

const AUDIENCE_TONES: Record<Role, Tone> = { User: 'primary', Admin: 'teal', SuperAdmin: 'violet' };

const TOPIC_ICONS: Record<string, IconName> = {
  recording: 'microphone-outline',
  'live-check': 'access-point',
  'wanted-alerts': 'alert-octagon-outline',
  battery: 'battery-heart-variant',
  subscription: 'calendar-clock',
  'weak-internet': 'wifi-strength-1-alert',
  members: 'account-group-outline',
  'member-locations': 'map-marker-account-outline',
  'data-file-permissions': 'folder-account-outline',
  'group-matches': 'alert-decagram-outline',
  'reset-device': 'cellphone-remove',
  'users-admins': 'account-multiple-outline',
  subscriptions: 'calendar-clock',
  groups: 'sitemap-outline',
  files: 'database-outline',
  push: 'bell-ring-outline',
};

export function GuidelinesScreen() {
  const { spacing } = useTheme();
  const role = useSession((s) => s.session?.user.role);
  const [audience, setAudience] = useState<Role | 'all'>(role ?? 'all');
  const [search, setSearch] = useState('');
  const [open, setOpen] = useState<string[]>([]);
  const shown = filterGuides(GUIDES, audience, search);
  const toggle = (id: string) => setOpen((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]));

  return (
    <ScrollView contentContainerStyle={{ padding: spacing.lg, gap: spacing.md }} keyboardShouldPersistTaps="handled">
      <SearchBox placeholder="ابحث في الإرشادات" onSearch={setSearch} delayMs={200} />
      <FilterChips<Role | 'all'>
        role="radio"
        options={[{ value: 'all', label: 'الكل' }, ...(Object.entries(AUDIENCE_LABELS) as [Role, string][]).map(([value, label]) => ({ value, label }))]}
        value={audience}
        onChange={setAudience}
      />
      <ListHeading title={`قائمة الإرشادات (${shown.length})`} />
      <View style={{ flexDirection: 'row', gap: spacing.sm }}>
        <Button label="فتح الكل" icon="unfold-more-horizontal" size="sm" variant="secondary" onPress={() => setOpen(shown.map((g) => g.id))} />
        <Button label="إغلاق الكل" icon="unfold-less-horizontal" size="sm" variant="ghost" onPress={() => setOpen([])} />
      </View>
      {shown.length ? (
        shown.map((g) => <GuideCard key={g.id} guide={g} open={open.includes(g.id)} onToggle={() => toggle(g.id)} showAudience={audience === 'all'} />)
      ) : (
        <EmptyState title="لا توجد نتائج" hint="جرّب كلمة أخرى أو اختر «الكل»." />
      )}
      <AppText color="textMuted" style={{ textAlign: 'center' }}>
        {HELP_FOOTER}
      </AppText>
    </ScrollView>
  );
}

function GuideCard({ guide: g, open, onToggle, showAudience }: { guide: Guide; open: boolean; onToggle: () => void; showAudience: boolean }) {
  const { colors, spacing } = useTheme();
  return (
    <CollapsibleCard
      title={g.title}
      subtitle={showAudience ? AUDIENCE_LABELS[g.audience] : undefined}
      icon={TOPIC_ICONS[g.id] ?? 'book-open-variant'}
      tone={AUDIENCE_TONES[g.audience]}
      open={open}
      onToggle={onToggle}
    >
      {g.steps.map((step, i) => (
        <View key={i} style={{ flexDirection: 'row', gap: spacing.sm }}>
          <View style={{ width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primarySoft }}>
            <AppText variant="caption" weight="bold" color="primary">
              {String(i + 1)}
            </AppText>
          </View>
          <AppText style={{ flex: 1 }}>{step}</AppText>
        </View>
      ))}
      {g.tip ? <Banner tone="info" message={`نصيحة: ${g.tip}`} /> : null}
      {g.warning ? <Banner tone="warning" message={`تنبيه: ${g.warning}`} /> : null}
    </CollapsibleCard>
  );
}
