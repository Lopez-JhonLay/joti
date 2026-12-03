import {
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { getFunctionName } from 'convex/server';
import { usePaginatedQuery } from 'convex/react';
import { ThemeProvider } from '@/lib/theme';
import { TrashScreen } from '@/components/journal/trash-screen';
import { ExportScreen } from '@/components/journal/export-screen';
import { deliverCsv } from '@/lib/export-file';

jest.mock('expo-router', () => ({
  ...jest.requireActual('expo-router'),
  router: { canGoBack: () => false, replace: jest.fn() },
}));
let mockPreview = false;
jest.mock('@/lib/auth-session', () => ({
  useAuthSession: () => ({ isAuthenticated: true }),
}));
jest.mock('@/lib/navigation-preview', () => ({
  useNavigationPreview: () => ({ isPreview: mockPreview }),
}));
jest.mock('@/lib/export-file', () => ({
  deliverCsv: jest.fn(async () => true),
}));
const mockRestore = jest.fn();
const mockRemove = jest.fn();
const mockQuery = jest.fn();
const mockLoad = jest.fn();
jest.mock('convex/react', () => ({
  usePaginatedQuery: jest.fn(),
  useMutation: (ref: Parameters<typeof getFunctionName>[0]) =>
    jest
      .requireActual<typeof import('convex/server')>('convex/server')
      .getFunctionName(ref) === 'trash:restore'
      ? mockRestore
      : mockRemove,
  useConvex: () => ({ query: mockQuery }),
}));
function wrapper({ children }: { children: React.ReactNode }) {
  return (
    <SafeAreaProvider
      initialMetrics={{
        frame: { x: 0, y: 0, width: 390, height: 844 },
        insets: { top: 0, bottom: 0, left: 0, right: 0 },
      }}
    >
      <ThemeProvider>{children}</ThemeProvider>
    </SafeAreaProvider>
  );
}
beforeEach(() => {
  jest.clearAllMocks();
  mockPreview = false;
  jest.mocked(usePaginatedQuery).mockReturnValue({
    results: [
      {
        _id: 'entry',
        task: 'Ship update',
        deletedAt: Date.now(),
        revision: 3,
        status: 'completed',
      },
    ],
    status: 'CanLoadMore',
    loadMore: mockLoad,
    isLoading: false,
  });
  mockRestore.mockResolvedValue(undefined);
  mockRemove.mockResolvedValue(undefined);
  mockQuery.mockResolvedValue({
    page: ['"entry"\r\n'],
    isDone: true,
    continueCursor: '',
  });
});
test('Trash loads three more, restores saved revision and confirms permanent deletion', async () => {
  await render(<TrashScreen />, { wrapper });
  await fireEvent.press(screen.getByRole('button', { name: 'Load more' }));
  expect(mockLoad).toHaveBeenCalledWith(3);
  await fireEvent.press(screen.getByRole('button', { name: 'Restore' }));
  await waitFor(() =>
    expect(mockRestore).toHaveBeenCalledWith({
      entryId: 'entry',
      expectedRevision: 3,
    }),
  );
  await waitFor(() =>
    expect(
      screen.getByText('Entry restored. Find it in History.'),
    ).toBeTruthy(),
  );
  await fireEvent.press(
    screen.getByRole('button', { name: 'Delete permanently' }),
  );
  expect(mockRemove).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByRole('button', { name: 'Cancel' }));
  expect(mockRemove).not.toHaveBeenCalled();
  await fireEvent.press(
    screen.getByRole('button', { name: 'Delete permanently' }),
  );
  await fireEvent.press(
    screen.getAllByRole('button', { name: 'Delete permanently' }).at(-1)!,
  );
  await waitFor(() => expect(mockRemove).toHaveBeenCalledTimes(1));
});
test('Trash errors remain actionable and do not report success', async () => {
  mockRestore.mockRejectedValue(new Error('offline'));
  await render(<TrashScreen />, { wrapper });
  await fireEvent.press(screen.getByRole('button', { name: 'Restore' }));
  await waitFor(() =>
    expect(screen.getByText(/Check your connection/)).toBeTruthy(),
  );
  expect(screen.queryByText(/Entry restored/)).toBeNull();
});
test('preview never mounts private Trash or export queries', async () => {
  mockPreview = true;
  const view = await render(<TrashScreen />, { wrapper });
  expect(usePaginatedQuery).not.toHaveBeenCalled();
  await view.rerender(<ExportScreen />);
  expect(screen.getByText('Sign in to export your entries.')).toBeTruthy();
  expect(mockQuery).not.toHaveBeenCalled();
});
test('export prepares every page before the Android handoff', async () => {
  mockQuery
    .mockResolvedValueOnce({
      page: ['first\r\n'],
      isDone: false,
      continueCursor: 'next',
    })
    .mockResolvedValueOnce({
      page: ['second\r\n'],
      isDone: true,
      continueCursor: '',
    });
  await render(<ExportScreen />, { wrapper });
  await fireEvent.press(screen.getByRole('button', { name: 'Export CSV' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Save to device' }));
  await waitFor(() =>
    expect(deliverCsv).toHaveBeenCalledWith(
      expect.stringContaining('first\r\nsecond\r\n'),
      'save',
      expect.any(Function),
    ),
  );
  expect(mockQuery.mock.calls[1][1].paginationOpts.cursor).toBe('next');
  await waitFor(() =>
    expect(screen.getByText('Saved 2 entries as CSV.')).toBeTruthy(),
  );
});
test('empty exports and failed exports never create files', async () => {
  mockQuery.mockResolvedValueOnce({
    page: [],
    isDone: true,
    continueCursor: '',
  });
  await render(<ExportScreen />, { wrapper });
  await fireEvent.press(screen.getByRole('button', { name: 'Export CSV' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Share' }));
  await waitFor(() =>
    expect(screen.getByText(/No entries to export/)).toBeTruthy(),
  );
  expect(deliverCsv).not.toHaveBeenCalled();
  mockQuery.mockRejectedValueOnce(new Error('offline'));
  await fireEvent.press(screen.getByRole('button', { name: 'Export CSV' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Share' }));
  await waitFor(() =>
    expect(screen.getByRole('button', { name: 'Retry export' })).toBeTruthy(),
  );
  expect(deliverCsv).not.toHaveBeenCalled();
});
