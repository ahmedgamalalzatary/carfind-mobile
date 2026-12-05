// Getting spreadsheets in and out of the app's cache. The server keeps the uploaded file's name, so
// every upload is first copied to a private folder under the exact name the user chose.
import * as DocumentPicker from 'expo-document-picker';
import { Directory, File, Paths } from 'expo-file-system';

export type PickedFile = { uri: string; name: string; size: number | null };

const SPREADSHEET_TYPES = [
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-excel',
  'application/vnd.ms-excel.sheet.macroEnabled.12',
  'application/vnd.ms-excel.sheet.binary.macroEnabled.12',
  'text/csv',
  'text/comma-separated-values',
  // Some phones label Excel files loosely; the extension is checked after picking.
  'application/octet-stream',
];

export async function pickSpreadsheet(): Promise<PickedFile | null> {
  const result = await DocumentPicker.getDocumentAsync({ type: SPREADSHEET_TYPES, copyToCacheDirectory: true, multiple: false });
  if (result.canceled) return null;
  const asset = result.assets[0];
  if (!asset) return null;
  return { uri: asset.uri, name: asset.name, size: asset.size ?? null };
}

const freshFolder = (kind: string) => {
  const folder = new Directory(Paths.cache, kind, `${Date.now()}-${Math.floor(Math.random() * 1e6)}`);
  folder.create({ intermediates: true });
  return folder;
};

/** Copies the picked file under `name` and returns the copy's URI, ready to upload. */
export async function stageForUpload(file: PickedFile, name: string): Promise<string> {
  const target = new File(freshFolder('uploads'), name);
  await new File(file.uri).copy(target);
  return target.uri;
}

/** An empty folder for one download; the server names the file inside. Ends with "/". */
export function downloadFolder(): string {
  const uri = freshFolder('downloads').uri;
  return uri.endsWith('/') ? uri : `${uri}/`;
}

/** The file name at the end of a local URI. */
export function fileNameOf(uri: string): string {
  return decodeURIComponent(uri.split('/').filter(Boolean).at(-1) ?? 'file');
}
