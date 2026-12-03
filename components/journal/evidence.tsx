import { useEffect, useRef, useState } from 'react';
import { Alert, Image, Pressable, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { useAuthToken } from '@convex-dev/auth/react';
import { useMutation, useQuery } from 'convex/react';
import type { FunctionReturnType } from 'convex/server';
import { api } from '@/convex/_generated/api';
import type { Id } from '@/convex/_generated/dataModel';
import { Button } from '@/components/ui/button';
import { ChoiceSheet } from '@/components/ui/choice-sheet';
import { Feedback } from '@/components/ui/feedback';
import { Typography } from '@/components/ui/typography';
import { validateImage } from '@/lib/attachment-validation';

type EvidenceAttachment = FunctionReturnType<
  typeof api.attachments.list
>[number];
const site = process.env.EXPO_PUBLIC_CONVEX_SITE_URL;
function PrivateImage({
  attachment,
  large = false,
}: {
  attachment: EvidenceAttachment;
  large?: boolean;
}) {
  const token = useAuthToken();
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [loading, setLoading] = useState(true);
  if (!token)
    return <Feedback error message="Sign in again to view this image." />;
  return (
    <View className="gap-2">
      {loading && !failed && (
        <Feedback loading message="Loading private image…" />
      )}
      {failed ? (
        <>
          <Feedback error message="Could not load this image." />
          <Button
            title="Retry image"
            variant="secondary"
            onPress={() => {
              setFailed(false);
              setLoading(true);
              setAttempt(attempt + 1);
            }}
          />
        </>
      ) : (
        <Image
          key={`${attachment._id}-${attempt}`}
          source={{
            uri: `${site}/evidence/image?id=${attachment._id}&attempt=${attempt}`,
            headers: { Authorization: `Bearer ${token}` },
            cache: 'reload',
          }}
          accessibilityLabel={`Evidence: ${attachment.fileName}`}
          accessible
          onLoad={() => setLoading(false)}
          onError={() => {
            setLoading(false);
            setFailed(true);
          }}
          style={
            large
              ? { width: '100%', aspectRatio: 16 / 9 }
              : { width: 88, height: 88 }
          }
          className="rounded-card border border-border"
          resizeMode="contain"
        />
      )}
    </View>
  );
}
type Pending = { uri: string; mime: string; name: string; key: string };
export function Evidence({
  entryId,
  editable = false,
  disabled = false,
  onBusyChange,
}: {
  entryId: Id<'entries'>;
  editable?: boolean;
  disabled?: boolean;
  onBusyChange?: (busy: boolean) => void;
}) {
  const attachments = useQuery(api.attachments.list, { entryId });
  const remove = useMutation(api.attachments.remove);
  const token = useAuthToken();
  const tokenRef = useRef(token);
  useEffect(() => {
    tokenRef.current = token;
  }, [token]);
  const [selected, setSelected] = useState<EvidenceAttachment | null>(null);
  const [pending, setPending] = useState<Pending | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const lock = useRef(false);
  const controller = useRef<AbortController | null>(null);
  useEffect(() => {
    onBusyChange?.(busy || !!pending);
    return () => onBusyChange?.(false);
  }, [busy, pending, onBusyChange]);
  useEffect(() => () => controller.current?.abort(), []);
  async function upload(image: Pending) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError(null);
    const request = new AbortController();
    controller.current = request;
    try {
      const uploadToken = tokenRef.current;
      if (!site || !uploadToken)
        throw new Error('Sign in again before uploading.');
      const blob = await (await fetch(image.uri)).blob();
      validateImage(blob.size, image.mime);
      const response = await fetch(
        `${site}/evidence/upload?entryId=${entryId}&fileName=${encodeURIComponent(image.name)}`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${uploadToken}`,
            'Content-Type': image.mime,
            'X-Upload-Key': image.key,
          },
          body: blob,
          signal: request.signal,
        },
      );
      if (!response.ok)
        throw new Error(
          'Image was not uploaded. Check your connection and session, then retry.',
        );
      setPending(null);
    } catch (cause) {
      if (request.signal.aborted) {
        setPending(null);
        setError('Upload canceled. Text autosave is unchanged.');
      } else
        setError(
          cause instanceof Error
            ? cause.message
            : 'Image was not uploaded. Try again.',
        );
    } finally {
      lock.current = false;
      setBusy(false);
      controller.current = null;
    }
  }
  async function pick() {
    try {
      setError(null);
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: false,
        quality: 1,
      });
      if (result.canceled) return;
      const asset = result.assets[0];
      const mime = asset.mimeType ?? '';
      validateImage(asset.fileSize ?? 1, mime);
      const image = {
        uri: asset.uri,
        mime,
        name: asset.fileName ?? 'Evidence',
        key: `image-${Date.now()}-${Math.random().toString(36).slice(2)}`,
      };
      setPending(image);
      await upload(image);
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : 'Could not open the image picker. Try again.',
      );
    }
  }
  function confirmRemove(attachment: EvidenceAttachment) {
    Alert.alert(
      'Remove image?',
      'This permanently removes this evidence image.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Remove',
          style: 'destructive',
          onPress: () => {
            if (lock.current) return;
            lock.current = true;
            setBusy(true);
            setError(null);
            void remove({ attachmentId: attachment._id })
              .then(() => setSelected(null))
              .catch(() => setError('Could not remove the image. Try again.'))
              .finally(() => {
                lock.current = false;
                setBusy(false);
              });
          },
        },
      ],
    );
  }
  return (
    <View className="gap-3">
      <Typography variant="label" accessibilityRole="header">
        Evidence{attachments?.length ? ` · ${attachments.length}` : ''}
      </Typography>
      {editable && (
        <View className="rounded-card border border-warning/20 bg-warning/10 p-4">
          <Typography variant="label">Before you upload</Typography>
          <Typography variant="caption" className="text-muted">
            Keep out confidential company data, credentials, customer or
            employee information, internal documents, and sensitive metrics.
            JPEG, PNG, WebP · up to 5 MB each.
          </Typography>
        </View>
      )}
      {attachments === undefined ? (
        <Feedback loading message="Loading evidence…" />
      ) : (
        <View className="flex-row flex-wrap gap-2">
          {attachments.map((attachment) => (
            <Pressable
              key={attachment._id}
              accessibilityRole="button"
              accessibilityLabel={`Preview ${attachment.fileName}`}
              className="w-[104px] items-center gap-2 rounded-card border border-border bg-primary/10 p-2 active:bg-elevated"
              onPress={() => setSelected(attachment)}
            >
              <PrivateImage attachment={attachment} />
              <Typography variant="caption" numberOfLines={2}>
                {attachment.fileName}
              </Typography>
            </Pressable>
          ))}
          {!editable && !attachments.length && (
            <Typography variant="caption">No images attached.</Typography>
          )}
          {editable && (
            <Button
              title="Attach image"
              icon="plus"
              variant="secondary"
              className="min-h-[104px] w-[104px] flex-col self-start rounded-card border-dashed bg-transparent"
              disabled={disabled || busy || !!pending}
              onPress={() =>
                Alert.alert(
                  'Before attaching evidence',
                  'Only upload images you are allowed to keep. Check for confidential company data, credentials, personal information, and sensitive screenshots.',
                  [
                    { text: 'Cancel', style: 'cancel' },
                    { text: 'Choose image', onPress: () => void pick() },
                  ],
                )
              }
            />
          )}
        </View>
      )}
      {busy && (
        <>
          <Feedback
            loading
            message="Updating evidence… Text autosave is separate."
          />
          <Button
            title="Cancel upload"
            variant="secondary"
            disabled={!pending}
            onPress={() => controller.current?.abort()}
          />
        </>
      )}
      {error && <Feedback error message={error} />}
      {pending && !busy && (
        <View className="gap-3">
          <Typography variant="caption">
            {pending.name} was not confirmed uploaded.
          </Typography>
          <Button
            title="Retry upload"
            disabled={disabled}
            onPress={() => void upload(pending)}
          />
          <Button
            title="Remove pending image"
            variant="secondary"
            onPress={() => {
              setPending(null);
              setError(null);
            }}
          />
        </View>
      )}
      {selected && attachments?.some((a) => a._id === selected._id) && (
        <ChoiceSheet title="Image evidence" onClose={() => setSelected(null)}>
          <PrivateImage attachment={selected} large />
          <Typography variant="label">{selected.fileName}</Typography>
          <Typography>Only you can view this image in Joti.</Typography>
          {editable && (
            <Button
              title="Remove image"
              icon="trash-2"
              variant="danger-soft"
              disabled={busy || disabled}
              onPress={() => confirmRemove(selected)}
            />
          )}
          {error && <Feedback error message={error} />}
        </ChoiceSheet>
      )}
    </View>
  );
}
