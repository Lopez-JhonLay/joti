import { Button } from '@/components/ui/button';
import { ConvexStatus } from '@/components/ui/convex-status';
import { ThemePicker } from '@/components/ui/theme-picker';

import { ScreenFrame } from '@/components/ui/screen-frame';
import { View } from 'react-native';
import { router } from 'expo-router';
import { useQuery } from 'convex/react';
import { api } from '@/convex/_generated/api';
import { useNavigationPreview } from '@/lib/navigation-preview';
import { useAuthSession } from '@/lib/auth-session';
import { Typography } from '@/components/ui/typography';

function Account() {
  const profile = useQuery(api.users.profile, {});
  return (
    <View className="gap-1 border-b border-border pb-4">
      <Typography variant="lead">{profile?.name ?? 'Your account'}</Typography>
      <Typography className="text-muted">
        {profile?.email ?? 'Google account'}
      </Typography>
    </View>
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
      <ThemePicker />
      <View className="border-y border-border py-2">
        <Button
          title="Export CSV"
          icon="download"
          variant="ghost"
          onPress={() => router.push('/export')}
        />
        <View className="border-t border-border" />
        <Button
          title="Trash"
          icon="trash-2"
          variant="ghost"
          onPress={() => router.push('/trash')}
        />
        <Typography variant="caption" className="px-4 pb-2 text-muted">
          Deleted entries are kept for 30 days.
        </Typography>
      </View>
      {isAuthenticated && (
        <Button
          title="Sign out"
          icon="log-out"
          variant="secondary"
          loading={isSigningOut}
          onPress={() => {
            exitPreview();
            void signOut();
          }}
        />
      )}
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
