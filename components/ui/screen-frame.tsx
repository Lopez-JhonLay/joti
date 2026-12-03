import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type PropsWithChildren,
  type ReactNode,
  type ComponentRef,
} from 'react';
import {
  Keyboard,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AnimatedIcon } from '@/components/ui/animated-icon';
import { Typography } from '@/components/ui/typography';
import { layout } from '@/constants/design-tokens';
import { keyboardLayout } from '@/lib/keyboard-layout';
import { useReducedMotion } from '@/hooks/use-reduced-motion';
import { FormKeyboardContext, type FormInput } from './form-keyboard-context';
import { useTheme } from '@/lib/theme';
import { ScreenFooterContext } from './screen-footer';

type ScreenFrameProps = PropsWithChildren<{
  title: string;
  onBack?: () => void;
  actions?: ReactNode;
  subtitle?: string;
  footer?: ReactNode;
  backIcon?: 'arrow-left' | 'x';
  busy?: boolean;
  busyLabel?: string;
  leading?: ReactNode;
  hideHeader?: boolean;
  hero?: ReactNode;
}>;

export function ScreenFrame({
  title,
  onBack,
  actions,
  subtitle,
  footer,
  backIcon = 'arrow-left',
  children,
  busy = false,
  busyLabel = 'Saving changes',
  leading,
  hideHeader = false,
  hero,
}: ScreenFrameProps) {
  const [formFooter, setFormFooter] = useState<ReactNode>(null);
  const bottomActions = footer ?? formFooter;
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const focusedInput = useRef<FormInput>(null);
  const scrollOffset = useRef(0);
  const [keyboardInset, setKeyboardInset] = useState(0);
  const reducedMotion = useReducedMotion();
  const pendingFrame = useRef<number | null>(null);
  const revealFocusedField = useCallback(() => {
    if (!Keyboard.isVisible()) return;
    if (pendingFrame.current !== null)
      cancelAnimationFrame(pendingFrame.current);
    // Measure after the keyboard's viewport resize and the latest input layout.
    pendingFrame.current = requestAnimationFrame(() => {
      pendingFrame.current = null;
      const input = focusedInput.current;
      const keyboardTop = Keyboard.metrics()?.screenY;
      const viewport = scroll.current?.getNativeScrollRef();
      if (!input || keyboardTop === undefined || !viewport) return;
      viewport.measureInWindow((_x, viewportY, _width, viewportHeight) => {
        if (focusedInput.current !== input || !Keyboard.isVisible()) return;
        input.measureInWindow((_fieldX, fieldY, _fieldWidth, fieldHeight) => {
          if (focusedInput.current !== input || !Keyboard.isVisible()) return;
          const adjustment = keyboardLayout({
            keyboardTop,
            viewportBottom: viewportY + viewportHeight,
            fieldBottom: fieldY + fieldHeight,
            scrollOffset: scrollOffset.current,
            clearance: layout.spacing[4],
          });
          setKeyboardInset(adjustment.bottomInset);
          if (adjustment.scrollTo > scrollOffset.current) {
            scroll.current?.scrollTo({
              y: adjustment.scrollTo,
              animated: !reducedMotion,
            });
          }
        });
      });
    });
  }, [reducedMotion]);
  const focus = useCallback(
    (input: FormInput | null) => {
      focusedInput.current = input;
      revealFocusedField();
    },
    [revealFocusedField],
  );
  const blur = useCallback((input: FormInput | null) => {
    if (focusedInput.current === input) focusedInput.current = null;
  }, []);
  useEffect(() => {
    const subscription = Keyboard.addListener(
      'keyboardDidShow',
      revealFocusedField,
    );
    const hidden = Keyboard.addListener('keyboardDidHide', () =>
      setKeyboardInset(0),
    );
    return () => {
      subscription.remove();
      hidden.remove();
      if (pendingFrame.current !== null)
        cancelAnimationFrame(pendingFrame.current);
    };
  }, [revealFocusedField]);
  useEffect(
    () => () => {
      focusedInput.current = null;
    },
    [],
  );
  return (
    <FormKeyboardContext.Provider value={{ focus, blur }}>
      <ScreenFooterContext.Provider value={setFormFooter}>
        <KeyboardAvoidingView
          className="flex-1 bg-background"
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={{
            paddingTop: insets.top,
            paddingLeft: insets.left,
            paddingRight: insets.right,
          }}
        >
          {!hideHeader && (
            <View
              className={`mx-auto w-full max-w-reading flex-row items-center gap-3 px-5 py-2 sm:px-6 ${hero ? 'bg-elevated' : ''}`}
              style={{ minHeight: layout.touchTarget + layout.spacing[2] }}
            >
              {leading}
              {onBack && (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Back"
                  onPress={onBack}
                  className="min-h-touch items-center justify-center rounded-full border border-border bg-surface active:bg-elevated"
                  style={{ minWidth: layout.touchTarget }}
                >
                  {({ pressed }) => (
                    <AnimatedIcon name={backIcon} active={pressed} />
                  )}
                </Pressable>
              )}
              <View className="min-w-0 flex-1 py-2">
                <Typography
                  accessibilityRole="header"
                  variant={onBack || leading ? 'title' : 'heading'}
                  className={onBack && !subtitle ? 'text-center' : ''}
                >
                  {title}
                </Typography>
                {subtitle && (
                  <Typography variant="body" className="text-muted">
                    {subtitle}
                  </Typography>
                )}
              </View>
              {actions && (
                <View className="shrink-0 flex-row items-center gap-2">
                  {actions}
                </View>
              )}
              {onBack && !actions && !subtitle && <View className="w-12" />}
            </View>
          )}
          <ScrollView
            testID="screen-content"
            ref={scroll}
            className="flex-1"
            contentContainerClassName="grow"
            contentContainerStyle={{
              paddingBottom:
                (bottomActions ? 0 : insets.bottom) + keyboardInset,
            }}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
            automaticallyAdjustKeyboardInsets={false}
            onScroll={(event) => {
              scrollOffset.current = event.nativeEvent.contentOffset.y;
            }}
            scrollEventThrottle={16}
            onLayout={revealFocusedField}
            onContentSizeChange={revealFocusedField}
          >
            {hero && (
              <View className="bg-elevated">
                <View className="mx-auto w-full max-w-reading px-5 pb-8 pt-4 sm:px-6">
                  {hero}
                </View>
              </View>
            )}
            <View
              className={`mx-auto w-full max-w-reading flex-1 gap-6 px-5 pb-6 pt-4 sm:px-6 ${hero ? 'rounded-t-[32px] bg-surface' : ''}`}
            >
              {children}
            </View>
          </ScrollView>
          {bottomActions && (
            <View
              className="border-t border-border bg-surface"
              style={{ paddingBottom: insets.bottom }}
            >
              <View className="mx-auto w-full max-w-reading px-5 py-3 sm:px-6">
                {bottomActions}
              </View>
            </View>
          )}
          {busy && (
            <View
              accessibilityViewIsModal
              className="absolute inset-0 items-center justify-center bg-background/60"
            >
              <ActivityIndicator
                accessible
                accessibilityState={{ busy: true }}
                size="large"
                color={colors.primary}
                accessibilityRole="progressbar"
                accessibilityLabel={busyLabel}
              />
            </View>
          )}
        </KeyboardAvoidingView>
      </ScreenFooterContext.Provider>
    </FormKeyboardContext.Provider>
  );
}
