import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { useMutation, usePaginatedQuery } from 'convex/react';
import { api } from '@/convex/_generated/api';
import type { Doc } from '@/convex/_generated/dataModel';
import { Button } from '@/components/ui/button';
import { ChoiceSheet } from '@/components/ui/choice-sheet';
import { Feedback } from '@/components/ui/feedback';
import { QueryBoundary } from '@/components/ui/query-boundary';
import { ScreenFrame } from '@/components/ui/screen-frame';
import { Typography } from '@/components/ui/typography';
import { useAuthSession } from '@/lib/auth-session';
import { useNavigationPreview } from '@/lib/navigation-preview';
import { requestErrorMessage } from '@/lib/request-errors';
import { Card, FieldPair } from '@/components/ui/layout';
import { StatusBadge } from '@/components/ui/status-badge';
import { AnimatedIcon } from '@/components/ui/animated-icon';

const RETENTION_MS = 30 * 24 * 60 * 60 * 1000;
function back() {
  if (router.canGoBack()) router.back();
  else router.replace('/settings');
}
function PrivateTrash() {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(timer);
  }, []);
  const { results, status, loadMore } = usePaginatedQuery(
    api.trash.list,
    {},
    { initialNumItems: 5 },
  );
  const restore = useMutation(api.trash.restore);
  const remove = useMutation(api.trash.remove);
  const [selected, setSelected] = useState<Doc<'entries'> | null>(null);
  const [busy, setBusy] = useState(false);
  const locked = useRef(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  async function perform(entry: Doc<'entries'>, permanent: boolean) {
    if (locked.current) return;
    locked.current = true;
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      await (permanent ? remove : restore)({
        entryId: entry._id,
        expectedRevision: entry.revision,
      });
      setSelected(null);
      setMessage(
        permanent
          ? 'Permanent deletion started. This entry cannot be restored.'
          : 'Entry restored. Find it in History.',
      );
    } catch (cause) {
      setError(requestErrorMessage(cause));
    } finally {
      locked.current = false;
      setBusy(false);
    }
  }
  return (
    <ScreenFrame title="Trash" onBack={back}>
      <Card className="flex-row items-center border-0 bg-warning/15">
        <View className="h-10 w-10 items-center justify-center rounded-full bg-surface">
          <AnimatedIcon name="clock" />
        </View>
        <Typography className="flex-1">
          Deleted entries and their images stay here for 30 days. Restoring
          keeps the original company and project.
        </Typography>
      </Card>
      {!!results.length && (
        <Typography variant="title">
          {results.length}
          {status !== 'Exhausted' ? '+' : ''}{' '}
          {results.length === 1 ? 'entry' : 'entries'}
        </Typography>
      )}
      {status === 'LoadingFirstPage' && (
        <Feedback loading message="Loading Trash…" />
      )}
      {status !== 'LoadingFirstPage' && !results.length && (
        <Feedback message="Trash is empty." />
      )}
      {message && <Feedback message={message} />}
      {error && !selected && <Feedback error message={error} />}
      <View className="gap-3">
        {results.map((entry) => {
          const daysLeft = Math.max(
            0,
            Math.ceil(
              ((entry.deletedAt ?? 0) + RETENTION_MS - now) /
                (24 * 60 * 60 * 1000),
            ),
          );
          const expired =
            !!entry.purgeRequested ||
            (entry.deletedAt ?? 0) + RETENTION_MS <= now;
          return (
            <Card key={entry._id} className="gap-3">
              <View className="flex-row flex-wrap items-center justify-between gap-2">
                <Typography variant="lead" className="shrink">
                  {entry.task || 'Untitled draft'}
                </Typography>
                <StatusBadge
                  label={
                    expired
                      ? 'Retention ended'
                      : `${daysLeft} ${daysLeft === 1 ? 'day' : 'days'} left`
                  }
                  tone={expired || daysLeft <= 3 ? 'danger' : 'neutral'}
                />
              </View>
              <Typography variant="caption" className="text-muted">
                Deleted {new Date(entry.deletedAt!).toLocaleDateString()} ·{' '}
                {entry.status === 'draft' ? 'Draft' : 'Completed'}
              </Typography>
              <FieldPair
                first={
                  <Button
                    title="Restore"
                    className="w-full"
                    icon="rotate-ccw"
                    disabled={busy || expired}
                    onPress={() => void perform(entry, false)}
                  />
                }
                second={
                  <Button
                    title="Delete permanently"
                    className="w-full"
                    icon="trash-2"
                    variant="danger-soft"
                    disabled={busy || !!entry.purgeRequested}
                    onPress={() => {
                      setError(null);
                      setSelected(entry);
                    }}
                  />
                }
              />
            </Card>
          );
        })}
      </View>
      {!!results.length && (
        <Typography variant="caption">
          You’ll be asked to confirm before anything is deleted forever.
        </Typography>
      )}
      {status === 'CanLoadMore' && (
        <Button
          title="Load more"
          variant="secondary"
          onPress={() => loadMore(3)}
        />
      )}
      {status === 'LoadingMore' && <Feedback loading message="Loading more…" />}
      {busy && <Feedback loading message="Updating Trash…" />}
      {selected && (
        <ChoiceSheet
          title="Delete permanently?"
          onClose={() => {
            if (!busy) setSelected(null);
          }}
        >
          <Typography>{selected.task || 'Untitled draft'}</Typography>
          <Typography>This entry and its images cannot be restored.</Typography>
          {error && <Feedback error message={error} />}
          <Button
            title="Cancel"
            variant="secondary"
            disabled={busy}
            onPress={() => setSelected(null)}
          />
          <Button
            title="Delete permanently"
            icon="trash-2"
            loading={busy}
            onPress={() => void perform(selected, true)}
          />
        </ChoiceSheet>
      )}
    </ScreenFrame>
  );
}
export function TrashScreen() {
  const { isAuthenticated } = useAuthSession();
  const { isPreview } = useNavigationPreview();
  return (
    <QueryBoundary title="Trash" onBack={back}>
      {isAuthenticated && !isPreview ? (
        <PrivateTrash />
      ) : (
        <ScreenFrame title="Trash" onBack={back}>
          <Feedback message="Sign in to view Trash." />
        </ScreenFrame>
      )}
    </QueryBoundary>
  );
}
