import {TurboModuleRegistry} from 'react-native';
import {configuredMessaging} from '../firebase-messaging';

test('leaves Firebase unloaded when the Android build has no native Firebase module', () => {
  const getModule = jest.spyOn(TurboModuleRegistry, 'get').mockReturnValue(null);
  try {
    expect(configuredMessaging()).toBeUndefined();
    expect(getModule).toHaveBeenCalledWith('NativeRNFBTurboApp');
  } finally {
    getModule.mockRestore();
  }
});
