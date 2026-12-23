import {useState} from 'react';
import {Linking, StyleSheet, Text, View} from 'react-native';
import Building2 from '@frc-icons/building-2';
import Clock3 from '@frc-icons/clock-3';
import MapPin from '@frc-icons/map-pin';
import {assertApiSession, currentApiSession} from '../../../shared/api/client';
import {errorMessage} from '../../../shared/api/envelope';
import {queryClient} from '../../../shared/api/query-client';
import {getDownloadUrl} from '../../../shared/files/download-file';
import {useApiResource} from '../../../shared/hooks/useApiResource';
import {colors, spacing} from '../../../shared/theme/tokens';
import {
  Button,
  EmptyState,
  ErrorState,
  LoadingState,
  StatusBadge,
  typography,
  type BadgeTone,
} from '../../../shared/ui/components';
import {FormField} from '../../../shared/ui/FormField';
import {formatDateTime} from '../../orders/api/orders-api';
import {
  adminMerchantApi,
  adminMerchantKeys,
  type StoreVerificationQueueItem,
} from '../api/admin-merchant-api';

const BRANCH_COLOR = '#B8561B';
const BRANCH_BG = '#FDF1E8';

const STATUS_META: Record<string, {label: string; tone: BadgeTone}> = {
  PENDING: {label: 'Chờ duyệt', tone: 'warning'},
  APPROVED: {label: 'Đã duyệt', tone: 'success'},
  REJECTED: {label: 'Bị từ chối', tone: 'danger'},
};

export function StoreVerificationQueueScreen({userId}: {userId: string}) {
  const queueQuery = useApiResource<{items: StoreVerificationQueueItem[]}>(
    adminMerchantKeys(userId).storeQueue,
    '/admin/store-verifications',
  );

  const [reasons, setReasons] = useState<Record<string, string>>({});
  const [busyKey, setBusyKey] = useState('');
  const [notice, setNotice] = useState<{error: boolean; text: string}>();

  async function viewDocument(fileId: string) {
    setBusyKey(`doc-${fileId}`);
    setNotice(undefined);
    try {
      const signed = await getDownloadUrl(fileId);
      await Linking.openURL(signed.url);
    } catch (error) {
      setNotice({error: true, text: errorMessage(error)});
    } finally {
      setBusyKey('');
    }
  }

  async function review(itemId: string, decision: 'APPROVED' | 'REJECTED') {
    if (busyKey) return;
    const rejectionReason = (reasons[itemId] ?? '').trim();
    if (decision === 'REJECTED' && !rejectionReason) {
      setNotice({error: true, text: 'Cần nhập lý do khi từ chối hồ sơ chi nhánh.'});
      return;
    }

    setBusyKey(`${decision}-${itemId}`);
    setNotice(undefined);
    const owner = currentApiSession();
    try {
      await adminMerchantApi.reviewStoreVerification(itemId, {
        decision,
        ...(decision === 'REJECTED' ? {rejectionReason} : {}),
      });
      assertApiSession(owner);
      await queryClient.invalidateQueries({queryKey: adminMerchantKeys(userId).storeQueue});
      await queryClient.invalidateQueries({queryKey: adminMerchantKeys(userId).stores});
      setNotice({
        error: false,
        text:
          decision === 'APPROVED'
            ? 'Đã duyệt chi nhánh. Chi nhánh hiện đã chuyển sang trạng thái đang hoạt động.'
            : 'Đã từ chối hồ sơ chi nhánh.',
      });
    } catch (error) {
      setNotice({error: true, text: errorMessage(error)});
    } finally {
      setBusyKey('');
    }
  }

  const items = queueQuery.data?.items ?? [];

  return (
    <View style={styles.container}>
      <View style={styles.titleRow}>
        <View style={styles.headIcon}>
          <Building2 size={19} color={BRANCH_COLOR} />
        </View>
        <View style={styles.flexOne}>
          <Text style={typography.section}>Duyệt hồ sơ chi nhánh</Text>
          <Text style={styles.subtitle}>Xét duyệt chi nhánh mới trước khi mở bán suất ăn</Text>
        </View>
      </View>

      {notice ? (
        <View style={[styles.banner, notice.error ? styles.errorBanner : styles.successBanner]}>
          <Text accessibilityLiveRegion="polite" style={notice.error ? styles.errorText : styles.successText}>
            {notice.text}
          </Text>
        </View>
      ) : null}

      {queueQuery.isPending ? (
        <LoadingState label="Đang tải hàng đợi duyệt chi nhánh…" />
      ) : queueQuery.isError ? (
        <ErrorState
          title="Không tải được hàng đợi duyệt"
          message={errorMessage(queueQuery.error)}
          actionLabel="Thử lại"
          onAction={() => {
            queueQuery.refetch();
          }}
        />
      ) : items.length === 0 ? (
        <EmptyState
          title="Không có chi nhánh chờ duyệt"
          message="Tất cả hồ sơ chi nhánh đã được xử lý."
        />
      ) : (
        items.map(item => {
          const badge = STATUS_META[item.status] ?? {label: item.status, tone: 'muted' as BadgeTone};
          return (
            <View key={item.id} style={styles.card}>
              <View style={styles.headerRow}>
                <View style={styles.storeTile}>
                  <Building2 size={17} color={BRANCH_COLOR} />
                </View>
                <View style={styles.info}>
                  <Text style={styles.storeName}>{item.store.name}</Text>
                  <Text style={styles.code}>Mã chi nhánh: {item.store.code}</Text>
                </View>
                <StatusBadge label={badge.label} tone={badge.tone} />
              </View>

              <View style={styles.metaGroup}>
                <View style={styles.metaRow}>
                  <MapPin size={14} color={colors.rose} />
                  <Text style={styles.address}>
                    {item.store.addressLine}, {item.store.city}
                  </Text>
                </View>
                <View style={styles.metaRow}>
                  <Clock3 size={14} color={colors.notification} />
                  <Text style={styles.meta}>Nộp lúc: {formatDateTime(item.submittedAt)}</Text>
                </View>
              </View>

              {item.store.coverFileId ? (
                <Button
                  label="Xem ảnh bìa / tài liệu"
                  variant="secondary"
                  busy={busyKey === `doc-${item.store.coverFileId}`}
                  onPress={() => viewDocument(item.store.coverFileId!)}
                />
              ) : null}

              <FormField label="Lý do từ chối (bắt buộc khi từ chối)">
                <FormField.Label />
                <FormField.Control
                  value={reasons[item.id] ?? ''}
                  onChangeText={val => setReasons(prev => ({...prev, [item.id]: val}))}
                  placeholder="Nhập lý do nếu từ chối…"
                  maxLength={500}
                />
              </FormField>

              <View style={styles.actions}>
                <Button
                  label="Duyệt chi nhánh"
                  busy={busyKey === `APPROVED-${item.id}`}
                  onPress={() => review(item.id, 'APPROVED')}
                />
                <Button
                  label="Từ chối chi nhánh"
                  variant="destructive"
                  busy={busyKey === `REJECTED-${item.id}`}
                  onPress={() => review(item.id, 'REJECTED')}
                />
              </View>
            </View>
          );
        })
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  flexOne: {flex: 1},
  container: {gap: spacing.md, padding: spacing.lg, paddingBottom: spacing.xxl},
  titleRow: {flexDirection: 'row', alignItems: 'center', gap: 12},
  headIcon: {width: 40, height: 40, borderRadius: 12, backgroundColor: BRANCH_BG, alignItems: 'center', justifyContent: 'center'},
  subtitle: {fontSize: 13, color: colors.muted, marginTop: 1},
  card: {
    backgroundColor: colors.surface,
    borderRadius: 14,
    padding: 15,
    gap: 12,
    borderWidth: 1,
    borderColor: colors.border,
  },
  headerRow: {flexDirection: 'row', alignItems: 'center', gap: 10},
  storeTile: {width: 36, height: 36, borderRadius: 10, backgroundColor: BRANCH_BG, alignItems: 'center', justifyContent: 'center'},
  info: {flex: 1, gap: 2},
  storeName: {color: colors.brand, fontSize: 16, fontWeight: '800'},
  code: {color: BRANCH_COLOR, fontSize: 12, fontWeight: '700'},
  metaGroup: {gap: 5, backgroundColor: '#FAFBFD', borderRadius: 10, padding: 10},
  metaRow: {flexDirection: 'row', alignItems: 'center', gap: 6},
  address: {flex: 1, color: colors.text, fontSize: 13, fontWeight: '600'},
  meta: {color: colors.muted, fontSize: 12},
  actions: {gap: spacing.xs},
  banner: {borderRadius: 12, padding: 12, borderWidth: 1},
  errorBanner: {backgroundColor: colors.dangerSurface, borderColor: '#F2C9C3'},
  errorText: {color: colors.danger, fontSize: 13, fontWeight: '600'},
  successBanner: {backgroundColor: colors.successSurface, borderColor: '#C5E6DA'},
  successText: {color: colors.success, fontSize: 13, fontWeight: '600'},
});
