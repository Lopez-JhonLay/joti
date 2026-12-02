import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { useConvex } from 'convex/react';
import type { FunctionReturnType } from 'convex/server';
import { api } from '@/convex/_generated/api';
import { Button } from '@/components/ui/button';
import { ChoiceSheet } from '@/components/ui/choice-sheet';
import { Feedback } from '@/components/ui/feedback';
import { ScreenFrame } from '@/components/ui/screen-frame';
import { Typography } from '@/components/ui/typography';
import { useAuthSession } from '@/lib/auth-session';
import { useNavigationPreview } from '@/lib/navigation-preview';
import { CSV_HEADER } from '@/lib/csv';
import { deliverCsv } from '@/lib/export-file';
import { requestErrorMessage } from '@/lib/request-errors';

function back() {
  if (router.canGoBack()) router.back();
  else router.replace('/settings');
}
function PrivateExport() {
  const client = useConvex();
  const active = useRef(true);
  const locked = useRef(false);
  const [busy, setBusy] = useState(false);
  const [choose, setChoose] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
    };
  }, []);
  async function run(mode: 'save' | 'share') {
    if (locked.current) return;
    locked.current = true;
    setBusy(true);
    setChoose(false);
    setError(null);
    setMessage(null);
    try {
      let cursor: string | null = null;
      const chunks = [CSV_HEADER];
      let count = 0;
      let length = CSV_HEADER.length;
      while (active.current) {
        const result: FunctionReturnType<typeof api.exports.page> =
          await client.query(api.exports.page, {
            paginationOpts: { cursor, numItems: 25 },
          });
        if (!active.current) return;
        count += result.page.length;
        const chunk = result.page.join('');
        length += chunk.length;
        // Bound mobile memory and fail clearly instead of emitting a truncated file.
        if (length > 20_000_000)
          throw new Error(
            'This journal is too large to export on this device. No file was created.',
          );
        chunks.push(chunk);
        setMessage(`Preparing ${count} entries…`);
        if (result.isDone) break;
        cursor = result.continueCursor;
      }
      if (!active.current) return;
      if (!count) {
        setMessage('No entries to export. Entries in Trash are excluded.');
        return;
      }
      const delivered = await deliverCsv(
        chunks.join(''),
        mode,
        () => active.current,
      );
      if (active.current)
        setMessage(
          delivered
            ? mode === 'save'
              ? `Saved ${count} entries as CSV.`
              : `Opened sharing for ${count} entries.`
            : 'Export canceled.',
        );
    } catch (cause) {
      if (active.current) {
        setMessage(null);
        setError(
          cause instanceof Error &&
            (cause.message.startsWith('This journal') ||
              cause.message.startsWith('Sharing is'))
            ? cause.message
            : requestErrorMessage(cause),
        );
      }
    } finally {
      locked.current = false;
      if (active.current) setBusy(false);
    }
  }
  return (
    <ScreenFrame title="Export CSV" onBack={back}>
      <Typography className="text-muted">
        Download your work entries as a CSV file.
      </Typography>
      <View className="gap-2 border-y border-border py-4">
        <Typography variant="lead">All drafts and completed entries</Typography>
        <Typography className="text-muted">
          Includes company, project, dates, work, impact and notes. Trash and
          images are not included.
        </Typography>
        <Typography variant="caption" className="text-muted">
          Compatible with Excel and Google Sheets. Exported files contain
          private journal text; choose where to save or share them.
        </Typography>
      </View>
      {message && <Feedback loading={busy} message={message} />}
      {error && <Feedback error message={error} />}
      <Button
        title={error ? 'Retry export' : 'Export CSV'}
        icon="download"
        className="w-full"
        loading={busy}
        onPress={() => setChoose(true)}
      />
      {choose && (
        <ChoiceSheet title="Save CSV" onClose={() => setChoose(false)}>
          <Typography variant="lead">joti-work-history.csv</Typography>
          <Button
            title="Save to device"
            icon="download"
            onPress={() => void run('save')}
          />
          <Button
            title="Share"
            variant="secondary"
            onPress={() => void run('share')}
          />
        </ChoiceSheet>
      )}
    </ScreenFrame>
  );
}
export function ExportScreen() {
  const { isAuthenticated } = useAuthSession();
  const { isPreview } = useNavigationPreview();
  return isAuthenticated && !isPreview ? (
    <PrivateExport />
  ) : (
    <ScreenFrame title="Export CSV" onBack={back}>
      <Feedback message="Sign in to export your entries." />
    </ScreenFrame>
  );
}
