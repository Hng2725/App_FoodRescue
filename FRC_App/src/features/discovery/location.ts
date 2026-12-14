import Geolocation from '@react-native-community/geolocation';
import {PermissionsAndroid, Platform} from 'react-native';
import type {DeviceLocation} from './discovery-api';

export async function requestCatalogLocation(): Promise<DeviceLocation> {
  if (Platform.OS === 'android') {
    const permission = PermissionsAndroid.PERMISSIONS.ACCESS_COARSE_LOCATION;
    if (await PermissionsAndroid.request(permission) !== PermissionsAndroid.RESULTS.GRANTED) {
      throw new Error('Chưa có quyền vị trí. Bạn vẫn có thể tìm theo thành phố.');
    }
  }
  Geolocation.setRNConfiguration({
    skipPermissionRequests: Platform.OS === 'android',
    authorizationLevel: 'whenInUse',
    enableBackgroundLocationUpdates: false,
  });
  return new Promise((resolve, reject) => {
    Geolocation.getCurrentPosition(
      ({coords}) => resolve({latitude: coords.latitude, longitude: coords.longitude}),
      () => reject(new Error('Chưa lấy được vị trí. Bạn vẫn có thể tìm theo thành phố.')),
      {enableHighAccuracy: false, timeout: 10_000, maximumAge: 60_000},
    );
  });
}
