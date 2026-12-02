import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import { deliverCsv } from '../lib/export-file';
jest.mock('expo-file-system/legacy', () => ({
  cacheDirectory: 'file:///cache/',
  EncodingType: { UTF8: 'utf8' },
  writeAsStringAsync: jest.fn(async () => {}),
  deleteAsync: jest.fn(async () => {}),
  StorageAccessFramework: {
    requestDirectoryPermissionsAsync: jest.fn(),
    createFileAsync: jest.fn(async () => 'content://selected/export.csv'),
  },
}));
jest.mock('expo-sharing', () => ({
  isAvailableAsync: jest.fn(async () => true),
  shareAsync: jest.fn(async () => {}),
}));
beforeEach(() => jest.clearAllMocks());
test('canceling the Android picker creates no file', async () => {
  jest
    .mocked(FileSystem.StorageAccessFramework.requestDirectoryPermissionsAsync)
    .mockResolvedValue({ granted: false });
  expect(await deliverCsv('private', 'save', () => true)).toBe(false);
  expect(FileSystem.writeAsStringAsync).not.toHaveBeenCalled();
});
test('only writes to the chosen folder and removes a failed partial file', async () => {
  jest
    .mocked(FileSystem.StorageAccessFramework.requestDirectoryPermissionsAsync)
    .mockResolvedValue({ granted: true, directoryUri: 'content://selected' });
  jest
    .mocked(FileSystem.writeAsStringAsync)
    .mockRejectedValueOnce(new Error('disk full'));
  await expect(deliverCsv('private', 'save', () => true)).rejects.toThrow(
    'disk full',
  );
  expect(FileSystem.deleteAsync).toHaveBeenCalledWith(
    'content://selected/export.csv',
    { idempotent: true },
  );
});
test('sharing uses a CSV file and clears its private cache copy after handoff', async () => {
  await deliverCsv('private', 'share', () => true);
  expect(Sharing.shareAsync).toHaveBeenCalledWith(
    expect.stringMatching(/\.csv$/),
    expect.objectContaining({ mimeType: 'text/csv' }),
  );
  expect(FileSystem.deleteAsync).toHaveBeenCalledTimes(1);
});
test('session loss during a picker prevents writing private content', async () => {
  jest
    .mocked(FileSystem.StorageAccessFramework.requestDirectoryPermissionsAsync)
    .mockResolvedValue({ granted: true, directoryUri: 'content://selected' });
  expect(await deliverCsv('private', 'save', () => false)).toBe(false);
  expect(FileSystem.writeAsStringAsync).not.toHaveBeenCalled();
});
