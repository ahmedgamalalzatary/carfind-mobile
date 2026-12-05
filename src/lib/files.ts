// Files the user takes out of the app (contract 4, 16): every export can be saved to a place the user
// picks or shared, with a clear Arabic name and the date.
import { Directory, File } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';

export const MIME = {
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  csv: 'text/csv',
  pdf: 'application/pdf',
  m4a: 'audio/mp4',
} as const;

const UTI: Record<string, string> = {
  [MIME.xlsx]: 'org.openxmlformats.spreadsheetml.sheet',
  [MIME.csv]: 'public.comma-separated-values-text',
  [MIME.pdf]: 'com.adobe.pdf',
  [MIME.m4a]: 'com.apple.m4a-audio',
};

const pad = (n: number) => String(n).padStart(2, '0');

/** "لوحات التشييك 2026-12-05 14-07.xlsx", in the phone's local time, safe on every file system. */
export function exportFileName(base: string, extension: string, date: Date = new Date()): string {
  const safe = base
    .replace(/[\\/:*?"<>|\u0000-\u001F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const stamp = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}-${pad(date.getMinutes())}`;
  return `${safe || 'ملف'} ${stamp}.${extension}`;
}

export async function shareFile(uri: string, mimeType: string, title = 'مشاركة الملف'): Promise<void> {
  await Sharing.shareAsync(uri, { mimeType, dialogTitle: title, UTI: UTI[mimeType] });
}

export type SaveResult = 'saved' | 'shared' | 'cancelled';

/**
 * Android: the user picks a folder and the file is copied there. iOS has no such picker for apps,
 * so the share sheet opens, where "Save to Files" does the same.
 */
export async function saveToDevice(uri: string, name: string, mimeType: string): Promise<SaveResult> {
  if (Platform.OS !== 'android') {
    await shareFile(uri, mimeType, 'حفظ الملف');
    return 'shared';
  }
  let folder: Directory;
  try {
    folder = await Directory.pickDirectoryAsync();
  } catch {
    return 'cancelled';
  }
  const target = folder.createFile(name, mimeType);
  await target.write(await new File(uri).bytes());
  return 'saved';
}

/**
 * Several files at once. Android: one folder pick, every file copied there. iOS: the share sheet
 * opens for each file in turn (it takes one file at a time). Returns how many were saved or shared.
 */
export async function saveFilesToDevice(files: { uri: string; name: string; mimeType: string }[]): Promise<number> {
  if (!files.length) return 0;
  if (Platform.OS !== 'android') {
    let done = 0;
    for (const file of files) {
      await shareFile(file.uri, file.mimeType, 'حفظ الملف');
      done += 1;
    }
    return done;
  }
  let folder: Directory;
  try {
    folder = await Directory.pickDirectoryAsync();
  } catch {
    return 0;
  }
  for (const file of files) {
    await folder.createFile(file.name, file.mimeType).write(await new File(file.uri).bytes());
  }
  return files.length;
}
