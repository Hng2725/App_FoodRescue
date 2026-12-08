import {Platform} from 'react-native';
import {GoogleSignin, isSuccessResponse} from '@react-native-google-signin/google-signin';
import {env} from '../../../shared/config/env';

export const googleConfigured = Boolean(env.googleWebClientId && (Platform.OS !== 'ios' || env.googleIosClientId));

export async function getGoogleIdToken() {
  if (!googleConfigured) throw new Error('Google Sign-In is not configured');
  GoogleSignin.configure({
    webClientId: env.googleWebClientId,
    iosClientId: env.googleIosClientId || undefined,
  });
  if (Platform.OS === 'android') await GoogleSignin.hasPlayServices({showPlayServicesUpdateDialog: true});
  const result = await GoogleSignin.signIn();
  if (!isSuccessResponse(result)) return undefined;
  const token = result.data.idToken;
  if (!token) throw new Error('Google did not return an ID token');
  return token;
}
