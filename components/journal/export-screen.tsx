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
import { Card } from '@/components/ui/layout';
import { AnimatedIcon } from '@/components/ui/animated-icon';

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
    <ScreenFrame
      title="Export CSV"
      onBack={back}
      footer={
        <Button
          title={error ? 'Retry export' : 'Export CSV'}
          icon="download"
          className="min-h-[56px] w-full"
          loading={busy}
          onPress={() => setChoose(true)}
        />
      }
    >
      <Card className="flex-row items-center border-0 bg-success/15">
        <View className="h-[80px] w-16 items-center justify-center gap-2 rounded-card bg-surface">
          <AnimatedIcon name="download" />
          <Typography variant="label">CSV</Typography>
        </View>
        <View className="min-w-0 flex-1 gap-1">
          <Typography variant="title">Export your journal</Typography>
          <Typography className="text-muted">
            Download a CSV for Excel or Google Sheets.
          </Typography>
        </View>
      </Card>
      <View className="gap-3">
        <Typography variant="label">Entries to include</Typography>
        <View className="self-start rounded-full bg-primary px-4 py-3">
          <Typography className="font-semibold text-on-primary">
            All drafts and completed entries
          </Typography>
        </View>
      </View>
      <View className="gap-3">
        <Typography variant="label">Included columns</Typography>
        <Card className="flex-row flex-wrap gap-4">
          {['Company', 'Project', 'Date', 'Task', 'Impact', 'Notes'].map(
            (column) => (
              <View
                key={column}
                className="min-w-[44%] flex-row items-center gap-3"
              >
                <AnimatedIcon name="check" />
                <Typography>{column}</Typography>
              </View>
            ),
          )}
        </Card>
      </View>
      <Typography variant="caption" className="text-muted">
        Images and entries in Trash are not included.
      </Typography>
      <Card className="border-0 bg-primary/10">
        <Typography className="font-semibold">joti-work-history.csv</Typography>
      </Card>
      <Typography variant="caption" className="text-muted">
        Exported files contain private journal text. Choose where to save or
        share them.
      </Typography>
      {message && <Feedback loading={busy} message={message} />}
      {error && <Feedback error message={error} />}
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
