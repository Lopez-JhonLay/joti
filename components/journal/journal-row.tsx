import { Image, Pressable, View } from 'react-native';
import { router } from 'expo-router';
import type { Doc } from '@/convex/_generated/dataModel';
import { AnimatedIcon } from '@/components/ui/animated-icon';
import { Typography } from '@/components/ui/typography';
import { ROW_INSET_STYLE } from '@/components/ui/layout';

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
}: {
  entry: Doc<'entries'> & { companyName: string; projectName: string };
  draftPose?: boolean;
  showDate?: boolean;
}) {
  return (
    <Pressable
      style={ROW_INSET_STYLE}
      accessibilityRole="button"
      accessibilityLabel={`${entry.task || 'Untitled draft'}, ${entry.status}`}
      className={`min-h-touch flex-row items-center gap-3 border-b border-border py-3 active:bg-elevated ${draftPose ? 'rounded-card bg-elevated' : ''}`}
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
          <View className="flex-1 gap-1">
            <Typography variant="label">
              {entry.task || 'Untitled draft'}
            </Typography>
            <Typography variant="caption">
              {entry.companyName} · {entry.projectName}
            </Typography>
            {(showDate || entry.status === 'draft') && (
              <Typography variant="caption">
                {showDate ? workDateLabel(entry.date) : ''}
                {entry.status === 'draft'
                  ? `${showDate ? ' · ' : ''}Draft`
                  : ''}
              </Typography>
            )}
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
