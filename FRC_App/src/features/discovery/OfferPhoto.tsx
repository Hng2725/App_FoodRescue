import {useState} from 'react';
import {Image, StyleSheet, View, type StyleProp, type ViewStyle} from 'react-native';
import Utensils from '@frc-icons/utensils';
import type {SignedDownload} from '../../shared/files/download-file';
import {useApiResource} from '../../shared/hooks/useApiResource';
import {colors} from '../../shared/theme/tokens';
import type {PublicOffer} from './discovery-api';

const PUBLIC_PHOTO_STALE_TIME = 50 * 60_000;

export function OfferPhoto({offer, style}: {offer: PublicOffer; style: StyleProp<ViewStyle>}) {
  const [failedUri, setFailedUri] = useState<string>();
  const fileId = offer.images?.[0]?.fileId;
  const {data} = useApiResource<SignedDownload>(
    ['offer-photo', fileId],
    '/files/' + encodeURIComponent(fileId ?? '') + '/download',
    {enabled: Boolean(fileId), auth: false, staleTime: PUBLIC_PHOTO_STALE_TIME},
  );
  const uri = data?.url;
  const photo = uri && uri !== failedUri ? {uri} : undefined;
  return (
    <View style={[styles.frame, style]}>
      {photo ? (
        <Image style={styles.image} source={photo} resizeMode="cover"
          onError={uri ? () => setFailedUri(uri) : undefined} />
      ) : <Utensils size={26} strokeWidth={1.6} color={colors.primary} />}
    </View>
  );
}

const styles = StyleSheet.create({
  frame: {overflow: 'hidden', backgroundColor: colors.tint, alignItems: 'center', justifyContent: 'center'},
  image: {height: '100%', width: '100%'},
});
