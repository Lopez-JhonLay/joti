import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';

export async function deliverCsv(
  csv: string,
  mode: 'save' | 'share',
  stillActive: () => boolean,
) {
  if (mode === 'save') {
    const permission =
      await FileSystem.StorageAccessFramework.requestDirectoryPermissionsAsync();
    if (!permission.granted || !stillActive()) return false;
    const uri = await FileSystem.StorageAccessFramework.createFileAsync(
      permission.directoryUri,
      'joti-work-history',
      'text/csv',
    );
    try {
      if (!stillActive()) {
        await FileSystem.deleteAsync(uri, { idempotent: true });
        return false;
      }
      await FileSystem.writeAsStringAsync(uri, csv, {
        encoding: FileSystem.EncodingType.UTF8,
      });
    } catch (error) {
      await FileSystem.deleteAsync(uri, { idempotent: true }).catch(() => {});
      throw error;
    }
    return true;
  }
  if (!(await Sharing.isAvailableAsync()))
    throw new Error(
      'Sharing is unavailable on this device. Try Save to device.',
    );
  if (!stillActive()) return false;
  if (!FileSystem.cacheDirectory)
    throw new Error('Temporary storage is unavailable.');
  const uri = `${FileSystem.cacheDirectory}joti-export-${Date.now()}.csv`;
  try {
    await FileSystem.writeAsStringAsync(uri, csv, {
      encoding: FileSystem.EncodingType.UTF8,
    });
    if (!stillActive()) return false;
    await Sharing.shareAsync(uri, {
      mimeType: 'text/csv',
      dialogTitle: 'Share work history',
    });
    return true;
  } finally {
    await FileSystem.deleteAsync(uri, { idempotent: true });
  }
}
