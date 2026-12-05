// Native file uploads and downloads (expo-file-system tasks): progress, cancel, and big files never
// pass through JavaScript memory. The API client uses this through its `Transfers` interface.
import { Directory, DownloadTask, File, UploadTask, UploadType } from 'expo-file-system';

import type { Transfers } from './client';

export const nativeTransfers: Transfers = {
  async upload({ url, fileUri, fieldName, mimeType, headers, fields, method, onProgress, signal }) {
    const task = new UploadTask(new File(fileUri), url, {
      httpMethod: method,
      uploadType: UploadType.MULTIPART,
      fieldName,
      mimeType,
      headers,
      parameters: fields,
      onProgress,
      signal,
      sessionType: 'foreground',
    });
    try {
      const result = await task.uploadAsync();
      return { status: result.status, body: result.body };
    } finally {
      task.release();
    }
  },

  async download({ url, destination, headers, onProgress, signal }) {
    // A destination ending in "/" is a folder: the file takes the name the server gives.
    const target = destination.endsWith('/') ? new Directory(destination) : new File(destination);
    const task = new DownloadTask(url, target, { headers, onProgress, signal, sessionType: 'foreground' });
    const file = await task.downloadAsync();
    if (!file) throw Object.assign(new Error('Download paused'), { name: 'AbortError' });
    return file.uri;
  },

  async writeFile(destination, bytes) {
    const file = new File(destination);
    if (file.exists) file.delete();
    file.create({ intermediates: true });
    await file.write(bytes);
  },
};
