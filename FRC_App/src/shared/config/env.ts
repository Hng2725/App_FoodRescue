import {Platform} from 'react-native';
import config from './runtime.generated.json';

const publicBase = (value: string) => value.trim().replace(/\/+$/, '');
const apiBaseUrl = publicBase(config.API_BASE_URL);
const validOrigin = /^(https?:)\/\/[A-Za-z0-9.-]+(?::\d+)?$/;

export const env = {
  apiBaseUrl: validOrigin.test(apiBaseUrl) && (__DEV__ || apiBaseUrl.startsWith('https:'))
    ? apiBaseUrl
    : __DEV__ && !apiBaseUrl
      ? (Platform.OS === 'android' ? 'http://10.0.2.2:3000' : 'http://localhost:3000')
      : '',
  appLinkOrigin: publicBase(config.APP_LINK_ORIGIN),
  googleWebClientId: config.GOOGLE_WEB_CLIENT_ID.trim(),
  googleIosClientId: config.GOOGLE_IOS_CLIENT_ID.trim(),
};
