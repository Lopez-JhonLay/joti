import { View, useWindowDimensions } from 'react-native';
import type { ViewProps } from 'react-native';
import type { ReactNode } from 'react';
import { layout } from '@/constants/design-tokens';

export const ROW_INSET_STYLE = {
  paddingHorizontal: layout.spacing[4],
} as const;

export function Container({ className = '', ...props }: ViewProps) {
  return <View className={`screen-container ${className}`} {...props} />;
}

export function Card({ className = '', ...props }: ViewProps) {
  return (
    <View
      className={`surface-card ${/(?:^|\s)gap-/.test(className) ? '' : 'gap-4'} ${className}`}
      {...props}
    />
  );
}

export function ActionRow({ className = '', ...props }: ViewProps) {
  return <View className={`action-row ${className}`} {...props} />;
}

export function ResponsivePair({ className = '', ...props }: ViewProps) {
  return <View className={`responsive-pair ${className}`} {...props} />;
}

export function Divider({ className = '', ...props }: ViewProps) {
  return <View className={`divider ${className}`} {...props} />;
}

export function FieldPair({
  first,
  second,
}: {
  first: ReactNode;
  second: ReactNode;
}) {
  const { width, fontScale } = useWindowDimensions();
  const horizontal = width >= 360 && fontScale <= 1.2;
  return (
    <View className={horizontal ? 'flex-row gap-3' : 'gap-4'}>
      <View className={horizontal ? 'min-w-0 flex-1' : ''}>{first}</View>
      <View className={horizontal ? 'min-w-0 flex-1' : ''}>{second}</View>
    </View>
  );
}
