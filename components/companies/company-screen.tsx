import { EntryList } from '@/components/journal/entry-list';
import { useRef, useState } from 'react';
import { ActivityIndicator, Alert, Image, Pressable, View } from 'react-native';
import { router } from 'expo-router';
import {
  useConvexConnectionState,
  useMutation,
  usePaginatedQuery,
  useQuery,
} from 'convex/react';
import { api } from '@/convex/_generated/api';
import type { Doc, Id } from '@/convex/_generated/dataModel';
import { useAuthSession } from '@/lib/auth-session';
import { useNavigationPreview } from '@/lib/navigation-preview';
import { useTheme } from '@/lib/theme';
import { requestErrorMessage } from '@/lib/request-errors';
import { companyInitials, employmentDates } from '@/lib/company-presentation';
import { layout } from '@/constants/design-tokens';
import { AnimatedIcon } from '@/components/ui/animated-icon';
import { Button } from '@/components/ui/button';
import { Card, ROW_INSET_STYLE } from '@/components/ui/layout';
import { Typography } from '@/components/ui/typography';
import { QueryBoundary } from '@/components/ui/query-boundary';
import { Feedback } from '@/components/ui/feedback';
import { CompanyForm } from './company-form';
import { CompanyProjects } from '@/components/projects/company-projects';
import { ScreenFrame } from '@/components/ui/screen-frame';
import { StatusBadge } from '@/components/ui/status-badge';

type CompanyScreenProps =
  | { mode: 'list' }
  | { mode: 'create' }
  | { mode: 'detail' | 'edit'; companyId: string };

function companyLocation(companyId: Id<'companies'>) {
  return { pathname: '/company/[companyId]' as const, params: { companyId } };
}

function backToCompanies() {
  if (router.canGoBack()) router.back();
  else router.replace('/companies');
}

function ConnectionNotice() {
  const { isWebSocketConnected } = useConvexConnectionState();
  return isWebSocketConnected ? null : (
    <Feedback message="Connecting… Check your internet connection. Displayed information may be out of date." />
  );
}

export function CompanyScreen(props: CompanyScreenProps) {
  const { isPreview } = useNavigationPreview();
  const { isAuthenticated } = useAuthSession();
  const title = {
    list: 'Companies',
    create: 'Add company',
    detail: 'Company',
    edit: 'Edit company',
  }[props.mode];
  const onBack = props.mode === 'list' ? undefined : backToCompanies;
  if (isPreview || !isAuthenticated)
    return (
      <ScreenFrame title={title} onBack={onBack}>
        <Feedback message="Sign in to manage your companies. Design preview does not access private records." />
      </ScreenFrame>
    );
  return (
    <QueryBoundary
      title={title}
      onBack={onBack}
      key={
        'companyId' in props ? `${props.mode}-${props.companyId}` : props.mode
      }
    >
      {props.mode === 'list' ? (
        <ScreenFrame
          title={title}
          subtitle="Your work history, in one place."
          actions={
            <Button
              title="Add company"
              icon="plus"
              iconOnly
              variant="secondary"
              onPress={() => router.push('/company/new')}
            />
          }
        >
          <ConnectionNotice />
          <CompanyList />
        </ScreenFrame>
      ) : props.mode === 'create' ? (
        <ScreenFrame title={title} onBack={onBack}>
          <ConnectionNotice />
          <CreateCompany />
        </ScreenFrame>
      ) : props.companyId ? (
        <ExistingCompany
          companyId={props.companyId as Id<'companies'>}
          mode={props.mode}
        />
      ) : (
        <ScreenFrame title={title} onBack={onBack}>
          <Feedback error message="This company is unavailable." />
        </ScreenFrame>
      )}
    </QueryBoundary>
  );
}

function CompanyAvatar({
  name,
  large = false,
}: {
  name: string;
  large?: boolean;
}) {
  return (
    <View
      className={`${large ? 'h-16 w-16' : 'h-12 w-12'} shrink-0 items-center justify-center rounded-card bg-elevated`}
      accessible={false}
      importantForAccessibility="no-hide-descendants"
    >
      <Typography variant={large ? 'title' : 'label'} className="text-link">
        {companyInitials(name)}
      </Typography>
    </View>
  );
}

function CompanyEmpty() {
  return (
    <Card className="items-center gap-6 py-8">
      <Image
        source={require('@/assets/mascot/joti-2d/joti-organize.png')}
        style={{
          width: layout.spacing[16] * 3,
          height: layout.spacing[16] * 3,
        }}
        resizeMode="contain"
        accessible={false}
      />
      <Typography
        variant="title"
        accessibilityRole="header"
        className="text-center"
      >
        Add your first company.
      </Typography>
      <Button
        title="Add company"
        icon="plus"
        className="self-center"
        onPress={() => router.push('/company/new')}
      />
    </Card>
  );
}

function CompanyList() {
  const { results, status, loadMore } = usePaginatedQuery(
    api.companies.list,
    {},
    { initialNumItems: 20 },
  );
  const { colors } = useTheme();
  if (status === 'LoadingFirstPage')
    return <Feedback loading message="Loading your companies…" />;
  if (results.length === 0) return <CompanyEmpty />;
  const current = results.filter(
    (company) =>
      company.startDate &&
      !company.endDate &&
      new Date(`${company.startDate}T00:00:00`) <= new Date(),
  );
  const other = results.filter((company) => !current.includes(company));
  return (
    <View className="gap-6">
      {[
        { label: 'Current', companies: current, featured: true },
        {
          label: current.length ? 'Previous' : 'Work history',
          companies: other,
          featured: false,
        },
      ]
        .filter((group) => group.companies.length > 0)
        .map((group) => (
          <View key={group.label} className="gap-3">
            {!group.featured && (
              <Typography variant="title" accessibilityRole="header">
                {group.label}
              </Typography>
            )}
            {group.companies.map((company) => (
              <Pressable
                key={company._id}
                accessibilityRole="button"
                accessibilityLabel={`View ${company.name}`}
                accessibilityHint="Opens company details."
                style={group.featured ? undefined : ROW_INSET_STYLE}
                onPress={() => router.push(companyLocation(company._id))}
                className={`min-h-touch gap-4 rounded-[28px] active:bg-elevated ${group.featured ? 'border-0 bg-success/15 p-5' : 'flex-row items-center border border-border bg-surface py-5'}`}
              >
                {({ pressed }) => (
                  <>
                    {group.featured ? (
                      <View className="flex-row items-center justify-between">
                        <StatusBadge label="Current" tone="success" />
                        <View className="h-10 w-10 items-center justify-center rounded-full bg-surface">
                          <AnimatedIcon name="chevron-right" active={pressed} />
                        </View>
                      </View>
                    ) : (
                      <CompanyAvatar name={company.name} />
                    )}
                    <View
                      className={group.featured ? 'gap-2 pb-2' : 'flex-1 gap-1'}
                    >
                      <Typography variant={group.featured ? 'heading' : 'lead'}>
                        {company.name}
                      </Typography>
                      {!!company.jobTitle && (
                        <Typography className="text-muted">
                          {company.jobTitle}
                        </Typography>
                      )}
                      <Typography variant="caption">
                        {employmentDates(company)}
                      </Typography>
                    </View>
                    {!group.featured && (
                      <AnimatedIcon
                        name="chevron-right"
                        size={20}
                        active={pressed}
                      />
                    )}
                  </>
                )}
              </Pressable>
            ))}
          </View>
        ))}
      <Button
        title="Add a company"
        icon="plus"
        variant="secondary"
        className="min-h-16 w-full border-dashed bg-transparent"
        onPress={() => router.push('/company/new')}
      />
      {status === 'CanLoadMore' && (
        <Button
          title="Load more companies"
          variant="secondary"
          onPress={() => loadMore(20)}
        />
      )}
      {status === 'LoadingMore' && (
        <ActivityIndicator
          accessibilityLabel="Loading more companies"
          color={colors.primary}
        />
      )}
    </View>
  );
}

function CreateCompany() {
  const create = useMutation(api.companies.create);
  const companies = usePaginatedQuery(
    api.companies.list,
    {},
    { initialNumItems: 1 },
  );
  const firstCompany =
    companies.status === 'Exhausted' && !companies.results.length;
  return (
    <>
      {firstCompany && (
        <Card className="flex-row items-center border-0 bg-success/15">
          <Image
            source={require('@/assets/mascot/joti-2d/joti-organize.png')}
            style={{ width: 68, height: 68 }}
            resizeMode="contain"
            accessible={false}
          />
          <View className="min-w-0 flex-1 gap-1">
            <Typography variant="lead">Your first company</Typography>
            <Typography className="text-muted">
              Add where you work to organize your journal.
            </Typography>
          </View>
        </Card>
      )}
      <CompanyForm
        onSave={(values) => create(values)}
        onSaved={(id) => router.replace(companyLocation(id))}
        showGeneralNotice
      />
    </>
  );
}

function ExistingCompany({
  companyId,
  mode,
}: {
  companyId: Id<'companies'>;
  mode: 'detail' | 'edit';
}) {
  const company = useQuery(api.companies.get, { companyId });
  const update = useMutation(api.companies.update);
  const title = mode === 'edit' ? 'Edit company' : (company?.name ?? 'Company');
  if (company && mode === 'detail') return <CompanyDetails company={company} />;
  return (
    <ScreenFrame title={title} onBack={backToCompanies}>
      <ConnectionNotice />
      {company === undefined ? (
        <Feedback loading message="Loading company…" />
      ) : company === null ? (
        <View className="gap-4">
          <Feedback message="This company is unavailable. It may have been deleted." />
          <Button
            title="Back to companies"
            variant="secondary"
            onPress={() => router.replace('/companies')}
          />
        </View>
      ) : (
        <CompanyForm
          key={company._id}
          initialValues={company}
          submitLabel="Save changes"
          onSave={async (values) => {
            await update({ companyId, ...values });
            return companyId;
          }}
          onSaved={(id) => router.dismissTo(companyLocation(id))}
        />
      )}
    </ScreenFrame>
  );
}

function CompanyDetails({ company }: { company: Doc<'companies'> }) {
  const remove = useMutation(api.companies.remove);
  const { isWebSocketConnected } = useConvexConnectionState();
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const pending = useRef(false);

  async function deleteCompany() {
    if (pending.current) return;
    pending.current = true;
    setDeleting(true);
    setError(null);
    try {
      await remove({ companyId: company._id });
      router.dismissTo('/companies');
    } catch (cause) {
      setError(requestErrorMessage(cause));
    } finally {
      pending.current = false;
      setDeleting(false);
    }
  }

  return (
    <ScreenFrame
      title="Company"
      onBack={backToCompanies}
      actions={
        <>
          <Button
            title="Edit company"
            icon="pencil"
            iconOnly
            variant="secondary"
            disabled={deleting}
            onPress={() =>
              router.push({
                pathname: '/company/[companyId]/edit',
                params: { companyId: company._id },
              })
            }
          />
          <Button
            title="Delete company"
            icon="trash-2"
            iconOnly
            variant="secondary"
            disabled={deleting || !isWebSocketConnected}
            loading={deleting}
            onPress={() =>
              Alert.alert(
                'Delete company?',
                `This permanently deletes ${company.name}. Companies with named projects or saved work cannot be deleted.`,
                [
                  { text: 'Cancel', style: 'cancel' },
                  {
                    text: 'Delete',
                    style: 'destructive',
                    onPress: () => void deleteCompany(),
                  },
                ],
              )
            }
          />
        </>
      }
    >
      <Card className="gap-4 border-0 bg-success/15 py-6">
        <View className="gap-3">
          <Typography variant="heading" accessibilityRole="header">
            {company.name}
          </Typography>
          <Typography>{company.jobTitle ?? 'Job title not added'}</Typography>
          <View className="flex-row flex-wrap">
            <StatusBadge label={employmentDates(company)} />
          </View>
        </View>
      </Card>
      {error && <Feedback error message={error} />}
      {deleting && <Feedback message="Deleting company…" />}
      <CompanyProjects companyId={company._id} />
      <View className="gap-3">
        <Typography variant="title" accessibilityRole="header">
          Entries
        </Typography>
        <EntryList companyId={company._id} />
      </View>
    </ScreenFrame>
  );
}
