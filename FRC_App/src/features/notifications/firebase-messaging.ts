import {PermissionsAndroid, Platform, TurboModuleRegistry} from 'react-native';

type MessagingSdk = typeof import('@react-native-firebase/messaging');

export function configuredMessaging() {
  if (Platform.OS !== 'android' && Platform.OS !== 'ios') return undefined;
  if (!TurboModuleRegistry.get('NativeRNFBTurboApp') || !TurboModuleRegistry.get('NativeRNFBTurboMessaging')) return undefined;
  try {
    // Load the SDK only when the platform build links Firebase.
    const {getApps}: typeof import('@react-native-firebase/app') = require('@react-native-firebase/app');
    if (!getApps().some(app => app.name === '[DEFAULT]')) return undefined;
    const sdk: MessagingSdk = require('@react-native-firebase/messaging');
    return {sdk, messaging: sdk.getMessaging()};
  } catch {
    return undefined;
  }
}

export type ConfiguredMessaging = NonNullable<ReturnType<typeof configuredMessaging>>;

export async function notificationPermission({sdk, messaging}: ConfiguredMessaging, prompt: boolean) {
  if (Platform.OS === 'android') {
    if (Number(Platform.Version) < 33) return true;
    const permission = PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS;
    return prompt
      ? (await PermissionsAndroid.request(permission)) === PermissionsAndroid.RESULTS.GRANTED
      : PermissionsAndroid.check(permission);
  }
  const status = prompt ? await sdk.requestPermission(messaging) : await sdk.hasPermission(messaging);
  return status === sdk.AuthorizationStatus.AUTHORIZED || status === sdk.AuthorizationStatus.PROVISIONAL;
}
