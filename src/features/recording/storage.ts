// Recordings kept on the phone until uploaded (contract 6): moved out of the cache, which the system
// may empty, into the app's documents.
import { Directory, File, Paths } from 'expo-file-system';

const extensionOf = (uri: string) => uri.split('?')[0]!.split('.').at(-1)?.toLowerCase() || 'm4a';

/** Moves a finished or picked recording to the app's own folder; returns its new URI. */
export async function keepRecordingFile(uri: string, id: string): Promise<string> {
  const folder = new Directory(Paths.document, 'recordings');
  folder.create({ intermediates: true, idempotent: true });
  const target = new File(folder, `${id}.${extensionOf(uri)}`);
  await new File(uri).move(target);
  return target.uri;
}

/** Copies a file the user picked (it belongs to another app) into the app's folder. */
export async function copyRecordingFile(uri: string, id: string, name: string): Promise<string> {
  const folder = new Directory(Paths.document, 'recordings');
  folder.create({ intermediates: true, idempotent: true });
  const target = new File(folder, `${id}.${extensionOf(name)}`);
  await new File(uri).copy(target);
  return target.uri;
}

export function deleteRecordingFile(uri: string): void {
  try {
    const file = new File(uri);
    if (file.exists) file.delete();
  } catch {
    // Already gone.
  }
}
