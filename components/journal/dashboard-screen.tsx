import {
  Image,
  Pressable,
  ScrollView,
  View,
  useWindowDimensions,
} from 'react-native';
import { router } from 'expo-router';
import { usePaginatedQuery, useQuery } from 'convex/react';
import { api } from '@/convex/_generated/api';
import { useAuthSession } from '@/lib/auth-session';
import { useNavigationPreview } from '@/lib/navigation-preview';
import { ScreenFrame } from '@/components/ui/screen-frame';
import { QueryBoundary } from '@/components/ui/query-boundary';
import { Typography } from '@/components/ui/typography';
import { Button } from '@/components/ui/button';
import { Feedback } from '@/components/ui/feedback';
import { JournalRow } from './journal-row';
import { Card, FieldPair } from '@/components/ui/layout';
import { AnimatedIcon } from '@/components/ui/animated-icon';
import { StatusBadge } from '@/components/ui/status-badge';

function EmptyHome({ hasCompany = false }: { hasCompany?: boolean }) {
  return (
    <View className="gap-6">
      <Card className="items-center gap-5 py-8">
        <Image
          source={require('@/assets/mascot/joti-2d/joti-organize.png')}
          style={{ width: 180, height: 180 }}
          resizeMode="contain"
          accessible={false}
        />
        <Typography variant="heading" className="text-center">
          Every little achievement counts.
        </Typography>
        <Typography className="text-center text-muted">
          {hasCompany
            ? 'Your journal is empty. Write about one thing you did today.'
            : 'Add a company to organize your entries.'}
        </Typography>
        <Button
          title={hasCompany ? 'Write your first note' : 'Add Company'}
          accessibilityLabel={hasCompany ? 'Add Entry' : 'Add Company'}
          icon="plus"
          className="min-h-[56px] w-full"
          onPress={() =>
            router.push(hasCompany ? '/add-entry' : '/company/new')
          }
        />
      </Card>
      <View className="gap-3">
        <Typography variant="title">Ideas to write about</Typography>
        <Card className="flex-row items-center bg-primary/10">
          <AnimatedIcon name="code" />
          <View className="flex-1">
            <Typography className="font-semibold">
              A problem you solved
            </Typography>
            <Typography variant="caption">
              Bugs fixed, systems improved
            </Typography>
          </View>
        </Card>
        <Card className="flex-row items-center bg-success/10">
          <AnimatedIcon name="heart" />
          <View className="flex-1">
            <Typography className="font-semibold">
              Someone you helped
            </Typography>
            <Typography variant="caption">
              Reviews, mentoring, support
            </Typography>
          </View>
        </Card>
      </View>
    </View>
  );
}
function DraftCarousel() {
  const { results } = usePaginatedQuery(
    api.history.list,
    { status: 'draft' },
    { initialNumItems: 5 },
  );
  const { width } = useWindowDimensions();
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={{ gap: 12 }}
    >
      {results.map((entry) => (
        <Pressable
          key={entry._id}
          accessibilityRole="button"
          accessibilityLabel={`${entry.task || 'Untitled draft'}, draft`}
          onPress={() => router.push(`/entry/${entry._id}/edit`)}
          style={{ width: Math.min(280, width - 96) }}
          className="gap-3 rounded-[24px] border border-border bg-surface p-4"
        >
          <View className="flex-row items-center justify-between">
            <StatusBadge label="Draft" />
            <AnimatedIcon name="pencil" size={18} />
          </View>
          <Typography className="font-semibold" numberOfLines={2}>
            {entry.task || 'Untitled draft'}
          </Typography>
          <Typography variant="caption" numberOfLines={1}>
            {entry.projectName}
          </Typography>
        </Pressable>
      ))}
    </ScrollView>
  );
}
function PrivateDashboard() {
  const data = useQuery(api.history.dashboard, {});
  const profile = useQuery(api.users.profile, {});
  return (
    <ScreenFrame
      title={profile?.name ? `Hello, ${profile.name.split(' ')[0]}` : 'Hello'}
      leading={
        <View className="h-12 w-12 items-center justify-center rounded-full border-2 border-surface bg-primary/15">
          <Typography variant="title">
            {profile?.name?.[0]?.toUpperCase() ?? 'J'}
          </Typography>
        </View>
      }
      actions={
        <Button
          title="Search entries"
          icon="search"
          iconOnly
          variant="secondary"
          onPress={() => router.push('/history')}
        />
      }
      subtitle={new Date().toLocaleDateString(undefined, {
        weekday: 'long',
        month: 'long',
        day: 'numeric',
      })}
    >
      {!data ? (
        <Feedback loading message="Opening your journal…" />
      ) : !data.hasCompany || (!data.total && !data.draft) ? (
        <EmptyHome hasCompany={data.hasCompany} />
      ) : (
        <>
          <Card className="relative overflow-hidden rounded-[32px] border-0 bg-primary/15 py-6">
            <View
              className="absolute -right-8 -top-8 h-[128px] w-[128px] rounded-full bg-primary/10"
              accessible={false}
            />
            <Image
              source={require('@/assets/mascot/joti-2d/joti-rest.png')}
              style={{
                position: 'absolute',
                right: -8,
                bottom: -6,
                width: 126,
                height: 140,
              }}
              resizeMode="contain"
              accessible={false}
            />
            <View className="mr-[80px] gap-2">
              <Typography variant="label">Your journal</Typography>
              <Typography variant="display">
                {data.total} {data.total === 1 ? 'note' : 'notes'}
              </Typography>
              <Typography variant="caption">Completed entries</Typography>
              <Button
                title="Add Entry"
                icon="plus"
                className="mt-1 self-start"
                onPress={() => router.push('/add-entry')}
              />
            </View>
          </Card>
          {data.context && (
            <FieldPair
              first={
                <Card className="min-h-[128px] flex-1 gap-3 border-0 bg-success/10">
                  <AnimatedIcon name="building-2" size={18} />
                  <Typography variant="caption" className="text-muted">
                    Recent company
                  </Typography>
                  <Typography variant="lead">
                    {data.context.companyName}
                  </Typography>
                </Card>
              }
              second={
                <Card className="min-h-[128px] flex-1 gap-3 border-0 bg-primary/10">
                  <AnimatedIcon name="folder" size={18} />
                  <Typography variant="caption" className="text-muted">
                    Recent project
                  </Typography>
                  <Typography variant="lead">
                    {data.context.projectName}
                  </Typography>
                </Card>
              }
            />
          )}
          {data.draft && (
            <View className="gap-3">
              <View className="flex-row flex-wrap items-center justify-between gap-3">
                <Typography variant="title">Unfinished drafts</Typography>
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
              <DraftCarousel />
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
