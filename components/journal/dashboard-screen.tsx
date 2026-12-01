import { Image, View } from 'react-native';
import { router } from 'expo-router';
import { useQuery } from 'convex/react';
import { api } from '@/convex/_generated/api';
import { useAuthSession } from '@/lib/auth-session';
import { useNavigationPreview } from '@/lib/navigation-preview';
import { ScreenFrame } from '@/components/ui/screen-frame';
import { QueryBoundary } from '@/components/ui/query-boundary';
import { Typography } from '@/components/ui/typography';
import { Button } from '@/components/ui/button';
import { Feedback } from '@/components/ui/feedback';
import { JournalRow } from './journal-row';

function EmptyHome() {
  return (
    <View className="items-center gap-6 py-6">
      <Image
        source={require('@/assets/mascot/joti-2d/joti-organize.png')}
        style={{ width: 180, height: 180 }}
        resizeMode="contain"
        accessible={false}
      />
      <Typography className="text-center">
        Add a company to organize your entries.
      </Typography>
      <Button
        title="Add Company"
        icon="plus"
        onPress={() => router.push('/company/new')}
      />
    </View>
  );
}
function PrivateDashboard() {
  const data = useQuery(api.history.dashboard, {});
  return (
    <ScreenFrame
      title="Home"
      actions={
        data?.hasCompany ? (
          <Button
            title="Add Entry"
            icon="plus"
            onPress={() => router.push('/add-entry')}
          />
        ) : undefined
      }
    >
      {!data ? (
        <Feedback loading message="Opening your journal…" />
      ) : !data.hasCompany ? (
        <EmptyHome />
      ) : (
        <>
          {data.draft && (
            <View className="gap-3">
              <View className="flex-row items-center justify-between gap-3">
                <Typography variant="title">Drafts</Typography>
                {data.moreDrafts && (
                  <Button
                    title="View drafts"
                    variant="ghost"
                    onPress={() =>
                      router.push({
                        pathname: '/history',
                        params: { status: 'draft' },
                      })
                    }
                  />
                )}
              </View>
              <JournalRow entry={data.draft} draftPose />
            </View>
          )}
          <View className="gap-3">
            <View className="flex-row items-center justify-between gap-3">
              <Typography variant="title">Recent entries</Typography>
              <Button
                title="View all"
                variant="ghost"
                onPress={() => router.push('/history')}
              />
            </View>
            {data.recent.length ? (
              data.recent.map((entry) => (
                <JournalRow key={entry._id} entry={entry} />
              ))
            ) : (
              <Feedback message="Every little achievement counts. Add your first entry." />
            )}
          </View>
          <Typography variant="caption" className="border-t border-border pt-4">
            {data.total} completed {data.total === 1 ? 'entry' : 'entries'}
            {data.context
              ? ` · ${data.context.companyName} / ${data.context.projectName}`
              : ''}
          </Typography>
        </>
      )}
    </ScreenFrame>
  );
}
export function DashboardScreen() {
  const { isAuthenticated } = useAuthSession();
  const { isPreview } = useNavigationPreview();
  return (
    <QueryBoundary title="Home">
      {isAuthenticated && !isPreview ? (
        <PrivateDashboard />
      ) : (
        <ScreenFrame title="Home">
          <EmptyHome />
        </ScreenFrame>
      )}
    </QueryBoundary>
  );
}
