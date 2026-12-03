import { Image, ScrollView, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button } from '@/components/ui/button';
import { Card, Container } from '@/components/ui/layout';
import { Typography } from '@/components/ui/typography';

import { useNavigationPreview } from '@/lib/navigation-preview';
import { useAuthSession } from '@/lib/auth-session';

export default function SignInScreen() {
  const { enterPreview } = useNavigationPreview();
  const { signIn, isSigningIn, unavailableReason, error, sessionExpired } =
    useAuthSession();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();

  return (
    <ScrollView
      className="flex-1 bg-background"
      contentContainerClassName="grow"
      contentContainerStyle={{
        paddingTop: insets.top,
        paddingBottom: insets.bottom,
        paddingLeft: insets.left,
        paddingRight: insets.right,
      }}
    >
      <Container className="max-w-reading flex-1 gap-6 py-5">
        {sessionExpired ? (
          <View className="flex-1 justify-center gap-4">
            <Typography variant="display" className="text-center">
              Joti
            </Typography>
            <Typography
              accessibilityRole="header"
              variant="heading"
              className="text-center"
            >
              Session expired
            </Typography>
            <Typography className="text-center text-muted">
              Sign in to continue. Your saved work is safe. Changes that had not
              finished saving may need to be entered again.
            </Typography>
          </View>
        ) : (
          <>
            <Card
              className="relative overflow-hidden rounded-[36px] border-0 bg-primary/15"
              style={{ minHeight: Math.min(420, height * 0.48) }}
            >
              <Typography accessibilityRole="header" variant="title">
                Joti
              </Typography>
              <Image
                source={require('@/assets/mascot/joti-2d/joti-welcome.png')}
                style={{ width: '100%', height: Math.min(270, height * 0.3) }}
                resizeMode="contain"
                accessible={false}
              />
              <View className="self-start rounded-full bg-surface px-4 py-2">
                <Typography variant="label">Your work journal</Typography>
              </View>
            </Card>
            <View className="gap-3">
              <Typography variant="display">
                {'Little notes.\nBig progress.'}
              </Typography>
              <Typography className="text-muted">
                A private journal for the work you’re proud of. Remember what
                you did, who it helped, and why it mattered.
              </Typography>
            </View>
          </>
        )}
        <View className="mt-auto gap-3">
          <Button
            title="Continue with Google"
            className="min-h-16 w-full"
            onPress={() => void signIn()}
            loading={isSigningIn}
            disabled={!!unavailableReason}
          />
          {unavailableReason && (
            <Typography variant="caption">{unavailableReason}</Typography>
          )}
          {error && (
            <Typography accessibilityRole="alert" className="text-danger">
              {error}
            </Typography>
          )}
          {!sessionExpired && (
            <Typography variant="caption" className="text-center text-muted">
              Private by default. Only you can see your journal.
            </Typography>
          )}
          {__DEV__ && !sessionExpired && (
            <Button
              title="Preview navigation"
              icon="notebook-pen"
              variant="secondary"
              disabled={isSigningIn}
              onPress={enterPreview}
            />
          )}
        </View>
      </Container>
    </ScrollView>
  );
}
