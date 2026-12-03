import { TextInput, View, type TextInputProps } from 'react-native';
import { useCallback, useContext, useRef, type ComponentProps } from 'react';
import { FormKeyboardContext, type FormInput } from './form-keyboard-context';
import { Typography } from './typography';
import { useTheme } from '@/lib/theme';
import { AnimatedIcon, type AnimatedIconName } from './animated-icon';

type FormFieldProps = TextInputProps & {
  ref?: ComponentProps<typeof TextInput>['ref'];
  label: string;
  error?: string;
  hint?: string;
  required?: boolean;
  leadingIcon?: AnimatedIconName;
  hideLabel?: boolean;
};

export function FormField({
  label,
  error,
  hint,
  required,
  leadingIcon,
  hideLabel,
  ref: forwardedRef,
  onFocus,
  onBlur,
  ...props
}: FormFieldProps) {
  const { colors } = useTheme();
  const keyboard = useContext(FormKeyboardContext);
  const input = useRef<FormInput>(null);
  const setInput = useCallback(
    (instance: FormInput | null) => {
      input.current = instance;
      if (typeof forwardedRef === 'function') forwardedRef(instance);
      else if (forwardedRef) forwardedRef.current = instance;
    },
    [forwardedRef],
  );
  return (
    <View className="gap-2">
      {!hideLabel && (
        <Typography variant="label">
          {label}
          {required && <Typography className="text-danger"> *</Typography>}
        </Typography>
      )}
      <View
        className={
          leadingIcon
            ? 'flex-row items-center rounded-pill border border-border bg-surface pl-4'
            : undefined
        }
      >
        {leadingIcon && (
          <AnimatedIcon name={leadingIcon} size={20} color={colors.muted} />
        )}
        <TextInput
          {...props}
          ref={setInput}
          onFocus={(event) => {
            keyboard?.focus(input.current);
            onFocus?.(event);
          }}
          onBlur={(event) => {
            keyboard?.blur(input.current);
            onBlur?.(event);
          }}
          accessibilityLabel={label}
          accessibilityHint={
            error ??
            hint ??
            (required ? 'Required to complete the entry.' : undefined)
          }
          placeholderTextColor={colors.muted}
          selectionColor={colors.primary}
          className={`form-input ${props.multiline ? 'min-h-[96px]' : ''} ${leadingIcon ? 'min-w-0 flex-1 rounded-pill border-0 bg-transparent' : error ? 'border-danger' : 'border-border'}`}
        />
      </View>
      {error ? (
        <Typography
          accessibilityRole="alert"
          className="text-danger"
          variant="caption"
        >
          {error}
        </Typography>
      ) : hint ? (
        <Typography variant="caption">{hint}</Typography>
      ) : null}
    </View>
  );
}
