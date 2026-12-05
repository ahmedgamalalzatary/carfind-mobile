import { redirectSystemPath } from '@/app/+native-intent';
import { useIncomingFile } from '@/features/sorting/store';

import appConfig, { SPREADSHEET_MIME_TYPES } from '../../../../app.config';

beforeEach(() => useIncomingFile.setState({ uri: null }));

describe('Open with', () => {
  it('keeps a spreadsheet handed to the app and opens the home screen', () => {
    expect(redirectSystemPath({ path: 'content://com.whatsapp.provider/media/1', initial: true })).toBe('/');
    expect(useIncomingFile.getState().uri).toBe('content://com.whatsapp.provider/media/1');
  });

  it('leaves app links alone', () => {
    expect(redirectSystemPath({ path: '/check-history', initial: false })).toBe('/check-history');
    expect(useIncomingFile.getState().uri).toBeNull();
  });

  it('declares the spreadsheet types on both platforms', () => {
    const config = appConfig({ config: {} } as never);
    const filter = config.android?.intentFilters?.[0];
    expect(filter?.action).toBe('VIEW');
    expect(filter?.data).toEqual(expect.arrayContaining(SPREADSHEET_MIME_TYPES.map((mimeType) => ({ scheme: 'content', mimeType }))));
    expect(config.ios?.infoPlist?.CFBundleDocumentTypes).toEqual([
      expect.objectContaining({ LSItemContentTypes: expect.arrayContaining(['org.openxmlformats.spreadsheetml.sheet']) }),
    ]);
  });
});
