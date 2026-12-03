import {
  fireEvent,
  render,
  screen,
  waitFor,
  act,
  within,
} from '@testing-library/react-native';
import { Dimensions } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ScreenFrame } from '@/components/ui/screen-frame';
import { ThemeProvider } from '@/lib/theme';
import { EntryForm } from '@/components/journal/entry-form';
import type { Id } from '@/convex/_generated/dataModel';
import type { ReactNode } from 'react';

jest.mock('@/components/journal/entry-organization-selector', () => ({
  EntryOrganizationSelector: ({ dateField }: { dateField?: ReactNode }) =>
    dateField ?? null,
}));
const organization = {
  companyId: 'company' as Id<'companies'>,
  projectId: 'project' as Id<'projects'>,
};
const props = {
  initialOrganization: organization,
  onChange: jest.fn(),
  onOrganizationChange: jest.fn(),
  onComplete: jest.fn(),
  onDone: jest.fn(),
  onDiscard: jest.fn(),
};
beforeEach(() => jest.clearAllMocks());
test.each([
  [390, 1],
  [320, 1],
  [390, 1.6],
])(
  'keeps current form actions outside the scroll area at width %s and font scale %s',
  async (width, fontScale) => {
    const previous = Dimensions.get('window');
    await act(() =>
      Dimensions.set({ window: { ...previous, width, fontScale } }),
    );
    try {
      await render(
        <SafeAreaProvider
          initialMetrics={{
            frame: { x: 0, y: 0, width, height: 844 },
            insets: { top: 0, left: 0, right: 0, bottom: 24 },
          }}
        >
          <ThemeProvider>
            <ScreenFrame title="New entry">
              <EntryForm {...props} />
            </ScreenFrame>
          </ThemeProvider>
        </SafeAreaProvider>,
      );
      const scroll = screen.getByTestId('screen-content');
      expect(within(scroll).queryByRole('button', { name: 'Next' })).toBeNull();
      expect(screen.getByRole('button', { name: 'Next' })).toHaveStyle({
        minHeight: 56,
      });
      await fireEvent.press(screen.getByRole('button', { name: 'Save draft' }));
      expect(props.onDone).toHaveBeenCalledTimes(1);
      await fireEvent.press(screen.getByRole('button', { name: 'Next' }));
      expect(screen.getByLabelText('Company impact')).toBeVisible();
      await fireEvent.press(screen.getByRole('button', { name: 'Next' }));
      expect(screen.queryByRole('button', { name: 'Next' })).toBeNull();
      expect(
        within(scroll).queryByRole('button', { name: 'Complete' }),
      ).toBeNull();
      expect(screen.getByRole('button', { name: 'Complete' })).toHaveStyle({
        minHeight: 56,
      });
      await fireEvent.press(screen.getByRole('button', { name: 'Keep draft' }));
      expect(props.onDone).toHaveBeenCalledTimes(2);
    } finally {
      await act(() => Dimensions.set({ window: previous }));
    }
  },
);
test('preserves values across all three steps and submits completion only explicitly', async () => {
  await render(
    <ThemeProvider>
      <EntryForm {...props} />
    </ThemeProvider>,
  );
  await fireEvent.changeText(screen.getByLabelText('Task title'), 'Ship a fix');
  await fireEvent.changeText(
    screen.getByLabelText('What I did'),
    'Fixed timeout handling',
  );
  await fireEvent.press(screen.getByRole('button', { name: 'Next' }));
  await fireEvent.press(screen.getByText('Technical'));
  await fireEvent.changeText(
    screen.getByLabelText('Impact metrics'),
    'Saved 2 hours',
  );
  await fireEvent.press(screen.getByRole('button', { name: 'Next' }));
  expect(
    screen.getByText(
      'Choose a company and project to save your draft before attaching images.',
    ),
  ).toBeTruthy();
  await fireEvent.changeText(
    screen.getByLabelText('Notes and praise'),
    'Thanks from support',
  );
  expect(props.onComplete).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByRole('button', { name: 'Previous' }));
  expect(screen.getByDisplayValue('Saved 2 hours')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Previous' }));
  expect(screen.getByDisplayValue('Ship a fix')).toBeTruthy();
  await waitFor(() =>
    expect(props.onChange).toHaveBeenLastCalledWith(
      expect.objectContaining({
        task: 'Ship a fix',
        impactCategories: ['technical'],
        notesAndPraise: 'Thanks from support',
      }),
    ),
  );
});
test('incomplete completion returns to task details with field errors', async () => {
  await render(
    <ThemeProvider>
      <EntryForm {...props} />
    </ThemeProvider>,
  );
  await fireEvent.press(
    screen.getByRole('button', { name: '3. Notes and evidence' }),
  );
  await fireEvent.press(screen.getByText('Complete'));
  await waitFor(() =>
    expect(screen.getByText('Choose a work date.')).toBeTruthy(),
  );
  expect(screen.getByText('Enter a task title.')).toBeTruthy();
  expect(props.onComplete).not.toHaveBeenCalled();
});
test('resumes saved values and explicitly completes a valid draft', async () => {
  await render(
    <ThemeProvider>
      <EntryForm
        {...props}
        existing
        initialValues={{
          date: '2026-11-25',
          task: 'Ship',
          whatIDid: 'Fixed a bug',
        }}
      />
    </ThemeProvider>,
  );
  expect(screen.getByDisplayValue('Ship')).toBeTruthy();
  await fireEvent.press(
    screen.getByRole('button', { name: '3. Notes and evidence' }),
  );
  await fireEvent.press(screen.getByText('Complete'));
  expect(props.onComplete).toHaveBeenCalledWith(
    expect.objectContaining({ task: 'Ship', date: '2026-11-25' }),
  );
});
