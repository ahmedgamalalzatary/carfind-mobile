import { Directory, File } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';

import { exportFileName, MIME, saveToDevice, shareFile } from '@/lib/files';

jest.mock('expo-sharing', () => ({ isAvailableAsync: jest.fn(async () => true), shareAsync: jest.fn(async () => undefined) }));
jest.mock('expo-file-system', () => {
  const created = { write: jest.fn(), uri: 'content://picked/file.xlsx' };
  return {
    mockCreated: created,
    Directory: { pickDirectoryAsync: jest.fn(async () => ({ createFile: jest.fn(() => created) })) },
    File: jest.fn().mockImplementation((uri: string) => ({ uri, bytes: jest.fn(async () => new Uint8Array([1, 2, 3])) })),
  };
});

const setOS = (os: 'ios' | 'android') => Object.defineProperty(Platform, 'OS', { get: () => os, configurable: true });

describe('exportFileName', () => {
  it('builds an Arabic name with the local date and time', () => {
    expect(exportFileName('لوحات التشييك', 'xlsx', new Date(2026, 11, 5, 14, 7))).toBe('لوحات التشييك 2026-12-05 14-07.xlsx');
  });

  it('removes characters phones refuse in file names', () => {
    expect(exportFileName('جلسة: حي/الملز "1"?', 'xlsx', new Date(2026, 0, 2, 3, 4))).toBe('جلسة حي الملز 1 2026-01-02 03-04.xlsx');
  });

  it('never gives an empty name', () => {
    expect(exportFileName('  /// ', 'xlsx', new Date(2026, 0, 2, 3, 4))).toBe('ملف 2026-01-02 03-04.xlsx');
  });
});

describe('shareFile', () => {
  it('opens the share sheet with the type', async () => {
    await shareFile('file:///cache/a.xlsx', MIME.xlsx);
    expect(Sharing.shareAsync).toHaveBeenCalledWith('file:///cache/a.xlsx', expect.objectContaining({ mimeType: MIME.xlsx }));
  });
});

describe('saveToDevice', () => {
  it('on Android, copies into the folder the user picks', async () => {
    setOS('android');
    const created = jest.requireMock<{ mockCreated: { write: jest.Mock } }>('expo-file-system').mockCreated;
    await expect(saveToDevice('file:///cache/a.xlsx', 'تقرير.xlsx', MIME.xlsx)).resolves.toBe('saved');
    expect(Directory.pickDirectoryAsync).toHaveBeenCalled();
    expect(File).toHaveBeenCalledWith('file:///cache/a.xlsx');
    expect(created.write).toHaveBeenCalledWith(new Uint8Array([1, 2, 3]));
  });

  it('on Android, does nothing when the user closes the picker', async () => {
    setOS('android');
    jest.mocked(Directory.pickDirectoryAsync).mockRejectedValueOnce(new Error('cancelled'));
    await expect(saveToDevice('file:///cache/a.xlsx', 'a.xlsx', MIME.xlsx)).resolves.toBe('cancelled');
  });

  it('on iOS, uses the share sheet ("Save to Files")', async () => {
    setOS('ios');
    await expect(saveToDevice('file:///cache/a.xlsx', 'a.xlsx', MIME.xlsx)).resolves.toBe('shared');
    expect(Sharing.shareAsync).toHaveBeenCalled();
  });
});
