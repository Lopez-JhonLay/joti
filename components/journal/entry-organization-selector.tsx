import { useEffect, useState, type ReactNode } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';
import { usePaginatedQuery, useQuery } from 'convex/react';
import { router } from 'expo-router';
import { api } from '@/convex/_generated/api';
import type { Doc, Id } from '@/convex/_generated/dataModel';
import { useGeneralProject } from '@/hooks/use-general-project';
import { useTheme } from '@/lib/theme';
import { AnimatedIcon } from '@/components/ui/animated-icon';
import { Button } from '@/components/ui/button';
import { ChoiceSheet } from '@/components/ui/choice-sheet';
import { Feedback } from '@/components/ui/feedback';
import { Typography } from '@/components/ui/typography';
import { FieldPair, ROW_INSET_STYLE } from '@/components/ui/layout';

import type { EntryOrganization } from '@/types/entries';
export type { EntryOrganization } from '@/types/entries';

function SelectionField({
  label,
  value,
  disabled,
  onPress,
}: {
  label: string;
  value: string;
  disabled?: boolean;
  onPress: () => void;
}) {
  return (
    <View className="gap-2">
      <Typography variant="label">
        {label}
        <Typography className="text-danger"> *</Typography>
      </Typography>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityValue={{ text: value }}
        accessibilityHint="Opens available choices."
        accessibilityState={{ disabled: !!disabled }}
        disabled={disabled}
        onPress={onPress}
        style={ROW_INSET_STYLE}
        className={`form-input flex-row items-center justify-between gap-3 border-border active:bg-elevated ${disabled ? 'opacity-50' : ''}`}
      >
        {({ pressed }) => (
          <>
            <Typography className="shrink">{value}</Typography>
            <AnimatedIcon name="chevron-right" size={20} active={pressed} />
          </>
        )}
      </Pressable>
    </View>
  );
}

function ChoiceRow({
  label,
  detail,
  checked,
  onPress,
}: {
  label: string;
  detail?: string;
  checked: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityLabel={label}
      accessibilityState={{ checked }}
      accessibilityHint={detail}
      onPress={onPress}
      style={ROW_INSET_STYLE}
      className={`min-h-touch flex-row items-center gap-3 border-b border-border px-4 py-4 ${checked ? 'bg-elevated' : 'active:bg-elevated'}`}
    >
      <View className="flex-1 gap-1">
        <Typography className="font-semibold">{label}</Typography>
        {detail && <Typography variant="caption">{detail}</Typography>}
      </View>
      {checked && (
        <Typography variant="caption" className="text-link">
          Selected
        </Typography>
      )}
    </Pressable>
  );
}

function CompanyChoices({
  selectedId,
  onSelect,
  onAdd,
}: {
  selectedId?: Id<'companies'>;
  onSelect: (companyId: Id<'companies'>) => void;
  onAdd: () => void;
}) {
  const { results, status, loadMore } = usePaginatedQuery(
    api.companies.list,
    {},
    { initialNumItems: 20 },
  );
  const { colors } = useTheme();
  return (
    <>
      {status === 'LoadingFirstPage' ? (
        <Feedback loading message="Loading companies…" />
      ) : results.length === 0 ? (
        <View className="gap-3">
          <Typography>Add a company before choosing a category.</Typography>
          <Button title="Add company" icon="plus" onPress={onAdd} />
        </View>
      ) : (
        results.map((company) => (
          <ChoiceRow
            key={company._id}
            label={company.name}
            detail={company.jobTitle}
            checked={company._id === selectedId}
            onPress={() => onSelect(company._id)}
          />
        ))
      )}
      {status === 'CanLoadMore' && (
        <Button
          title="Load more companies"
          variant="secondary"
          onPress={() => loadMore(20)}
        />
      )}
      {status === 'LoadingMore' && (
        <ActivityIndicator
          color={colors.primary}
          accessibilityLabel="Loading more companies"
        />
      )}
    </>
  );
}

function ProjectChoices({
  companyId,
  general,
  selectedId,
  onSelect,
  compact = false,
}: {
  companyId: Id<'companies'>;
  general: Doc<'projects'>;
  selectedId?: Id<'projects'>;
  onSelect: (projectId: Id<'projects'>) => void;
  compact?: boolean;
}) {
  const { results, status, loadMore } = usePaginatedQuery(
    api.projects.list,
    { companyId, status: 'active', namedOnly: true },
    { initialNumItems: 20 },
  );
  const { colors } = useTheme();
  if (compact)
    return (
      <View className="flex-row flex-wrap gap-2">
        {[...results, general].map((project) => (
          <Button
            key={project._id}
            title={project.name}
            icon={selectedId === project._id ? 'check' : 'folder'}
            accessibilityRole="radio"
            accessibilityState={{ checked: selectedId === project._id }}
            variant={selectedId === project._id ? 'primary' : 'secondary'}
            onPress={() => onSelect(project._id)}
          />
        ))}
        {status === 'LoadingFirstPage' && (
          <Feedback loading message="Loading projects…" />
        )}
        {status === 'CanLoadMore' && (
          <Button
            title="More projects"
            variant="ghost"
            onPress={() => loadMore(20)}
          />
        )}
        <Button
          title="New project"
          icon="plus"
          variant="secondary"
          onPress={() =>
            router.push({
              pathname: '/company/[companyId]/project/new',
              params: { companyId },
            })
          }
        />
      </View>
    );
  return (
    <>
      <ChoiceRow
        label={general.name}
        detail="Built in · Work without a named project"
        checked={selectedId === general._id}
        onPress={() => onSelect(general._id)}
      />
      {status === 'LoadingFirstPage' ? (
        <Feedback loading message="Loading projects…" />
      ) : (
        results.map((project) => (
          <ChoiceRow
            key={project._id}
            label={project.name}
            detail="Named project"
            checked={selectedId === project._id}
            onPress={() => onSelect(project._id)}
          />
        ))
      )}
      {status === 'CanLoadMore' && (
        <Button
          title="Load more projects"
          variant="secondary"
          onPress={() => loadMore(20)}
        />
      )}
      {status === 'LoadingMore' && (
        <ActivityIndicator
          color={colors.primary}
          accessibilityLabel="Loading more projects"
        />
      )}
    </>
  );
}

export function EntryOrganizationSelector({
  onChange,
  initialSelection,
  preserveArchived = false,
  onLabelsChange,
  dateField,
}: {
  onChange?: (selection: EntryOrganization | null) => void;
  initialSelection?: EntryOrganization;
  preserveArchived?: boolean;
  dateField?: ReactNode;
  onLabelsChange?: (
    labels: { company: string; project: string } | null,
  ) => void;
}) {
  const [companyId, setCompanyId] = useState<Id<'companies'> | undefined>(
    initialSelection?.companyId,
  );
  const [projectId, setProjectId] = useState<Id<'projects'> | undefined>(
    initialSelection?.projectId,
  );
  const [sheet, setSheet] = useState<'company' | 'project' | null>(null);
  const company = useQuery(
    api.companies.get,
    companyId ? { companyId } : 'skip',
  );
  const { general, error, connected, retry } = useGeneralProject(company?._id);
  const requestedProject = useQuery(
    api.projects.get,
    company && projectId ? { projectId } : 'skip',
  );
  const waitingForProject = !!projectId && requestedProject === undefined;
  const requestedAvailable =
    !!requestedProject &&
    (requestedProject?.project.status === 'active' ||
      (preserveArchived &&
        requestedProject?.project._id === initialSelection?.projectId)) &&
    requestedProject.project.companyId === company?._id;
  const selection =
    company && !waitingForProject
      ? requestedAvailable
        ? requestedProject.project
        : general
      : null;
  const selectedCompanyId = company?._id;
  const selectedProjectId = selection?._id;
  const companyName = company?.name;
  const projectName = selection?.name;
  useEffect(() => {
    onLabelsChange?.(
      companyName && projectName
        ? { company: companyName, project: projectName }
        : null,
    );
  }, [companyName, projectName, onLabelsChange]);
  useEffect(() => {
    onChange?.(
      selectedCompanyId && selectedProjectId
        ? { companyId: selectedCompanyId, projectId: selectedProjectId }
        : null,
    );
  }, [selectedCompanyId, selectedProjectId, onChange]);

  const companyField = (
    <SelectionField
      label="Company"
      value={
        company?.name ??
        (companyId
          ? company === undefined
            ? 'Loading company…'
            : 'Choose another company'
          : 'Select company')
      }
      onPress={() => setSheet('company')}
    />
  );
  return (
    <View className="gap-4">
      {dateField ? (
        <FieldPair first={dateField} second={companyField} />
      ) : (
        companyField
      )}
      {company === null && companyId && (
        <Feedback
          error
          message="This company is unavailable. Choose another company."
        />
      )}
      {company && general && !waitingForProject ? (
        <View className="gap-2">
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Project"
            accessibilityValue={{ text: selection?.name ?? 'Select project' }}
            onPress={() => setSheet('project')}
          >
            <Typography variant="label">Project</Typography>
          </Pressable>
          {selection?.status === 'archived' && (
            <Button
              title={`${selection.name} (archived)`}
              icon="check"
              accessibilityRole="radio"
              accessibilityState={{ checked: true }}
              onPress={() => setSheet('project')}
            />
          )}
          <ProjectChoices
            compact
            companyId={company._id}
            general={general}
            selectedId={selection?._id}
            onSelect={(id) => setProjectId(id === general._id ? undefined : id)}
          />
        </View>
      ) : (
        <SelectionField
          label="Project"
          value={
            selection?.name ??
            (waitingForProject
              ? 'Loading project…'
              : company
                ? 'Preparing General / Adhoc…'
                : 'Select a company first')
          }
          disabled={!company || !general || waitingForProject}
          onPress={() => setSheet('project')}
        />
      )}
      {company &&
        general === null &&
        (error ? (
          <View className="gap-3">
            <Feedback error message={error} />
            <Button
              title="Retry category setup"
              variant="secondary"
              disabled={!connected}
              onPress={retry}
            />
          </View>
        ) : (
          <Feedback
            message={
              connected
                ? 'Preparing General / Adhoc…'
                : 'Reconnect to prepare General / Adhoc.'
            }
          />
        ))}
      {projectId &&
        requestedProject !== undefined &&
        !requestedAvailable &&
        selection?.isGeneral && (
          <Feedback message="This project is unavailable. General / Adhoc is selected instead." />
        )}
      {sheet === 'company' && (
        <ChoiceSheet title="Choose company" onClose={() => setSheet(null)}>
          <CompanyChoices
            selectedId={companyId}
            onAdd={() => {
              setSheet(null);
              router.push('/company/new');
            }}
            onSelect={(id) => {
              setCompanyId(id);
              setProjectId(undefined);
              setSheet(null);
            }}
          />
        </ChoiceSheet>
      )}
      {sheet === 'project' && company && general && (
        <ChoiceSheet title="Choose project" onClose={() => setSheet(null)}>
          <ProjectChoices
            companyId={company._id}
            general={general}
            selectedId={selection?._id}
            onSelect={(id) => {
              setProjectId(id === general._id ? undefined : id);
              setSheet(null);
            }}
          />
        </ChoiceSheet>
      )}
    </View>
  );
}
