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
      <Typography className="text-muted">
        Deleted entries are kept for 30 days. Restoring keeps their original
        company and project.
      </Typography>
      {status === 'LoadingFirstPage' && (
        <Feedback loading message="Loading Trash…" />
      )}
      {status !== 'LoadingFirstPage' && !results.length && (
        <Feedback message="Trash is empty." />
      )}
      {message && <Feedback message={message} />}
      {error && !selected && <Feedback error message={error} />}
      {results.map((entry) => {
        const expired =
          !!entry.purgeRequested ||
          (entry.deletedAt ?? 0) + RETENTION_MS <= now;
        return (
          <View key={entry._id} className="gap-2 border-t border-border pt-4">
            <Typography variant="lead">
              {entry.task || 'Untitled draft'}
            </Typography>
            <Typography variant="caption" className="text-muted">
              Deleted {new Date(entry.deletedAt!).toLocaleDateString()} ·{' '}
              {entry.status === 'draft' ? 'Draft' : 'Completed'}
            </Typography>
            <Typography variant="caption" className="text-muted">
              {expired
                ? 'Retention ended; awaiting cleanup.'
                : `Available until ${new Date(entry.deletedAt! + RETENTION_MS).toLocaleDateString()}`}
            </Typography>
            <View className="flex-row flex-wrap gap-3">
              <Button
                title="Restore"
                disabled={busy || expired}
                onPress={() => void perform(entry, false)}
              />
              <Button
                title="Delete permanently"
                icon="trash-2"
                variant="secondary"
                disabled={busy || !!entry.purgeRequested}
                onPress={() => {
                  setError(null);
                  setSelected(entry);
                }}
              />
            </View>
          </View>
        );
      })}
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
