import { Image, Pressable, View } from 'react-native';
import { router } from 'expo-router';
import type { Doc } from '@/convex/_generated/dataModel';
import { AnimatedIcon } from '@/components/ui/animated-icon';
import { Typography } from '@/components/ui/typography';
import { ROW_INSET_STYLE } from '@/components/ui/layout';
import { StatusBadge } from '@/components/ui/status-badge';

export function workDateLabel(value?: string) {
  if (!value) return 'No work date';
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const date = new Date(`${value}T00:00:00`);
  if (date.getTime() === today.getTime()) return 'Today';
  today.setDate(today.getDate() - 1);
  if (date.getTime() === today.getTime()) return 'Yesterday';
  return date.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}
export function JournalRow({
  entry,
  draftPose = false,
  showDate = true,
  showContext = true,
}: {
  entry: Doc<'entries'> & { companyName?: string; projectName?: string };
  draftPose?: boolean;
  showDate?: boolean;
  showContext?: boolean;
}) {
  const date = entry.date ? new Date(`${entry.date}T00:00:00`) : null;
  const dateLabel = date && !Number.isNaN(date.getTime()) ? date : null;
  return (
    <Pressable
      style={ROW_INSET_STYLE}
      accessibilityRole="button"
      accessibilityLabel={`${entry.task || 'Untitled draft'}, ${entry.status}`}
      accessibilityHint={
        showDate && entry.date ? workDateLabel(entry.date) : undefined
      }
      className={`min-h-touch flex-row items-center gap-3 rounded-[24px] border border-border py-4 active:bg-elevated ${draftPose ? 'bg-elevated' : 'bg-surface'}`}
      onPress={() =>
        router.push(
          entry.status === 'draft'
            ? `/entry/${entry._id}/edit`
            : `/entry/${entry._id}`,
        )
      }
    >
      {({ pressed }) => (
        <>
          {showDate && dateLabel && (
            <View className="min-w-12 shrink-0 items-center rounded-card border border-border bg-background px-2 py-3">
              <Typography variant="caption" className="text-muted">
                {dateLabel.toLocaleDateString(undefined, { weekday: 'short' })}
              </Typography>
              <Typography variant="title">{dateLabel.getDate()}</Typography>
            </View>
          )}
          <View className="flex-1 gap-2">
            <Typography variant="body" className="font-semibold">
              {entry.task || 'Untitled draft'}
            </Typography>
            {showContext && entry.companyName && entry.projectName && (
              <Typography variant="caption" className="text-muted">
                {entry.companyName} · {entry.projectName}
              </Typography>
            )}
            <View className="flex-row flex-wrap gap-1">
              {entry.status === 'draft' && <StatusBadge label="Draft" />}
              {entry.impactCategories?.map((category) => (
                <StatusBadge
                  key={category}
                  label={category[0].toUpperCase() + category.slice(1)}
                  tone="info"
                />
              ))}
            </View>
          </View>
          {draftPose && (
            <Image
              source={require('@/assets/mascot/joti-2d/joti-rest.png')}
              style={{ width: 56, height: 64 }}
              resizeMode="contain"
              accessible={false}
            />
          )}
          <AnimatedIcon name="chevron-right" active={pressed} />
        </>
      )}
    </Pressable>
  );
}
