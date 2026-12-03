/** Offline layout review of actual component trees, with synthetic private data.
 * Run with Jest's --testMatch override. HTML approximates native flex layout;
 * it does not establish Android font, keyboard, or navigation fidelity.
 */
/* eslint-disable react/jsx-key -- These fixtures are rendered individually, never as a React list. */
/// <reference types="node" />
import fs from 'node:fs';
import path from 'node:path';
import { useEffect, type ReactElement, type ReactNode } from 'react';
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from '@testing-library/react-native';
import { Dimensions, StyleSheet } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { getFunctionName } from 'convex/server';
import { useQuery, usePaginatedQuery } from 'convex/react';
import { ThemeProvider, useTheme } from '@/lib/theme';
import SignInScreen from '@/app/(auth)/sign-in';
import SettingsScreen from '@/app/(protected)/(tabs)/settings';
import { DashboardScreen } from '@/components/journal/dashboard-screen';
import { HistoryScreen } from '@/components/journal/history-screen';
import { CompanyScreen } from '@/components/companies/company-screen';
import { ProjectScreen } from '@/components/projects/project-screen';
import { EntryDetailScreen } from '@/components/journal/entry-detail-screen';
import { EntryForm } from '@/components/journal/entry-form';
import { EntryEditorScreen } from '@/components/journal/entry-editor-screen';
import { ExportScreen } from '@/components/journal/export-screen';
import { TrashScreen } from '@/components/journal/trash-screen';
import { ScreenFrame } from '@/components/ui/screen-frame';
import { StatusBadge } from '@/components/ui/status-badge';
import { Evidence } from '@/components/journal/evidence';
import type { Doc, Id } from '@/convex/_generated/dataModel';

const mockPreventRemove = jest.fn();
jest.mock('expo-router', () => ({
  ...jest.requireActual('expo-router'),
  router: {
    push: jest.fn(),
    back: jest.fn(),
    replace: jest.fn(),
    canGoBack: () => true,
  },
  usePreventRemove: (...args: unknown[]) => mockPreventRemove(...args),
  useLocalSearchParams: () => ({}),
}));
jest.mock('@/hooks/use-entry-autosave', () => ({
  useEntryAutosave: () => ({
    state: {
      entry: mockDraft,
      phase: 'failed',
      error:
        'Could not save your latest changes. Check your connection and retry.',
    },
    queue: {
      dirty: true,
      dispose: jest.fn(),
      flush: jest.fn(),
      retry: jest.fn(),
      finish: jest.fn(),
    },
    change: jest.fn(),
    connected: true,
  }),
}));
jest.mock('@/lib/auth-session', () => ({
  useAuthSession: () => ({ isAuthenticated: true }),
}));
jest.mock('@/lib/navigation-preview', () => ({
  useNavigationPreview: () => ({ isPreview: false }),
}));
jest.mock('@/hooks/use-reduced-motion', () => ({
  useReducedMotion: () => true,
}));
jest.mock('@convex-dev/auth/react', () => ({
  useAuthToken: () => 'synthetic-review-token',
}));
jest.mock('expo-image-picker', () => ({ launchImageLibraryAsync: jest.fn() }));
jest.mock('@/lib/export-file', () => ({ deliverCsv: jest.fn() }));
jest.mock('convex/react', () => ({
  useQuery: jest.fn(),
  usePaginatedQuery: jest.fn(),
  useMutation: () => jest.fn(),
  useConvex: () => ({}),
  useConvexConnectionState: () => ({ isWebSocketConnected: true }),
}));
jest.mock('@/assets/mascot/joti-2d/joti-welcome.png', () => ({
  uri: 'assets/mascot/joti-2d/joti-welcome.png',
}));
jest.mock('@/assets/mascot/joti-2d/joti-organize.png', () => ({
  uri: 'assets/mascot/joti-2d/joti-organize.png',
}));
jest.mock('@/assets/mascot/joti-2d/joti-rest.png', () => ({
  uri: 'assets/mascot/joti-2d/joti-rest.png',
}));
jest.mock('@/assets/mascot/joti-2d/joti-celebrate.png', () => ({
  uri: 'assets/mascot/joti-2d/joti-celebrate.png',
}));
jest.mock('@/assets/mascot/joti-2d/joti-retry.png', () => ({
  uri: 'assets/mascot/joti-2d/joti-retry.png',
}));

const company: Doc<'companies'> = {
  _id: 'company' as Id<'companies'>,
  _creationTime: 1,
  userId: 'user' as Id<'users'>,
  name: 'Brightline Co.',
  jobTitle: 'Frontend Developer',
  startDate: '2024-03-01',
  createdAt: 1,
  updatedAt: 1,
};
const project: Doc<'projects'> = {
  _id: 'project' as Id<'projects'>,
  _creationTime: 1,
  userId: company.userId,
  companyId: company._id,
  name: 'Payments revamp',
  description:
    'Rebuilding checkout and payment flows for fewer failures and clearer errors.',
  isGeneral: false,
  status: 'active',
  createdAt: 1,
  updatedAt: 1,
};
const general = {
  ...project,
  _id: 'general' as Id<'projects'>,
  name: 'General / Adhoc',
  isGeneral: true,
};
const entry = {
  _id: 'entry' as Id<'entries'>,
  _creationTime: 1,
  userId: company.userId,
  companyId: company._id,
  projectId: project._id,
  date: '2026-12-01',
  task: 'Fixed checkout retry loop',
  whatIDid:
    'Traced duplicate-charge reports to a retry loop in the checkout form and added idempotency keys to the payment request.',
  whoItHelped: 'Customers and the Support team',
  companyImpact:
    'Stopped duplicate charges at checkout and cut related support tickets.',
  impactCategories: ['technical', 'business'],
  impactStatus: 'known',
  impactMetrics: '−32% failed checkouts in week one',
  notesAndPraise:
    'Ana from Support: “Tickets about double charges dropped to almost zero this week.”',
  status: 'completed',
  revision: 1,
  createdAt: 1,
  updatedAt: 1,
  companyName: company.name,
  projectName: project.name,
} satisfies Doc<'entries'> & { companyName: string; projectName: string };
const draft = {
  ...entry,
  _id: 'draft' as Id<'entries'>,
  task: 'Onboarding checklist cleanup',
  status: 'draft' as const,
};
const mockDraft = draft;
let empty = false;
let includeEvidence = false;
let reviewTheme: 'light' | 'dark' = 'light';
function data() {
  jest.mocked(useQuery).mockImplementation((...queryArgs) => {
    const [ref, args] = queryArgs;
    if (args === 'skip') return undefined;
    switch (getFunctionName(ref)) {
      case 'users:profile':
        return { name: 'Loki', email: 'review@example.test' };
      case 'history:dashboard':
        return {
          hasCompany: !empty,
          total: empty ? 0 : 55,
          draft: empty ? null : draft,
          moreDrafts: true,
          recent: [entry],
          context: entry,
        };
      case 'companies:get':
        return company;
      case 'projects:get':
        return { company, project };
      case 'projects:general':
        return general;
      case 'entries:get':
        return { entry, company, project };
      case 'attachments:list':
        return includeEvidence
          ? ['checkout-errors.png', 'support-chart.png'].map(
              (fileName, index) => ({
                _id: `image-${index}`,
                entryId: entry._id,
                userId: company.userId,
                fileName,
                mimeType: 'image/png',
                fileSize: 120000,
                createdAt: 1,
              }),
            )
          : [];
      default:
        return undefined;
    }
  });
  jest.mocked(usePaginatedQuery).mockImplementation((ref, args) => ({
    results: empty
      ? []
      : getFunctionName(ref) === 'companies:list'
        ? [
            company,
            {
              ...company,
              _id: 'past',
              name: 'Corefield Studio',
              endDate: '2023-12-01',
              startDate: '2021-01-01',
            },
          ]
        : getFunctionName(ref) === 'projects:list'
          ? [project]
          : getFunctionName(ref) === 'trash:list'
            ? [{ ...draft, deletedAt: Date.now() - 6 * 86400000 }]
            : (args as { status?: string }).status === 'draft'
              ? [draft, { ...draft, _id: 'draft2', task: 'Sprint demo notes' }]
              : [
                  entry,
                  {
                    ...entry,
                    _id: 'entry2',
                    task: 'Ran accessibility review',
                    date: '2026-11-30',
                  },
                ],
    status: 'Exhausted',
    loadMore: jest.fn(),
    isLoading: false,
  }));
}

type Tree =
  | string
  | number
  | null
  | { type: string; props: Record<string, unknown>; children?: Tree[] | null };
const escape = (value: unknown) =>
  String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('"', '&quot;');
const cssName = (key: string) =>
  key.replace(/[A-Z]/g, (s) => `-${s.toLowerCase()}`);
function html(tree: Tree | Tree[], insideText = false): string {
  if (Array.isArray(tree))
    return tree.map((item) => html(item, insideText)).join('');
  if (tree === null) return '';
  if (typeof tree !== 'object') return escape(tree);
  const { type, props, children } = tree;
  const style = StyleSheet.flatten(props.style as never) as
    Record<string, unknown> | undefined;
  const text = type === 'Text';
  const styles: Record<string, unknown> = {
    display: 'flex',
    flexDirection: 'column',
    position: 'relative',
    flexShrink: 0,
    minWidth: 0,
    boxSizing: 'border-box',
    borderStyle: 'solid',
    borderWidth: 0,
    ...(text
      ? { display: 'block', whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }
      : {}),
    ...style,
  };
  if (insideText) styles.display = 'inline';
  for (const prefix of ['padding', 'margin']) {
    for (const [axis, sides] of [
      ['Horizontal', ['Left', 'Right']],
      ['Vertical', ['Top', 'Bottom']],
    ] as const) {
      if (styles[prefix + axis] !== undefined)
        for (const side of sides) styles[prefix + side] = styles[prefix + axis];
      delete styles[prefix + axis];
    }
  }
  if ((styles.flex || styles.flexGrow) && styles.minHeight === undefined)
    styles.minHeight = 0;
  if (type === 'Modal')
    Object.assign(styles, { position: 'fixed', inset: 0, zIndex: 10 });
  if (type === 'ScrollView' || type === 'RCTScrollView') {
    styles.overflow = 'auto';
    styles.minHeight = 0;
  }
  if (
    props.contentContainerStyle &&
    children?.[0] &&
    typeof children[0] === 'object'
  )
    children[0].props.style = [
      children[0].props.style,
      props.contentContainerStyle,
    ];
  if (props.horizontal && children?.[0] && typeof children[0] === 'object') {
    const child = children[0];
    child.props.style = [child.props.style, { flexDirection: 'row' }];
  }
  const unitless = new Set([
    'flex',
    'flexGrow',
    'flexShrink',
    'opacity',
    'zIndex',
    'fontWeight',
    'aspectRatio',
  ]);
  const css = Object.entries(styles)
    .filter(
      ([key, value]) =>
        value !== undefined &&
        value !== null &&
        typeof value !== 'object' &&
        !['transform', 'shadowColor', 'elevation'].includes(key),
    )
    .map(
      ([key, value]) =>
        `${cssName(key)}:${typeof value === 'number' && value !== 0 && !unitless.has(key) ? `${value}px` : value}`,
    )
    .join(';');
  const attr = `style="${escape(css)}" data-native="${type}" data-label="${escape(props.accessibilityLabel)}"`;
  if (type === 'Image') {
    const source = props.source as { uri?: string } | undefined;
    const asset = source?.uri?.startsWith('assets/')
      ? path.resolve(source.uri).replaceAll('\\', '/')
      : undefined;
    return asset
      ? `<img ${attr} src="file:///${escape(asset)}" style="${escape(css)};object-fit:contain">`
      : `<div ${attr}></div>`;
  }
  if (type === 'TextInput')
    return `<div ${attr}>${escape(props.value || props.placeholder)}</div>`;
  if (type.startsWith('RNSVG')) {
    if (type === 'RNSVGSvgView')
      return `<svg width="${props.bbWidth || 22}" height="${props.bbHeight || 22}" viewBox="0 0 24 24" fill="none" stroke="${escape(props.stroke || 'currentColor')}" stroke-width="2">${(children || []).map((child) => html(child)).join('')}</svg>`;
    if (type === 'RNSVGPath') return `<path d="${escape(props.d)}"/>`;
    if (type === 'RNSVGCircle')
      return `<circle cx="${props.cx}" cy="${props.cy}" r="${props.r}"/>`;
    if (type === 'RNSVGRect')
      return `<rect x="${props.x || 0}" y="${props.y || 0}" width="${props.width}" height="${props.height}" rx="${props.rx || 0}"/>`;
    return (children || []).map((child) => html(child)).join('');
  }
  return `<${text ? 'span' : 'div'} ${attr}>${(children || []).map((child) => html(child, text)).join('')}</${text ? 'span' : 'div'}>`;
}
function ReviewTheme({ children }: { children: ReactNode }) {
  const { setPreference } = useTheme();
  useEffect(() => setPreference(reviewTheme), [setPreference]);
  return children;
}
function Wrapper({ children }: { children: ReactNode }) {
  return (
    <SafeAreaProvider
      initialMetrics={{
        frame: { x: 0, y: 0, width: 390, height: 844 },
        insets: { top: 0, left: 0, right: 0, bottom: 0 },
      }}
    >
      <ThemeProvider>
        <ReviewTheme>{children}</ReviewTheme>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}
const noop = () => {};
function FormReview() {
  return (
    <ScreenFrame
      title="New entry"
      subtitle="Step of 3"
      onBack={noop}
      backIcon="x"
      actions={<StatusBadge label="Saved" tone="success" />}
    >
      <EntryForm
        initialValues={entry}
        initialOrganization={entry}
        existing
        onChange={noop}
        onOrganizationChange={noop}
        onComplete={noop}
        onDone={noop}
        onDiscard={noop}
        evidence={<Evidence entryId={entry._id} editable />}
      />
    </ScreenFrame>
  );
}
const output = path.resolve('.expo/design-review');
test('exports real styled component trees for offline visual review', async () => {
  fs.mkdirSync(output, { recursive: true });
  const cases: [string, ReactElement, (() => Promise<void>)?][] = [
    ['welcome', <SignInScreen />],
    ['home', <DashboardScreen />],
    ['home-empty', <DashboardScreen />],
    ['history', <HistoryScreen />],
    [
      'filters',
      <HistoryScreen />,
      async () => {
        await fireEvent.press(
          screen.getByRole('button', { name: 'Date & filters' }),
        );
      },
    ],
    ['companies', <CompanyScreen mode="list" />],
    ['company', <CompanyScreen mode="detail" companyId={company._id} />],
    ['company-create', <CompanyScreen mode="create" />],
    ['company-edit', <CompanyScreen mode="edit" companyId={company._id} />],
    ['project', <ProjectScreen mode="detail" projectId={project._id} />],
    ['project-create', <ProjectScreen mode="create" companyId={company._id} />],
    ['project-edit', <ProjectScreen mode="edit" projectId={project._id} />],
    ['task', <FormReview />],
    [
      'impact',
      <FormReview />,
      async () => {
        await fireEvent.press(
          screen.getByRole('button', { name: '2. Impact' }),
        );
      },
    ],
    [
      'notes',
      <FormReview />,
      async () => {
        await fireEvent.press(
          screen.getByRole('button', { name: '3. Notes and evidence' }),
        );
      },
    ],
    ['entry', <EntryDetailScreen entryId={entry._id} />],
    ['completed', <EntryDetailScreen entryId={entry._id} completed />],
    ['settings', <SettingsScreen />],
    ['trash', <TrashScreen />],
    ['export', <ExportScreen />],
    [
      'save-failed',
      <EntryEditorScreen entryId={entry._id} />,
      async () => {
        const callback = mockPreventRemove.mock.calls.at(-1)?.[1] as (event: {
          repeat: () => void;
        }) => void;
        await act(() => callback({ repeat: noop }));
      },
    ],
  ];
  for (const scheme of ['light', 'dark'] as const) {
    reviewTheme = scheme;
    for (const width of [390, 320]) {
      await act(async () =>
        Dimensions.set({
          window: { width, height: 844, scale: 1, fontScale: 1 },
        }),
      );
      for (const [name, element, interact] of cases) {
        empty = name === 'home-empty' || name === 'company-create';
        includeEvidence = name === 'notes' || name === 'entry';
        data();
        const result = await render(element, { wrapper: Wrapper });
        if (interact) await interact();
        for (const img of screen.queryAllByLabelText(/^Evidence: /))
          await fireEvent(img, 'load');
        const modal = screen.queryByTestId('choice-sheet');
        if (modal) await fireEvent(modal, 'show');
        const tree = result.toJSON() as Tree | Tree[];
        const filename = `${name}${scheme === 'dark' ? '-dark' : ''}-${width}`;
        fs.writeFileSync(
          path.join(output, `${filename}.json`),
          JSON.stringify(tree, null, 2),
        );
        const fonts = [400, 500, 600, 700]
          .map((weight) => {
            const label = (
              {
                400: 'Regular',
                500: 'Medium',
                600: 'SemiBold',
                700: 'Bold',
              } as Record<number, string>
            )[weight];
            const family = `Inter_${weight}${label}`;
            const src = path
              .resolve(
                `node_modules/@expo-google-fonts/inter/${weight}${label}/${family}.ttf`,
              )
              .replaceAll('\\', '/');
            return `@font-face{font-family:${family};src:url('file:///${src}');font-weight:${weight}}`;
          })
          .join('');
        fs.writeFileSync(
          path.join(output, `${filename}.html`),
          `<!doctype html><meta charset="utf-8"><style>${fonts}html,body{margin:0;width:${width}px;height:844px;font-family:Inter_400Regular,Arial}body>div{height:100%}span{font-size:16px}::-webkit-scrollbar{display:none}</style>${html(tree)}`,
        );
        await cleanup();
      }
    }
  }
}, 120000);
