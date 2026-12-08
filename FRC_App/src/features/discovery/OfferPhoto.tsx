import {useState} from 'react';
import {Image, StyleSheet, View, type StyleProp, type ViewStyle} from 'react-native';
import Utensils from '@frc-icons/utensils';
import type {SignedDownload} from '../../shared/files/download-file';
import {useApiResource} from '../../shared/hooks/useApiResource';
import {colors} from '../../shared/theme/tokens';
import type {PublicOffer} from './discovery-api';

// Stock photos illustrate only the two offers created by the local seed.
const demoPhotos: Partial<Record<string, number>> = {
  '00000000-0000-4000-8000-000000000040': require('./assets/demo-rice.jpg'),
  '00000000-0000-4000-8000-000000000041': require('./assets/demo-bakery.jpg'),
};

export function OfferPhoto({offer, style}: {offer: PublicOffer; style: StyleProp<ViewStyle>}) {
  const [failedUri, setFailedUri] = useState<string>();
  const fileId = offer.images?.[0]?.fileId;
  const {data} = useApiResource<SignedDownload>(
    ['offer-photo', fileId],
    '/files/' + encodeURIComponent(fileId ?? '') + '/download',
    {enabled: Boolean(fileId), auth: false},
  );
  const uri = data?.url;
  const photo = uri && uri !== failedUri
    ? {uri}
    : __DEV__ ? demoPhotos[offer.id] : undefined;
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
