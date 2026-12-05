// Links the system hands the app. A spreadsheet opened with the app ("Open with", contract 8.3) is a
// content:// or file:// URI, not a route: it is kept for the sorting screen, and the app opens at its
// home (the sorting tab for users and admins).
import { useIncomingFile } from '@/features/sorting/store';

export function redirectSystemPath({ path }: { path: string; initial: boolean }): string {
  if (/^(content|file):\/\//i.test(path)) {
    useIncomingFile.getState().receive(path);
    return '/';
  }
  return path;
}
