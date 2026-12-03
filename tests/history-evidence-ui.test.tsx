import {
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native';
import { Alert } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { getFunctionName } from 'convex/server';
import { useQuery, usePaginatedQuery } from 'convex/react';
import * as ImagePicker from 'expo-image-picker';
import { router } from 'expo-router';
import { ThemeProvider } from '@/lib/theme';
import { DashboardScreen } from '@/components/journal/dashboard-screen';
import { HistoryScreen } from '@/components/journal/history-screen';
import { Evidence } from '@/components/journal/evidence';
import type { Doc, Id } from '@/convex/_generated/dataModel';

jest.mock('@convex-dev/auth/react', () => ({
  useAuthToken: () => 'private-token',
}));
jest.mock('expo-image-picker', () => {
  process.env.EXPO_PUBLIC_CONVEX_SITE_URL = 'https://example.convex.site';
  return { launchImageLibraryAsync: jest.fn() };
});
jest.mock('expo-router', () => ({
  ...jest.requireActual('expo-router'),
  router: { push: jest.fn() },
  useLocalSearchParams: () => ({}),
}));
let mockPreview = false;
jest.mock('@/lib/auth-session', () => ({
  useAuthSession: () => ({ isAuthenticated: true }),
}));
jest.mock('@/lib/navigation-preview', () => ({
  useNavigationPreview: () => ({ isPreview: mockPreview }),
}));
const mockRemove = jest.fn();
jest.mock('convex/react', () => ({
  useQuery: jest.fn(),
  usePaginatedQuery: jest.fn(),
  useMutation: () => mockRemove,
}));
const entry = {
  _id: 'entry' as Id<'entries'>,
  _creationTime: 1,
  userId: 'user' as Id<'users'>,
  companyId: 'company' as Id<'companies'>,
  projectId: 'project' as Id<'projects'>,
  date: '2026-11-26',
  task: 'Ship a fix',
  status: 'completed',
  impactStatus: 'pending',
  impactCategories: [],
  createdAt: 1,
  updatedAt: 1,
  revision: 1,
  companyName: 'Northstar',
  projectName: 'Atlas',
} satisfies Doc<'entries'> & { companyName: string; projectName: string };
const attachment: Doc<'attachments'> = {
  _id: 'image' as Id<'attachments'>,
  _creationTime: 1,
  userId: entry.userId,
  entryId: entry._id,
  storageId: 'storage' as Id<'_storage'>,
  fileName: 'proof.png',
  mimeType: 'image/png',
  fileSize: 100,
  uploadKey: 'test-upload-key-0001',
  createdAt: 1,
};
const mockLoad = jest.fn();
function wrapper({ children }: { children: React.ReactNode }) {
  return (
    <SafeAreaProvider
      initialMetrics={{
        frame: { x: 0, y: 0, width: 390, height: 844 },
        insets: { top: 0, left: 0, right: 0, bottom: 0 },
      }}
    >
      <ThemeProvider>{children}</ThemeProvider>
    </SafeAreaProvider>
  );
}
beforeEach(() => {
  jest.clearAllMocks();
  mockPreview = false;
  jest.mocked(useQuery).mockReturnValue([]);
  jest.mocked(usePaginatedQuery).mockReturnValue({
    results: [entry],
    status: 'CanLoadMore',
    loadMore: mockLoad,
    isLoading: false,
  });
});
test('Home shows compact live drafts, recent work, count and navigation', async () => {
  jest.mocked(useQuery).mockReturnValue({
    hasCompany: true,
    total: 12,
    draft: { ...entry, status: 'draft' },
    moreDrafts: true,
    recent: [entry],
    context: entry,
  });
  await render(<DashboardScreen />, { wrapper });
  expect(screen.getByText('12 notes')).toBeTruthy();
  expect(screen.getByText('Recent company')).toBeTruthy();
  expect(screen.getByText('Recent project')).toBeTruthy();
  expect(screen.getByText('Unfinished drafts')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'View drafts' }));
  expect(router.push).toHaveBeenCalledWith({
    pathname: '/history',
    params: { status: 'draft' },
  });
  await fireEvent.press(
    screen.getByRole('button', { name: 'Ship a fix, completed' }),
  );
  expect(router.push).toHaveBeenCalledWith('/entry/entry');
});
test('Home first-use and loading states avoid invented journal content', async () => {
  jest.mocked(useQuery).mockReturnValue(undefined);
  const view = await render(<DashboardScreen />, { wrapper });
  expect(screen.getByText('Opening your journal…')).toBeTruthy();
  jest.mocked(useQuery).mockReturnValue({ hasCompany: false });
  await view.rerender(<DashboardScreen />);
  expect(screen.queryByText('Recent entries')).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Add Company' }));
  expect(router.push).toHaveBeenCalledWith('/company/new');
});
test('History debounces search, combines impact/status, and loads three more', async () => {
  await render(<HistoryScreen />, { wrapper });
  await fireEvent.changeText(
    screen.getByLabelText('Search entries'),
    'checkout',
  );
  await waitFor(() =>
    expect(usePaginatedQuery).toHaveBeenLastCalledWith(
      expect.anything(),
      { search: 'checkout' },
      { initialNumItems: 5 },
    ),
  );
  await fireEvent.press(screen.getByRole('button', { name: 'Date & filters' }));
  await fireEvent.press(screen.getByText('Technical'));
  await fireEvent.press(screen.getByText('Draft'));
  await fireEvent.press(screen.getByText('Show entries'));
  expect(usePaginatedQuery).toHaveBeenLastCalledWith(
    expect.anything(),
    { search: 'checkout', category: 'technical', status: 'draft' },
    { initialNumItems: 5 },
  );
  await fireEvent.press(screen.getByRole('button', { name: 'Load More' }));
  expect(mockLoad).toHaveBeenCalledWith(3);
  await fireEvent.press(
    screen.getByRole('button', { name: 'Clear search and filters' }),
  );
  expect(screen.getByLabelText('Search entries')).toHaveProp('value', '');
});
test('preview renders without private queries', async () => {
  mockPreview = true;
  await render(<HistoryScreen />, { wrapper });
  expect(usePaginatedQuery).not.toHaveBeenCalled();
  expect(useQuery).not.toHaveBeenCalled();
});
test('evidence opens authenticated preview and removes only after confirmation', async () => {
  jest.mocked(useQuery).mockReturnValue([attachment]);
  mockRemove.mockResolvedValue(undefined);
  const alert = jest.spyOn(Alert, 'alert');
  await render(<Evidence entryId={entry._id} editable />, { wrapper });
  await fireEvent.press(
    screen.getByRole('button', { name: 'Preview proof.png' }),
  );
  expect(
    screen.getByText('Only you can view this image in Joti.'),
  ).toBeTruthy();
  const image = screen.getAllByLabelText('Evidence: proof.png')[0];
  expect(image.props.source.headers.Authorization).toBe('Bearer private-token');
  await fireEvent.press(screen.getByRole('button', { name: 'Remove image' }));
  expect(mockRemove).not.toHaveBeenCalled();
  await alert.mock.calls
    .at(-1)?.[2]
    ?.find((button) => button.text === 'Remove')
    ?.onPress?.();
  await waitFor(() =>
    expect(mockRemove).toHaveBeenCalledWith({ attachmentId: attachment._id }),
  );
  alert.mockRestore();
});
test('privacy reminder precedes picker and picker cancellation creates no upload', async () => {
  const alert = jest.spyOn(Alert, 'alert');
  jest
    .mocked(ImagePicker.launchImageLibraryAsync)
    .mockResolvedValue({ canceled: true, assets: null });
  await render(<Evidence entryId={entry._id} editable />, { wrapper });
  await fireEvent.press(screen.getByRole('button', { name: 'Attach image' }));
  expect(ImagePicker.launchImageLibraryAsync).not.toHaveBeenCalled();
  await alert.mock.calls
    .at(-1)?.[2]
    ?.find((button) => button.text === 'Choose image')
    ?.onPress?.();
  await waitFor(() =>
    expect(ImagePicker.launchImageLibraryAsync).toHaveBeenCalled(),
  );
  expect(screen.queryByText('Retry upload')).toBeNull();
  alert.mockRestore();
});
test('unsupported selected images show a useful error without uploading', async () => {
  const alert = jest.spyOn(Alert, 'alert');
  jest.mocked(ImagePicker.launchImageLibraryAsync).mockResolvedValue({
    canceled: false,
    assets: [
      {
        uri: 'file://bad.svg',
        width: 10,
        height: 10,
        mimeType: 'image/svg+xml',
        fileSize: 100,
      },
    ],
  });
  await render(<Evidence entryId={entry._id} editable />, { wrapper });
  await fireEvent.press(screen.getByRole('button', { name: 'Attach image' }));
  await alert.mock.calls
    .at(-1)?.[2]
    ?.find((button) => button.text === 'Choose image')
    ?.onPress?.();
  await waitFor(() =>
    expect(screen.getByText('Choose a JPEG, PNG, or WebP image.')).toBeTruthy(),
  );
  alert.mockRestore();
});
test('attachment reads use the entry ID rather than a client storage URL', async () => {
  await render(<Evidence entryId={entry._id} />, { wrapper });
  expect(getFunctionName(jest.mocked(useQuery).mock.calls[0][0])).toBe(
    'attachments:list',
  );
  expect(jest.mocked(useQuery).mock.calls[0][1]).toEqual({
    entryId: entry._id,
  });
});

test('failed upload retains the selected image for retry and never marks it saved', async () => {
  const alert = jest.spyOn(Alert, 'alert');
  const transport = jest.spyOn(globalThis, 'fetch');
  const local = {
    blob: async () =>
      new Blob([new Uint8Array([137, 80, 78, 71])], { type: 'image/png' }),
  } as Response;
  transport
    .mockResolvedValueOnce(local)
    .mockResolvedValueOnce({ ok: false } as Response)
    .mockResolvedValueOnce(local)
    .mockResolvedValueOnce({ ok: true } as Response);
  jest.mocked(ImagePicker.launchImageLibraryAsync).mockResolvedValue({
    canceled: false,
    assets: [
      {
        uri: 'file://proof.png',
        width: 10,
        height: 10,
        mimeType: 'image/png',
        fileSize: 4,
        fileName: 'proof.png',
      },
    ],
  });
  const onBusy = jest.fn();
  try {
    await render(
      <Evidence entryId={entry._id} editable onBusyChange={onBusy} />,
      { wrapper },
    );
    await fireEvent.press(screen.getByRole('button', { name: 'Attach image' }));
    await alert.mock.calls
      .at(-1)?.[2]
      ?.find((button) => button.text === 'Choose image')
      ?.onPress?.();
    await waitFor(() =>
      expect(
        screen.getByText('proof.png was not confirmed uploaded.'),
      ).toBeTruthy(),
    );
    expect(onBusy).toHaveBeenLastCalledWith(true);
    await fireEvent.press(screen.getByRole('button', { name: 'Retry upload' }));
    await waitFor(() => expect(screen.queryByText('Retry upload')).toBeNull());
    expect(onBusy).toHaveBeenLastCalledWith(false);
    expect(transport.mock.calls[1][1]?.headers).toMatchObject({
      Authorization: 'Bearer private-token',
      'Content-Type': 'image/png',
    });
    expect(transport.mock.calls[1][1]?.headers).toEqual(
      transport.mock.calls[3][1]?.headers,
    );
  } finally {
    transport.mockRestore();
    alert.mockRestore();
  }
});

test('canceling an in-flight upload aborts the request and clears the pending image', async () => {
  const alert = jest.spyOn(Alert, 'alert');
  const transport = jest.spyOn(globalThis, 'fetch');
  transport
    .mockResolvedValueOnce({
      blob: async () =>
        new Blob([new Uint8Array([137, 80, 78, 71])], { type: 'image/png' }),
    } as Response)
    .mockImplementationOnce(
      (_url, options) =>
        new Promise((_resolve, reject) =>
          options?.signal?.addEventListener('abort', () =>
            reject(new Error('Aborted')),
          ),
        ),
    );
  jest.mocked(ImagePicker.launchImageLibraryAsync).mockResolvedValue({
    canceled: false,
    assets: [
      {
        uri: 'file://proof.png',
        width: 10,
        height: 10,
        mimeType: 'image/png',
        fileSize: 4,
      },
    ],
  });
  try {
    await render(<Evidence entryId={entry._id} editable />, { wrapper });
    await fireEvent.press(screen.getByRole('button', { name: 'Attach image' }));
    alert.mock.calls
      .at(-1)?.[2]
      ?.find((button) => button.text === 'Choose image')
      ?.onPress?.();
    await waitFor(() =>
      expect(
        screen.getByRole('button', { name: 'Cancel upload' }),
      ).toBeTruthy(),
    );
    await fireEvent.press(
      screen.getByRole('button', { name: 'Cancel upload' }),
    );
    await waitFor(() =>
      expect(
        screen.getByText('Upload canceled. Text autosave is unchanged.'),
      ).toBeTruthy(),
    );
    expect(screen.queryByText('Retry upload')).toBeNull();
  } finally {
    transport.mockRestore();
    alert.mockRestore();
  }
});
