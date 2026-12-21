// The recording page (contract 6), one long page as in the first app: recording and typing plates on top,
// then "سجلات الرصد والميدان", the recordings and the archive of their plates. The whole page is one list, so
// hundreds of recordings stay light.
import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useRef, useState } from 'react';
import { FlatList, View, type FlatListInstance } from 'react-native';

import { AvoidKeyboard, Choices, EmptyState, ErrorState, Icon, LoadingState, AppText, ThemedRefreshControl } from '@/components/ui';
import { useTheme } from '@/theme';

import { ArchiveTab, useArchive } from './ArchiveTab';
import { recordingUploads, type RecordingUploads } from './pending';
import { refreshRecordings } from './queries';
import type { RecorderDeps } from './recorder';
import { PendingRecordings } from './RecordingCards';
import { RecordingDesk } from './RecordingDesk';
import { AppendSheet, DetailsSheet, EditPlaceSheet } from './RecordingSheets';
import { useRecorderStore } from './store';
import { RecordingCard, useVoiceRecordings, VoiceTools, type RecordingSheet } from './VoiceRecordings';

type Tab = 'voice' | 'archive';

export function RecordingPanel({ deps, uploads = recordingUploads }: { deps?: RecorderDeps; uploads?: RecordingUploads }) {
  const { spacing } = useTheme();
  const queryClient = useQueryClient();
  const list = useRef<FlatListInstance>(null);
  const [tab, setTab] = useState<Tab>('voice');
  const [sheet, setSheet] = useState<RecordingSheet | null>(null);
  const [pulling, setPulling] = useState(false);
  const voice = useVoiceRecordings();
  const archiveCount = useArchive(1).data?.items.totalCount;
  const savedId = useRecorderStore((s) => s.savedId);

  const scrollTo = useCallback((y: number) => list.current?.scrollToOffset({ offset: y, animated: true }), []);
  const onInserted = useCallback(() => {
    void refreshRecordings(queryClient);
    setTab('archive');
  }, [queryClient]);
  const pull = () => {
    setPulling(true);
    void refreshRecordings(queryClient).finally(() => setPulling(false));
  };
  const close = () => setSheet(null);

  const { query } = voice;
  const nothing = query.isPending ? (
    <LoadingState label="جارٍ تجهيز جلسات التسجيل" />
  ) : query.isError ? (
    <ErrorState message={query.error.message} onRetry={() => void query.refetch()} />
  ) : voice.all.length ? (
    <EmptyState icon="magnify-close" title="لا توجد نتائج" hint="غيّر البحث أو الفلتر." />
  ) : (
    <EmptyState icon="microphone-outline" title="لا توجد تسجيلات صوتية بعد" hint="اضغط زر التسجيل بالأعلى لبدء أول جولة رصد ميدانية بالصوت." />
  );

  return (
    <AvoidKeyboard>
      <FlatList
        ref={list}
        data={tab === 'voice' ? voice.shown : []}
        keyExtractor={(r) => r.id}
        renderItem={({ item }) => <RecordingCard recording={item} voice={voice} onSheet={setSheet} />}
        // The desk above holds text fields and the recorder: it is never taken off the screen.
        removeClippedSubviews={false}
        initialNumToRender={4}
        windowSize={7}
        keyboardShouldPersistTaps="handled"
        refreshControl={<ThemedRefreshControl refreshing={pulling} onRefresh={pull} />}
        contentContainerStyle={{ gap: spacing.md, padding: spacing.lg, paddingBottom: spacing.xl }}
        ListHeaderComponent={
          <View style={{ gap: spacing.md }}>
            <RecordingDesk deps={deps} uploads={uploads} scrollTo={scrollTo} onInserted={onInserted} />
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginTop: spacing.sm }}>
              <Icon name="archive-outline" size={22} color="primary" />
              <AppText variant="title" weight="bold" accessibilityRole="header">
                سجلات الرصد والميدان
              </AppText>
            </View>
            <Choices<Tab>
              role="tab"
              options={[
                ['voice', 'التسجيلات الصوتية', 'microphone', voice.all.length],
                ['archive', 'تفريغ اللوحات', 'format-list-checks', archiveCount],
              ]}
              value={tab}
              onChange={setTab}
            />
            {tab === 'voice' ? (
              <>
                <PendingRecordings uploads={uploads} hide={savedId} />
                <VoiceTools voice={voice} />
              </>
            ) : (
              <ArchiveTab />
            )}
          </View>
        }
        ListEmptyComponent={tab === 'voice' ? nothing : undefined}
      />
      {sheet?.kind === 'details' ? (
        <DetailsSheet
          recording={sheet.recording}
          uploads={uploads}
          onClose={close}
          onEdit={() => setSheet({ kind: 'edit', recording: sheet.recording })}
          onAppend={() => setSheet({ kind: 'append', recording: sheet.recording })}
          onDelete={() => void voice.remove(sheet.recording)}
        />
      ) : null}
      {sheet?.kind === 'edit' ? <EditPlaceSheet recording={sheet.recording} onClose={close} /> : null}
      {sheet?.kind === 'append' ? <AppendSheet recording={sheet.recording} onClose={close} /> : null}
    </AvoidKeyboard>
  );
}
