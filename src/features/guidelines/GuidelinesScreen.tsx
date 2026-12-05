// Guidelines (contract 12): searchable help, filtered by audience (the user's own at first), each
// topic opening to its steps, tip and warning; open or close them all.
import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import { AppText, Banner, Button, Card, Choices, EmptyState, SearchBox } from '@/components/ui';
import type { Role } from '@/features/auth/types';
import { useSession } from '@/stores/session';
import { useTheme } from '@/theme';

import { AUDIENCE_LABELS, filterGuides, GUIDES, HELP_FOOTER, type Guide } from './content';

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
      <Choices
        role="radio"
        options={[['all', 'الكل'], ...(Object.entries(AUDIENCE_LABELS) as [Role, string][])]}
        value={audience}
        onChange={setAudience}
      />
      <View style={{ flexDirection: 'row', gap: spacing.sm }}>
        <Button label="فتح الكل" size="sm" variant="secondary" onPress={() => setOpen(shown.map((g) => g.id))} />
        <Button label="إغلاق الكل" size="sm" variant="ghost" onPress={() => setOpen([])} />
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
  const { spacing } = useTheme();
  return (
    <Card>
      <Pressable accessibilityRole="button" accessibilityLabel={g.title} accessibilityState={{ expanded: open }} onPress={onToggle}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing.sm }}>
          <AppText weight="bold" style={{ flexShrink: 1 }}>
            {g.title}
          </AppText>
          <AppText color="primary">{open ? '−' : '+'}</AppText>
        </View>
        {showAudience ? (
          <AppText variant="caption" color="textMuted">
            {AUDIENCE_LABELS[g.audience]}
          </AppText>
        ) : null}
      </Pressable>
      {open ? (
        <View style={{ gap: spacing.xs }}>
          {g.steps.map((step, i) => (
            <AppText key={i}>{`${i + 1}. ${step}`}</AppText>
          ))}
          {g.tip ? <Banner tone="info" message={`نصيحة: ${g.tip}`} /> : null}
          {g.warning ? <Banner tone="warning" message={`تنبيه: ${g.warning}`} /> : null}
        </View>
      ) : null}
    </Card>
  );
}
