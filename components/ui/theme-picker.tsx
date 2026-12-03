import { Button } from '@/components/ui/button';
import { View } from 'react-native';
import { Card } from '@/components/ui/layout';
import { Typography } from '@/components/ui/typography';
import { useTheme } from '@/lib/theme';
import type { ThemePreference } from '@/lib/theme';
import { AnimatedIcon } from '@/components/ui/animated-icon';

const preferences: ThemePreference[] = ['light', 'dark', 'system'];

export function ThemePicker() {
  const { preference, setPreference } = useTheme();
  return (
    <Card className="flex-row flex-wrap items-center gap-3 p-4">
      <View className="flex-row items-center gap-3">
        <View className="h-10 w-10 items-center justify-center rounded-2xl bg-primary/10">
          <AnimatedIcon name="moon" />
        </View>
        <View>
          <Typography className="font-semibold">Theme</Typography>
          <Typography variant="caption">
            {preference === 'system'
              ? 'Auto'
              : preference === 'light'
                ? 'Light'
                : 'Dark'}
          </Typography>
        </View>
      </View>
      <View className="ml-auto flex-row rounded-pill bg-elevated p-1">
        {preferences.map((value) => (
          <Button
            key={value}
            title={value[0].toUpperCase() + value.slice(1)}
            className="border-transparent px-2"
            style={{ paddingHorizontal: 8 }}
            variant={preference === value ? 'primary' : 'ghost'}
            accessibilityState={{ selected: preference === value }}
            onPress={() => setPreference(value)}
          />
        ))}
      </View>
    </Card>
  );
}
