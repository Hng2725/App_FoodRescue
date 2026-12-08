import {ACCESSIBLE, getGenericPassword, resetGenericPassword, setGenericPassword} from 'react-native-keychain';

const service = 'com.frc.mobile.session';

export const secureStorage = {
  async read() {
    const credentials = await getGenericPassword({service});
    return credentials ? credentials.password : undefined;
  },
  async write(token: string) {
    const saved = await setGenericPassword('refresh', token, {service, accessible: ACCESSIBLE.WHEN_UNLOCKED_THIS_DEVICE_ONLY});
    if (!saved) throw new Error('Secure session storage is unavailable');
  },
  async clear() {
    await resetGenericPassword({service});
  },
};
