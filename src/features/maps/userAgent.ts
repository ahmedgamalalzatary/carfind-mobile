import * as Application from 'expo-application';

import { BRAND } from '@/config/brand';

/** The free map and routing servers block apps that do not name themselves. */
export const userAgent = () => `${BRAND.name}/${Application.nativeApplicationVersion ?? '1'} (${Application.applicationId ?? 'com.bittech.carfind'})`;
