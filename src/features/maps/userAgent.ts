import * as Application from 'expo-application';

/** The free map and routing servers block apps that do not name themselves. */
export const userAgent = () => `CarFind/${Application.nativeApplicationVersion ?? '1'} (${Application.applicationId ?? 'com.bittech.carfind'})`;
