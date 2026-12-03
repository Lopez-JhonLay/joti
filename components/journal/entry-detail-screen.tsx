import { Evidence } from './evidence';
import { Image, View } from 'react-native';
import { router } from 'expo-router';
import { useMutation, useQuery } from 'convex/react';
import { useRef, useState } from 'react';
import { ChoiceSheet } from '@/components/ui/choice-sheet';
import { requestErrorMessage } from '@/lib/request-errors';
import { api } from '@/convex/_generated/api';
import type { Id } from '@/convex/_generated/dataModel';
import { useAuthSession } from '@/lib/auth-session';
import { useNavigationPreview } from '@/lib/navigation-preview';
import { Button } from '@/components/ui/button';
import { Feedback } from '@/components/ui/feedback';
import { QueryBoundary } from '@/components/ui/query-boundary';
import { ScreenFrame } from '@/components/ui/screen-frame';
import { Typography } from '@/components/ui/typography';
import { StatusBadge } from '@/components/ui/status-badge';
import { Card } from '@/components/ui/layout';

function back() {
  if (router.canGoBack()) router.back();
  else router.replace('/entries');
}
function PrivateDetail({
  entryId,
  completed,
}: {
  entryId: Id<'entries'>;
  completed?: boolean;
}) {
  const result = useQuery(api.entries.get, { entryId });
  const move = useMutation(api.trash.move);
  const [confirm, setConfirm] = useState(false);
  const [viewingDetail, setViewingDetail] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const locked = useRef(false);
  async function deleteEntry() {
    if (locked.current || !result) return;
    locked.current = true;
    setBusy(true);
    setError(null);
    try {
      await move({ entryId, expectedRevision: result.entry.revision });
      back();
    } catch (cause) {
      setError(requestErrorMessage(cause));
    } finally {
      locked.current = false;
      setBusy(false);
    }
  }
  if (result === undefined)
    return (
      <ScreenFrame title="Entry" onBack={back}>
        <Feedback loading message="Loading entry…" />
      </ScreenFrame>
    );
  if (!result)
    return (
      <ScreenFrame title="Entry" onBack={back}>
        <Feedback message="This entry is unavailable or in Trash." />
      </ScreenFrame>
    );
  const { entry, company, project } = result;
  if (completed && entry.status === 'completed' && !viewingDetail) {
    return (
      <ScreenFrame
        title="Entry completed"
        hideHeader
        onBack={back}
        footer={
          <View className="gap-3">
            <View className="flex-row gap-3">
              <Button
                title="View entry"
                className="min-h-[56px] flex-1"
                variant="secondary"
                onPress={() => setViewingDetail(true)}
              />
              <Button
                title="Add another"
                icon="plus"
                className="min-h-[56px] flex-1"
                onPress={() => router.replace('/add-entry')}
              />
            </View>
            <Button
              title="Back to Home"
              variant="ghost"
              className="w-full"
              onPress={() => router.dismissTo('/')}
            />
          </View>
        }
      >
        <View className="flex-1 items-center justify-center gap-5 py-8">
          <Image
            source={require('@/assets/mascot/joti-2d/joti-celebrate.png')}
            style={{ width: 240, height: 260 }}
            resizeMode="contain"
            accessible={false}
          />
          <Typography variant="heading" className="text-center">
            Another moment worth remembering.
          </Typography>
        </View>
        <Card className="gap-2">
          <Typography variant="caption" className="text-muted">
            {[entry.date, project.name].filter(Boolean).join(' · ')}
          </Typography>
          <Typography variant="title">{entry.task}</Typography>
          <View className="flex-row flex-wrap gap-2">
            <StatusBadge label="Completed" tone="success" />
            {entry.impactCategories.map((category) => (
              <StatusBadge
                key={category}
                label={category[0].toUpperCase() + category.slice(1)}
                tone="info"
              />
            ))}
          </View>
        </Card>
      </ScreenFrame>
    );
  }
  const sections = [
    ['What I did', entry.whatIDid],
    ['Who it helped', entry.whoItHelped],
    ['Company impact', entry.companyImpact],
    ['Notes and praise', entry.notesAndPraise],
  ];
  return (
    <ScreenFrame
      title="Entry"
      onBack={back}
      hero={
        <View className="gap-3">
          <Typography variant="label">
            {entry.date
              ? new Date(`${entry.date}T00:00:00`).toLocaleDateString(
                  undefined,
                  {
                    weekday: 'long',
                    day: 'numeric',
                    month: 'long',
                    year: 'numeric',
                  },
                )
              : 'Date not set'}
          </Typography>
          <Typography variant="heading" accessibilityRole="header">
            {entry.task || 'Untitled draft'}
          </Typography>
          <Typography>
            {company.name} · {project.name}
            {project.status === 'archived' ? ' (archived)' : ''}
          </Typography>
        </View>
      }
      footer={
        <View className="flex-row flex-wrap gap-3">
          <Button
            title="Delete entry"
            icon="trash-2"
            iconOnly
            variant="danger-soft"
            onPress={() => setConfirm(true)}
          />
          <Button
            title={entry.status === 'draft' ? 'Resume draft' : 'Edit entry'}
            icon="pencil"
            className="min-h-[56px] grow"
            onPress={() => router.push(`/entry/${entryId}/edit`)}
          />
        </View>
      }
    >
      <View className="flex-row flex-wrap gap-2">
        <StatusBadge
          label={entry.status === 'draft' ? 'Draft' : 'Completed'}
          accessibilityLabel={`Entry status: ${entry.status === 'draft' ? 'Draft' : 'Completed'}`}
          tone={entry.status === 'completed' ? 'success' : 'neutral'}
        />
        {entry.impactCategories.map((category) => (
          <StatusBadge
            key={category}
            label={category[0].toUpperCase() + category.slice(1)}
            tone="info"
          />
        ))}
      </View>
      {sections.map(([label, value]) => (
        <View key={label} className="gap-2">
          <Typography variant="label" className="uppercase text-muted">
            {label}
          </Typography>
          {label === 'Company impact' || label === 'Notes and praise' ? (
            <Card
              className={`border-0 ${label === 'Notes and praise' ? 'bg-primary/10' : 'bg-background'}`}
            >
              <Typography>{value || 'Not recorded'}</Typography>
              {label === 'Company impact' && (
                <View className="flex-row flex-wrap items-center gap-2">
                  <StatusBadge
                    label={
                      entry.impactStatus === 'not_measurable'
                        ? 'Not measurable'
                        : entry.impactStatus === 'known'
                          ? 'Known'
                          : 'Pending'
                    }
                    tone={
                      entry.impactStatus === 'known' ? 'success' : 'neutral'
                    }
                  />
                  {!!entry.impactMetrics && (
                    <Typography className="font-semibold">
                      {entry.impactMetrics}
                    </Typography>
                  )}
                </View>
              )}
            </Card>
          ) : (
            <Typography>{value || 'Not recorded'}</Typography>
          )}
        </View>
      ))}
      <Evidence entryId={entryId} editable />
      {confirm && (
        <ChoiceSheet
          title="Move entry to Trash?"
          onClose={() => {
            if (!busy) setConfirm(false);
          }}
        >
          <Typography>
            You can restore this entry and its images from Trash for 30 days.
          </Typography>
          {error && <Feedback error message={error} />}
          <Button
            title="Cancel"
            variant="secondary"
            disabled={busy}
            onPress={() => setConfirm(false)}
          />
          <Button
            title="Move to Trash"
            icon="trash-2"
            loading={busy}
            onPress={() => void deleteEntry()}
          />
        </ChoiceSheet>
      )}
    </ScreenFrame>
  );
}
export function EntryDetailScreen(props: {
  entryId: Id<'entries'>;
  completed?: boolean;
}) {
  const { isAuthenticated } = useAuthSession();
  const { isPreview } = useNavigationPreview();
  return (
    <QueryBoundary title="Entry" onBack={back}>
      {isAuthenticated && !isPreview ? (
        <PrivateDetail {...props} />
      ) : (
        <ScreenFrame title="Entry" onBack={back}>
          <Feedback message="Sign in to view private entries." />
        </ScreenFrame>
      )}
    </QueryBoundary>
  );
}
