import {useState} from 'react';
import {ActivityIndicator, Image, Pressable, StyleSheet, Text, View} from 'react-native';
import {skipToken, useQuery} from '@tanstack/react-query';
import Camera from '@frc-icons/camera';
import UserRound from '@frc-icons/user-round';
import {getDownloadUrl} from '../../../shared/files/download-file';
import {colors} from '../../../shared/theme/tokens';
import type {Profile} from '../api/account-api';

export function ProfileAvatar({profile, busy, onChange}: {
  profile: Profile;
  busy: boolean;
  onChange(): void;
}) {
  const {id, avatarFileId, displayName} = profile;
  const [failedUrl, setFailedUrl] = useState<string>();
  const avatar = useQuery({
    queryKey: ['account-avatar', id, avatarFileId],
    queryFn: avatarFileId ? () => getDownloadUrl(avatarFileId) : skipToken,
    retry: false,
  });
  const url = avatar.data?.url;
  const names = displayName.trim().split(/\s+/);
  const initials = [names[0], names.length > 1 ? names.at(-1) : '']
    .map(part => Array.from(part ?? '')[0] ?? '').join('').toLocaleUpperCase('vi-VN');

  return <Pressable accessibilityRole="button" accessibilityLabel="Đổi ảnh đại diện"
    accessibilityState={{busy, disabled: busy}} onPress={onChange} disabled={busy}
    style={({pressed}) => [styles.button, pressed && styles.pressed]}>
    <View style={styles.avatar}>
      {url && url !== failedUrl
        ? <Image accessibilityLabel="Ảnh đại diện" source={{uri: url}} style={styles.photo}
          onError={() => setFailedUrl(url)} />
        : initials ? <Text style={styles.initials}>{initials}</Text> : <UserRound size={31} color={colors.primary} />}
    </View>
    <View style={styles.camera}>
      {busy ? <ActivityIndicator size="small" color={colors.surface} /> : <Camera size={15} color={colors.surface} />}
    </View>
  </Pressable>;
}

const styles = StyleSheet.create({
  button: {width: 84, height: 84},
  pressed: {opacity: 0.72},
  avatar: {
    width: 80, height: 80, borderRadius: 40, overflow: 'hidden', backgroundColor: colors.tint,
    borderColor: colors.border, borderWidth: 1, alignItems: 'center', justifyContent: 'center',
  },
  photo: {width: '100%', height: '100%'},
  initials: {fontSize: 28, fontWeight: '800', color: colors.brand},
  camera: {
    position: 'absolute', right: 0, bottom: 0, width: 30, height: 30, borderRadius: 15,
    backgroundColor: colors.primary, borderColor: colors.surface, borderWidth: 2,
    alignItems: 'center', justifyContent: 'center',
  },
});
