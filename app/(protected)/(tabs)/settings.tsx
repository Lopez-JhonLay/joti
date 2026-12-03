import { Button } from '@/components/ui/button';
import { ConvexStatus } from '@/components/ui/convex-status';
import { ThemePicker } from '@/components/ui/theme-picker';

import { ScreenFrame } from '@/components/ui/screen-frame';
import { Pressable, View } from 'react-native';
import { router } from 'expo-router';
import { useQuery } from 'convex/react';
import { api } from '@/convex/_generated/api';
import { useNavigationPreview } from '@/lib/navigation-preview';
import { useAuthSession } from '@/lib/auth-session';
import { Typography } from '@/components/ui/typography';
import {
  AnimatedIcon,
  type AnimatedIconName,
} from '@/components/ui/animated-icon';
import { Card, Divider } from '@/components/ui/layout';
import { companyInitials } from '@/lib/company-presentation';
import { StatusBadge } from '@/components/ui/status-badge';
import type { PropsWithChildren } from 'react';

function Account() {
  const profile = useQuery(api.users.profile, {});
  return (
    <Card className="flex-row flex-wrap items-center gap-3 border-0 bg-primary/15 py-5">
      <View
        className="h-[56px] w-[56px] items-center justify-center rounded-full border-2 border-surface bg-primary/10"
        accessible={false}
      >
        <Typography variant="title">
          {profile?.name ? companyInitials(profile.name) : 'J'}
        </Typography>
      </View>
      <View className="min-w-0 flex-1 gap-1">
        <Typography variant="lead">
          {profile?.name ?? 'Your account'}
        </Typography>
        <Typography className="text-muted">Signed in with Google</Typography>
      </View>
      <StatusBadge label="Private" />
    </Card>
  );
}

function SettingsGroup({
  title,
  children,
}: PropsWithChildren<{ title: string }>) {
  return (
    <View className="gap-2">
      <Typography
        accessibilityRole="header"
        variant="label"
        className="uppercase text-muted"
      >
        {title}
      </Typography>
      {children}
    </View>
  );
}

function DataRow({
  title,
  description,
  icon,
  onPress,
}: {
  title: string;
  description: string;
  icon: AnimatedIconName;
  onPress?: () => void;
}) {
  return (
    <Pressable
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityLabel={title}
      accessibilityHint={description}
      onPress={onPress}
      className="min-h-touch flex-row items-center gap-3 rounded-card py-3 active:bg-elevated"
    >
      {({ pressed }) => (
        <>
          <View className="h-10 w-10 items-center justify-center rounded-2xl bg-primary/10">
            <AnimatedIcon name={icon} active={pressed} />
          </View>
          <View className="min-w-0 flex-1 gap-1">
            <Typography variant="lead">{title}</Typography>
            <Typography variant="caption" className="text-muted">
              {description}
            </Typography>
          </View>
          {onPress && <AnimatedIcon name="chevron-right" active={pressed} />}
        </>
      )}
    </Pressable>
  );
}

export default function SettingsScreen() {
  const { exitPreview, isPreview } = useNavigationPreview();
  const { isAuthenticated, signOut, isSigningOut, error } = useAuthSession();

  return (
    <ScreenFrame title="Settings">
      {isAuthenticated && !isPreview ? (
        <Account />
      ) : (
        <Typography className="text-muted">
          Design preview only. No account is signed in and no private journal
          data is available.
        </Typography>
      )}
      <SettingsGroup title="Preferences">
        <ThemePicker />
      </SettingsGroup>
      <SettingsGroup title="Your data">
        <Card className="gap-2">
          <DataRow
            title="Export CSV"
            icon="download"
            description="Excel and Google Sheets"
            onPress={() => router.push('/export')}
          />
          <Divider />
          <DataRow
            title="Trash"
            icon="trash-2"
            description="Deleted entries are kept for 30 days."
            onPress={() => router.push('/trash')}
          />
        </Card>
      </SettingsGroup>
      {isAuthenticated && (
        <SettingsGroup title="Security">
          <Card className="gap-3">
            <DataRow
              title="Auto sign-out"
              icon="clock"
              description="After 7 days without a session refresh, or after 30 days total."
            />
            <Divider />
            <DataRow
              title={isSigningOut ? 'Signing out…' : 'Sign out'}
              icon="log-out"
              description="You can sign back in with Google"
              onPress={() => {
                if (isSigningOut) return;
                exitPreview();
                void signOut();
              }}
            />
          </Card>
        </SettingsGroup>
      )}
      <Typography variant="caption" className="text-center">
        Joti · Little notes. Big progress.
      </Typography>
      {error && (
        <Typography accessibilityRole="alert" className="text-danger">
          {error}
        </Typography>
      )}
      {__DEV__ && isPreview && (
        <Button
          title="Exit preview"
          icon="log-out"
          variant="secondary"
          onPress={exitPreview}
        />
      )}
      {__DEV__ && (
        <View className="gap-3 border-t border-border pt-6">
          <Typography variant="caption" className="text-muted">
            Development diagnostics
          </Typography>
          <ConvexStatus />
        </View>
      )}
    </ScreenFrame>
  );
}
