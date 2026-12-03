import { View } from 'react-native';
import { usePaginatedQuery } from 'convex/react';
import { api } from '@/convex/_generated/api';
import type { Id } from '@/convex/_generated/dataModel';
import { Button } from '@/components/ui/button';
import { Feedback } from '@/components/ui/feedback';
import { JournalRow } from './journal-row';
export function EntryList({
  draftsOnly = false,
  projectId,
  companyId,
}: {
  draftsOnly?: boolean;
  projectId?: Id<'projects'>;
  companyId?: Id<'companies'>;
}) {
  const { results, status, loadMore } = usePaginatedQuery(
    api.entries.list,
    { draftsOnly, projectId, companyId },
    { initialNumItems: 5 },
  );
  return (
    <View className="gap-3">
      {status === 'LoadingFirstPage' ? (
        <Feedback loading message="Loading entries…" />
      ) : results.length === 0 ? (
        <Feedback
          message={
            projectId
              ? 'No entries in this project yet.'
              : draftsOnly
                ? 'No unfinished drafts.'
                : 'Every little achievement counts. Add your first entry.'
          }
        />
      ) : (
        results.map((entry) => (
          <JournalRow key={entry._id} entry={entry} showContext={false} />
        ))
      )}
      {status === 'CanLoadMore' && (
        <Button
          title="Load More"
          className="w-full"
          variant="secondary"
          onPress={() => loadMore(3)}
        />
      )}
      {status === 'LoadingMore' && (
        <Feedback loading message="Loading more entries…" />
      )}
    </View>
  );
}
