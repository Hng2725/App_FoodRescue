import Geolocation from '@react-native-community/geolocation';
import {PermissionsAndroid, Platform} from 'react-native';
import type {DeviceLocation} from './discovery-api';

function readCurrentPosition(options: {
  enableHighAccuracy: boolean;
  timeout: number;
  maximumAge: number;
}): Promise<DeviceLocation> {
  return new Promise((resolve, reject) => {
    Geolocation.getCurrentPosition(
      ({coords}) => resolve({latitude: coords.latitude, longitude: coords.longitude}),
      error => reject(error),
      options,
    );
  });
}

export async function requestCatalogLocation(): Promise<DeviceLocation> {
  let fineGranted = Platform.OS !== 'android';
  if (Platform.OS === 'android') {
    const fine = PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION;
    const coarse = PermissionsAndroid.PERMISSIONS.ACCESS_COARSE_LOCATION;
    const results = await PermissionsAndroid.requestMultiple([fine, coarse]);
    fineGranted = results[fine] === PermissionsAndroid.RESULTS.GRANTED;
    const coarseGranted = results[coarse] === PermissionsAndroid.RESULTS.GRANTED;
    if (!fineGranted && !coarseGranted) {
      throw new Error('Chưa có quyền vị trí. Bạn vẫn có thể tìm theo thành phố.');
    }
  }
  Geolocation.setRNConfiguration({
    skipPermissionRequests: Platform.OS === 'android',
    authorizationLevel: 'whenInUse',
    enableBackgroundLocationUpdates: false,
    locationProvider: 'auto',
  });
  try {
    return await readCurrentPosition({
      enableHighAccuracy: fineGranted,
      timeout: 8_000,
      maximumAge: 60_000,
    });
  } catch {
    try {
      return await readCurrentPosition({
        enableHighAccuracy: !fineGranted,
        timeout: 8_000,
        maximumAge: 300_000,
      });
    } catch {
      throw new Error('Chưa lấy được vị trí. Bạn vẫn có thể tìm theo thành phố.');
    }
  }
}
