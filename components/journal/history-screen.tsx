import { useEffect, useState } from 'react';
import { Image, ScrollView, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { usePaginatedQuery } from 'convex/react';
import type { FunctionArgs } from 'convex/server';
import { api } from '@/convex/_generated/api';
import type { Id } from '@/convex/_generated/dataModel';
import { useAuthSession } from '@/lib/auth-session';
import { useNavigationPreview } from '@/lib/navigation-preview';
import { Button } from '@/components/ui/button';
import { ChoiceSheet } from '@/components/ui/choice-sheet';
import { DateField } from '@/components/ui/date-field';
import { FormField } from '@/components/ui/form-field';
import { Feedback } from '@/components/ui/feedback';
import { Typography } from '@/components/ui/typography';
import { ScreenFrame } from '@/components/ui/screen-frame';
import { QueryBoundary } from '@/components/ui/query-boundary';
import { JournalRow, workDateLabel } from './journal-row';
import { FieldPair } from '@/components/ui/layout';

function monthLabel(date?: string) {
  return date
    ? new Date(`${date}T00:00:00`).toLocaleDateString(undefined, {
        month: 'long',
        year: 'numeric',
      })
    : 'Undated';
}

type Filters = Omit<
  FunctionArgs<typeof api.history.list>,
  'paginationOpts' | 'search'
>;
function Companies({
  onSelect,
  selectedId,
}: {
  onSelect: (id: Id<'companies'> | undefined, name: string) => void;
  selectedId?: Id<'companies'>;
}) {
  const page = usePaginatedQuery(
    api.companies.list,
    {},
    { initialNumItems: 20 },
  );
  return (
    <View className="flex-row flex-wrap gap-2">
      <Button
        title="All companies"
        variant={!selectedId ? 'primary' : 'secondary'}
        onPress={() => onSelect(undefined, 'All companies')}
      />
      {page.results.map((company) => (
        <Button
          key={company._id}
          title={company.name}
          variant={company._id === selectedId ? 'primary' : 'secondary'}
          onPress={() => onSelect(company._id, company.name)}
        />
      ))}
      {page.status === 'LoadingFirstPage' && (
        <Feedback loading message="Loading companies…" />
      )}
      {page.status === 'CanLoadMore' && (
        <Button
          title="More companies"
          variant="secondary"
          onPress={() => page.loadMore(20)}
        />
      )}
    </View>
  );
}
function Projects({
  companyId,
  onSelect,
  selectedId,
}: {
  companyId: Id<'companies'>;
  onSelect: (id?: Id<'projects'>, name?: string) => void;
  selectedId?: Id<'projects'>;
}) {
  const page = usePaginatedQuery(
    api.projects.list,
    { companyId },
    { initialNumItems: 20 },
  );
  return (
    <View className="flex-row flex-wrap gap-2">
      <Button
        title="All projects"
        variant={!selectedId ? 'primary' : 'secondary'}
        onPress={() => onSelect()}
      />
      {page.results.map((project) => (
        <Button
          key={project._id}
          title={`${project.name}${project.status === 'archived' ? ' (archived)' : ''}`}
          variant={project._id === selectedId ? 'primary' : 'secondary'}
          onPress={() => onSelect(project._id, project.name)}
        />
      ))}
      {page.status === 'LoadingFirstPage' && (
        <Feedback loading message="Loading projects…" />
      )}
      {page.status === 'CanLoadMore' && (
        <Button
          title="More projects"
          variant="secondary"
          onPress={() => page.loadMore(20)}
        />
      )}
    </View>
  );
}
type HistoryView = 'Timeline' | 'By company' | 'By project';
function Timeline({
  filters,
  search,
  view,
}: {
  filters: Filters;
  search: string;
  view: HistoryView;
}) {
  const { results, status, loadMore } = usePaginatedQuery(
    api.history.list,
    { ...filters, search: search || undefined },
    { initialNumItems: 5 },
  );
  const grouped =
    view === 'Timeline'
      ? results
      : [...results].sort((a, b) => {
          const aName =
            view === 'By company'
              ? a.companyName
              : `${a.companyName} · ${a.projectName}`;
          const bName =
            view === 'By company'
              ? b.companyName
              : `${b.companyName} · ${b.projectName}`;
          return aName.localeCompare(bName);
        });
  const groupLabel = (entry: (typeof results)[number]) =>
    view === 'By company'
      ? entry.companyName
      : view === 'By project'
        ? `${entry.companyName} · ${entry.projectName}`
        : monthLabel(entry.date);
  return (
    <View className="gap-3">
      {search && view === 'Timeline' && (
        <Typography variant="caption">
          Search results · most relevant first
        </Typography>
      )}
      {status === 'LoadingFirstPage' ? (
        <Feedback loading message="Loading history…" />
      ) : !results.length ? (
        <View className="items-center gap-3 py-6">
          <Image
            source={require('@/assets/mascot/joti-2d/joti-search.png')}
            style={{ width: 120, height: 120 }}
            resizeMode="contain"
            accessible={false}
          />
          <Typography variant="title">
            {search || Object.values(filters).some(Boolean)
              ? 'No matching entries'
              : 'Your history starts here'}
          </Typography>
          <Typography className="text-center">
            {search || Object.values(filters).some(Boolean)
              ? 'Try another search or clear your filters.'
              : 'Every little achievement counts. Add your first entry.'}
          </Typography>
        </View>
      ) : (
        grouped.map((entry, index) => (
          <View key={entry._id} className="gap-3">
            {(!search || view !== 'Timeline') &&
              (index === 0 ||
                groupLabel(grouped[index - 1]) !== groupLabel(entry)) && (
                <Typography variant="title" className="pt-3">
                  {groupLabel(entry)}
                </Typography>
              )}
            <JournalRow entry={entry} />
          </View>
        ))
      )}
      {status === 'CanLoadMore' && (
        <Button
          title="Load More"
          className="w-full"
          variant="secondary"
          onPress={() => loadMore(3)}
        />
      )}
      {status === 'LoadingMore' && (
        <Feedback loading message="Loading more entries…" />
      )}
    </View>
  );
}
function PrivateHistory({ initialStatus }: { initialStatus?: string }) {
  const [filters, setFilters] = useState<Filters>(
    initialStatus === 'draft' ? { status: 'draft' } : {},
  );
  const [pending, setPending] = useState<Filters>(filters);
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [view, setView] = useState<HistoryView>('Timeline');
  const [sheet, setSheet] = useState<'filters' | 'company' | 'project' | null>(
    null,
  );
  const [returnToFilters, setReturnToFilters] = useState(false);
  const [appliedNames, setAppliedNames] = useState({
    company: 'All companies',
    project: 'All projects',
  });
  const [companyName, setCompanyName] = useState('All companies');
  const [projectName, setProjectName] = useState('All projects');
  useEffect(() => {
    const timer = setTimeout(() => setQuery(search.trim()), 300);
    return () => clearTimeout(timer);
  }, [search]);
  const invalidRange = !!(
    pending.from &&
    pending.to &&
    pending.from > pending.to
  );
  function resetPending() {
    setPending({});
    setCompanyName('All companies');
    setProjectName('All projects');
  }
  function applyPending() {
    setFilters(pending);
    setAppliedNames({ company: companyName, project: projectName });
    setSheet(null);
  }
  return (
    <ScreenFrame
      title="History"
      subtitle="Look how far you’ve come."
      actions={
        <Button
          title="Export CSV"
          icon="download"
          iconOnly
          variant="secondary"
          onPress={() => router.push('/export')}
        />
      }
    >
      <View className="gap-3">
        <FormField
          label="Search entries"
          hideLabel
          leadingIcon="search"
          placeholder="Search task titles and descriptions"
          value={search}
          onChangeText={setSearch}
          maxLength={200}
        />
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: 8 }}
        >
          <Button
            title={`Filters${Object.values(filters).filter(Boolean).length ? ` · ${Object.values(filters).filter(Boolean).length}` : ''}`}
            accessibilityLabel="Date & filters"
            icon="sliders-horizontal"
            onPress={() => {
              setPending(filters);
              setCompanyName(appliedNames.company);
              setProjectName(appliedNames.project);
              setSheet('filters');
            }}
          />
          <Button
            title={filters.companyId ? appliedNames.company : 'Company'}
            variant="secondary"
            onPress={() => {
              setPending(filters);
              setReturnToFilters(false);
              setSheet('company');
            }}
          />
          <Button
            title={filters.projectId ? appliedNames.project : 'Project'}
            variant="secondary"
            onPress={() => {
              setPending(filters);
              setReturnToFilters(false);
              setSheet(filters.companyId ? 'project' : 'company');
            }}
          />
        </ScrollView>
        <View className="flex-row flex-wrap gap-1 rounded-pill border border-border bg-surface p-1">
          {(['Timeline', 'By company', 'By project'] as const).map((mode) => (
            <Button
              key={mode}
              title={mode}
              className="grow border-transparent"
              style={{ paddingHorizontal: 8 }}
              accessibilityState={{ selected: view === mode }}
              variant={view === mode ? 'primary' : 'ghost'}
              onPress={() => setView(mode)}
            />
          ))}
        </View>
        <Button
          title="Add Entry"
          icon="plus"
          variant="ghost"
          className="self-end"
          onPress={() => router.push('/add-entry')}
        />
        {(filters.from || filters.to || filters.category || filters.status) && (
          <Typography variant="caption">
            {[
              filters.from ? `From ${workDateLabel(filters.from)}` : '',
              filters.to ? `To ${workDateLabel(filters.to)}` : '',
              filters.category,
              filters.status,
            ]
              .filter(Boolean)
              .join(' · ')}
          </Typography>
        )}
        {(query || Object.values(filters).some(Boolean)) && (
          <Button
            title="Clear search and filters"
            variant="ghost"
            onPress={() => {
              setSearch('');
              setQuery('');
              setFilters({});
              setAppliedNames({
                company: 'All companies',
                project: 'All projects',
              });
              setCompanyName('All companies');
              setProjectName('All projects');
            }}
          />
        )}
      </View>
      <Timeline
        key={JSON.stringify([filters, query])}
        filters={filters}
        search={query}
        view={view}
      />
      {sheet && (
        <ChoiceSheet
          title={
            sheet === 'company'
              ? 'Company'
              : sheet === 'project'
                ? 'Project'
                : 'History filters'
          }
          onClose={() => setSheet(null)}
          headerAction={
            sheet === 'filters' ? (
              <Button
                title="Reset all"
                variant="ghost"
                onPress={resetPending}
              />
            ) : undefined
          }
          footer={
            sheet === 'filters' ? (
              <Button
                title="Show entries"
                className="min-h-[56px] w-full"
                disabled={invalidRange}
                onPress={applyPending}
              />
            ) : undefined
          }
        >
          {sheet === 'company' ? (
            <Companies
              onSelect={(id, name) => {
                const next = {
                  ...pending,
                  companyId: id,
                  projectId: undefined,
                };
                setPending(next);
                if (!returnToFilters) {
                  setFilters(next);
                  setAppliedNames({ company: name, project: 'All projects' });
                }
                setCompanyName(name);
                setProjectName('All projects');
                setSheet(returnToFilters ? 'filters' : null);
              }}
            />
          ) : sheet === 'project' && pending.companyId ? (
            <Projects
              companyId={pending.companyId}
              onSelect={(id, name) => {
                const next = { ...pending, projectId: id };
                setPending(next);
                if (!returnToFilters) {
                  setFilters(next);
                  setAppliedNames((previous) => ({
                    ...previous,
                    project: name ?? 'All projects',
                  }));
                }
                setProjectName(name ?? 'All projects');
                setSheet(returnToFilters ? 'filters' : null);
              }}
            />
          ) : (
            <>
              <Typography variant="label">Company</Typography>
              <Companies
                selectedId={pending.companyId}
                onSelect={(id, name) => {
                  setPending({
                    ...pending,
                    companyId: id,
                    projectId: undefined,
                  });
                  setCompanyName(name);
                  setProjectName('All projects');
                }}
              />
              <Typography variant="label">Project</Typography>
              {pending.companyId ? (
                <Projects
                  companyId={pending.companyId}
                  selectedId={pending.projectId}
                  onSelect={(id, name) => {
                    setPending({ ...pending, projectId: id });
                    setProjectName(name ?? 'All projects');
                  }}
                />
              ) : (
                <Typography variant="caption">
                  Choose a company to filter projects.
                </Typography>
              )}
              <FieldPair
                first={
                  <DateField
                    onBlur={() => {}}
                    label="From"
                    value={pending.from ?? ''}
                    onChange={(from) =>
                      setPending({ ...pending, from: from || undefined })
                    }
                  />
                }
                second={
                  <DateField
                    onBlur={() => {}}
                    label="To"
                    value={pending.to ?? ''}
                    onChange={(to) =>
                      setPending({ ...pending, to: to || undefined })
                    }
                  />
                }
              />
              {invalidRange && (
                <Feedback
                  error
                  message="End date must be on or after the start date."
                />
              )}
              <Typography variant="label">Impact category</Typography>
              <View className="flex-row flex-wrap gap-2">
                {(['all', 'technical', 'business', 'people'] as const).map(
                  (category) => (
                    <Button
                      key={category}
                      title={category[0].toUpperCase() + category.slice(1)}
                      variant={
                        (pending.category ?? 'all') === category
                          ? 'primary'
                          : 'secondary'
                      }
                      accessibilityRole="radio"
                      accessibilityState={{
                        selected: (pending.category ?? 'all') === category,
                      }}
                      onPress={() =>
                        setPending({
                          ...pending,
                          category: category === 'all' ? undefined : category,
                        })
                      }
                    />
                  ),
                )}
              </View>
              <Typography variant="label">Entry status</Typography>
              <View className="flex-row flex-wrap gap-1 rounded-pill border border-border bg-background p-1">
                {(['all', 'completed', 'draft'] as const).map((status) => (
                  <Button
                    key={status}
                    title={status[0].toUpperCase() + status.slice(1)}
                    className="grow border-transparent"
                    variant={
                      (pending.status ?? 'all') === status
                        ? 'primary'
                        : 'secondary'
                    }
                    accessibilityRole="radio"
                    accessibilityState={{
                      selected: (pending.status ?? 'all') === status,
                    }}
                    onPress={() =>
                      setPending({
                        ...pending,
                        status: status === 'all' ? undefined : status,
                      })
                    }
                  />
                ))}
              </View>
            </>
          )}
        </ChoiceSheet>
      )}
    </ScreenFrame>
  );
}
export function HistoryScreen() {
  const params = useLocalSearchParams<{ status?: string }>();
  const { isAuthenticated } = useAuthSession();
  const { isPreview } = useNavigationPreview();
  return (
    <QueryBoundary title="History">
      {isAuthenticated && !isPreview ? (
        <PrivateHistory
          key={params.status ?? 'all'}
          initialStatus={params.status}
        />
      ) : (
        <ScreenFrame title="History">
          <Feedback message="Sign in to search your private work history." />
        </ScreenFrame>
      )}
    </QueryBoundary>
  );
}
