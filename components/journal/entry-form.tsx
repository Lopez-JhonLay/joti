import type { ReactNode } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useCallback, useEffect, useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { Animated, Pressable, View, useWindowDimensions } from 'react-native';
import { Button } from '@/components/ui/button';
import { DateField } from '@/components/ui/date-field';
import { FormField } from '@/components/ui/form-field';
import { Typography } from '@/components/ui/typography';
import { Feedback } from '@/components/ui/feedback';
import { Card } from '@/components/ui/layout';
import { StatusBadge } from '@/components/ui/status-badge';
import { ScreenFooter } from '@/components/ui/screen-footer';
import { AnimatedIcon } from '@/components/ui/animated-icon';
import { useReducedMotion } from '@/hooks/use-reduced-motion';
import {
  EMPTY_ENTRY,
  entryDraftSchema,
  entryCompletedSchema,
  type EntryFormValues,
  type EntryContent,
} from '@/lib/entry-validation';
import {
  EntryOrganizationSelector,
  type EntryOrganization,
} from './entry-organization-selector';

type Props = {
  evidence?: ReactNode;
  evidencePending?: boolean;
  initialValues?: EntryFormValues;
  initialOrganization?: EntryOrganization;
  existing?: boolean;
  completed?: boolean;
  busy?: boolean;
  onChange: (values: EntryFormValues) => void;
  onOrganizationChange: (organization: EntryOrganization | null) => void;
  onComplete: (values: EntryFormValues) => void;
  onDone: () => void;
  onDiscard: () => void;
  onStepChange?: (step: number) => void;
};
const steps = ['Task details', 'Impact', 'Notes and evidence'];
const stepLabels = ['Task', 'Impact', 'Notes'];
const textFields = {
  task: ['Task title', 200],
  whatIDid: ['What I did', 20000],
  whoItHelped: ['Who it helped', 4000],
  companyImpact: ['Company impact', 20000],
  impactMetrics: ['Impact metrics', 4000],
  notesAndPraise: ['Notes and praise', 20000],
} as const;
type TextField = keyof typeof textFields;
export function EntryForm({
  evidence,
  evidencePending,
  initialValues,
  initialOrganization,
  existing,
  completed,
  busy,
  onChange,
  onOrganizationChange,
  onComplete,
  onDone,
  onDiscard,
  onStepChange,
}: Props) {
  const [step, setStep] = useState(0);
  const { width, fontScale } = useWindowDimensions();
  const stackActions = width < 360 || fontScale > 1.2;
  useEffect(() => onStepChange?.(step), [step, onStepChange]);
  const [organization, setOrganization] = useState(initialOrganization);
  const [organizationError, setOrganizationError] = useState(false);
  const handleOrganization = useCallback(
    (value: EntryOrganization | null) => {
      setOrganization(value ?? undefined);
      onOrganizationChange(value);
    },
    [onOrganizationChange],
  );
  const {
    control,
    getValues,
    setError,
    clearErrors,
    formState: { errors },
  } = useForm<EntryFormValues, unknown, EntryContent>({
    resolver: zodResolver(entryDraftSchema),
    defaultValues: { ...EMPTY_ENTRY, ...initialValues },
  });
  const values = useWatch({ control });
  const ready =
    !!organization && entryCompletedSchema.safeParse(values).success;
  useEffect(() => {
    onChange(getValues());
  }, [values, getValues, onChange]);
  const [opacity] = useState(() => new Animated.Value(1));
  const reducedMotion = useReducedMotion();
  useEffect(() => {
    opacity.stopAnimation();
    if (reducedMotion) opacity.setValue(1);
    else {
      opacity.setValue(0.65);
      Animated.timing(opacity, {
        toValue: 1,
        duration: 160,
        useNativeDriver: true,
      }).start();
    }
    return () => opacity.stopAnimation();
  }, [step, opacity, reducedMotion]);
  function textField(name: TextField) {
    const [label, maxLength] = textFields[name];
    return (
      <Controller
        key={name}
        name={name}
        control={control}
        render={({ field }) => (
          <FormField
            label={label}
            value={field.value ?? ''}
            onChangeText={field.onChange}
            onBlur={field.onBlur}
            ref={field.ref}
            multiline={name !== 'task' && name !== 'impactMetrics'}
            style={
              name === 'whatIDid'
                ? { minHeight: 120 }
                : name === 'notesAndPraise'
                  ? { minHeight: 100 }
                  : undefined
            }
            textAlignVertical="top"
            maxLength={maxLength}
            editable={!busy}
            error={errors[name]?.message}
            required={name === 'task' || name === 'whatIDid'}
          />
        )}
      />
    );
  }
  function finish() {
    clearErrors();
    const result = entryCompletedSchema.safeParse(getValues());
    setOrganizationError(!organization);
    if (!result.success) {
      for (const issue of result.error.issues) {
        const field = issue.path[0] as keyof EntryFormValues;
        setError(field, { message: issue.message });
      }
      setStep(
        result.error.issues.some((issue) =>
          ['date', 'task', 'whatIDid'].includes(String(issue.path[0])),
        )
          ? 0
          : 1,
      );
      return;
    }
    if (!organization) {
      setStep(0);
      return;
    }
    if (completed) onDone();
    else onComplete(getValues());
  }
  return (
    <View className="flex-1 gap-4">
      <View
        className="flex-row gap-2"
        accessibilityLabel={`Step ${step + 1} of 3`}
      >
        {steps.map((label, index) => (
          <Pressable
            key={label}
            accessibilityRole="button"
            accessibilityLabel={`${index + 1}. ${label}`}
            accessibilityState={{ selected: step === index }}
            className="min-h-touch flex-1 justify-center gap-1"
            disabled={busy || evidencePending}
            onPress={() => setStep(index)}
          >
            <View
              className={`h-[6px] rounded-full ${index <= step ? 'bg-primary' : 'bg-border'}`}
            />
            <Typography
              variant="caption"
              className={step === index ? 'font-semibold' : 'text-muted'}
            >
              {index + 1} · {stepLabels[index]}
            </Typography>
          </Pressable>
        ))}
      </View>
      <Animated.View style={{ opacity }} className="gap-4">
        <View
          style={{ display: step === 0 ? 'flex' : 'none' }}
          className="gap-4"
          pointerEvents={busy ? 'none' : 'auto'}
        >
          <EntryOrganizationSelector
            initialSelection={initialOrganization}
            preserveArchived={existing}
            onChange={handleOrganization}
            dateField={
              <Controller
                name="date"
                control={control}
                render={({ field }) => (
                  <DateField
                    label="Work date"
                    required
                    value={field.value}
                    onChange={field.onChange}
                    onBlur={field.onBlur}
                    error={errors.date?.message}
                    disabled={busy}
                  />
                )}
              />
            }
          />
          {organizationError && (
            <Feedback error message="Choose a company and project." />
          )}
          {textField('task')}
          {textField('whatIDid')}
        </View>
        {step === 1 && (
          <>
            {textField('whoItHelped')}
            <Typography variant="label">Impact categories</Typography>
            <Controller
              name="impactCategories"
              control={control}
              render={({ field }) => (
                <View className="flex-row flex-wrap gap-2">
                  {(['technical', 'business', 'people'] as const).map(
                    (category) => {
                      const selected = field.value?.includes(category);
                      return (
                        <Pressable
                          key={category}
                          className={`min-h-[80px] min-w-[96px] flex-1 gap-2 rounded-card border p-3 ${selected ? 'border-primary bg-primary/10' : 'border-border bg-surface'}`}
                          accessibilityLabel={
                            category[0].toUpperCase() + category.slice(1)
                          }
                          accessibilityRole="checkbox"
                          accessibilityState={{ checked: selected }}
                          disabled={busy}
                          onPress={() =>
                            field.onChange(
                              selected
                                ? field.value?.filter(
                                    (value) => value !== category,
                                  )
                                : [...(field.value ?? []), category],
                            )
                          }
                        >
                          <View className="flex-row items-center justify-between">
                            <AnimatedIcon
                              name={
                                category === 'technical'
                                  ? 'code'
                                  : category === 'business'
                                    ? 'trending-up'
                                    : 'heart'
                              }
                            />
                            {selected && (
                              <AnimatedIcon name="check" size={18} />
                            )}
                          </View>
                          <Typography variant="label">
                            {category[0].toUpperCase() + category.slice(1)}
                          </Typography>
                        </Pressable>
                      );
                    },
                  )}
                </View>
              )}
            />
            {textField('companyImpact')}
            <Typography variant="label">Impact status</Typography>
            <Controller
              name="impactStatus"
              control={control}
              render={({ field }) => (
                <View className="flex-row flex-wrap gap-1 rounded-pill border border-border bg-surface p-1">
                  {(['pending', 'known', 'not_measurable'] as const).map(
                    (status) => (
                      <Button
                        key={status}
                        className="min-w-[80px] flex-1 border-transparent px-2"
                        style={{ paddingHorizontal: 6 }}
                        title={
                          status === 'not_measurable'
                            ? 'Not measurable'
                            : status[0].toUpperCase() + status.slice(1)
                        }
                        accessibilityRole="radio"
                        accessibilityState={{
                          selected: field.value === status,
                        }}
                        variant={
                          field.value === status ? 'primary' : 'secondary'
                        }
                        disabled={busy}
                        onPress={() => field.onChange(status)}
                      />
                    ),
                  )}
                </View>
              )}
            />
            {textField('impactMetrics')}
          </>
        )}
        {step === 2 && (
          <>
            {textField('notesAndPraise')}
            {evidence ?? (
              <Typography variant="caption">
                Choose a company and project to save your draft before attaching
                images.
              </Typography>
            )}
            <Card className="gap-3">
              <Typography variant="lead">Ready to complete</Typography>
              <View className="flex-row flex-wrap gap-3">
                {[
                  ['Date', !!values.date],
                  ['Company & project', !!organization],
                  ['Task title', !!values.task?.trim()],
                  ['What I did', !!values.whatIDid?.trim()],
                ].map(([label, valid]) => (
                  <View
                    key={String(label)}
                    className="min-w-[44%] flex-1 flex-row items-center gap-2"
                  >
                    <View
                      className={`h-6 w-6 items-center justify-center rounded-full ${valid ? 'bg-success/15' : 'bg-elevated'}`}
                    >
                      <AnimatedIcon
                        name={valid ? 'check' : 'minus'}
                        size={16}
                      />
                    </View>
                    <Typography className="shrink">{label}</Typography>
                  </View>
                ))}
              </View>
              {!ready && (
                <StatusBadge label="Required details missing" tone="warning" />
              )}
            </Card>
            {!completed && (
              <Button
                title="Discard draft"
                icon="trash-2"
                variant="ghost"
                disabled={busy || evidencePending}
                onPress={onDiscard}
              />
            )}
          </>
        )}
      </Animated.View>
      <ScreenFooter>
        <View className="flex-row flex-wrap items-center gap-3">
          {step > 0 && (
            <Button
              title="Previous"
              icon="arrow-left"
              iconOnly
              variant="secondary"
              disabled={busy || evidencePending}
              onPress={() => setStep(step - 1)}
            />
          )}
          {!completed && step === 0 && (
            <Button
              title="Save draft"
              variant="secondary"
              className={`min-h-[56px] ${stackActions ? 'grow' : ''}`}
              disabled={busy || evidencePending}
              onPress={onDone}
            />
          )}
          {!completed && step === 2 && (
            <Button
              title="Keep draft"
              className="min-h-[56px]"
              variant="secondary"
              disabled={busy || evidencePending}
              onPress={onDone}
            />
          )}
          {step < 2 ? (
            <Button
              title={step === 0 ? 'Next: Impact' : 'Next: Notes'}
              accessibilityLabel="Next"
              className={`min-h-[56px] ${stackActions && fontScale > 1.2 ? 'w-full' : 'flex-1'}`}
              disabled={busy || evidencePending}
              onPress={() => setStep(step + 1)}
            />
          ) : (
            <Button
              title={completed ? 'Done' : 'Complete'}
              icon="check"
              className={`min-h-[56px] ${stackActions ? 'w-full' : 'flex-1'}`}
              disabled={busy || evidencePending}
              onPress={finish}
            />
          )}
        </View>
      </ScreenFooter>
    </View>
  );
}
