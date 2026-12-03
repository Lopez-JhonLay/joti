import { useEffect, useRef, useState } from 'react';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { ActivityIndicator, View } from 'react-native';
import { ScreenFrame } from '@/components/ui/screen-frame';
import { Button } from '@/components/ui/button';
import { Typography } from '@/components/ui/typography';
import { useAuthSession } from '@/lib/auth-session';
import { GOOGLE_RETURN_URL } from '@/lib/google-auth-flow';
import { useTheme } from '@/lib/theme';

export default function AuthCallbackScreen() {
  const { convexAuthCode, convexAuthError } = useLocalSearchParams<{
    convexAuthCode?: string;
    convexAuthError?: string;
  }>();
  const { finishSignIn, error } = useAuthSession();
  const { colors } = useTheme();
  const router = useRouter();
  const started = useRef(false);
  const [finished, setFinished] = useState(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const url = new URL(GOOGLE_RETURN_URL);
    if (typeof convexAuthCode === 'string')
      url.searchParams.set('convexAuthCode', convexAuthCode);
    if (typeof convexAuthError === 'string')
      url.searchParams.set('convexAuthError', convexAuthError);
    void finishSignIn(url.toString()).finally(() => setFinished(true));
  }, [convexAuthCode, convexAuthError, finishSignIn]);

  return (
    <ScreenFrame title="Signing in">
      <View className="flex-1 items-center justify-center gap-4">
        {!finished && !error && (
          <ActivityIndicator
            accessibilityLabel="Finishing sign-in"
            color={colors.primary}
          />
        )}
        {error && (
          <Typography accessibilityRole="alert" className="text-danger">
            {error}
          </Typography>
        )}
        {!error && (
          <Typography className="text-center text-muted">
            Finishing your secure Google sign-in.
          </Typography>
        )}
      </View>
      {(finished || error) && (
        <Button
          title="Back to sign in"
          onPress={() => router.replace('/sign-in')}
        />
      )}
    </ScreenFrame>
  );
}
