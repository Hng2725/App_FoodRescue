import {useState} from 'react';
import {Linking, StyleSheet, Text, View} from 'react-native';
import {assertApiSession, currentApiSession} from '../../../shared/api/client';
import {errorMessage} from '../../../shared/api/envelope';
import {queryClient} from '../../../shared/api/query-client';
import {getDownloadUrl} from '../../../shared/files/download-file';
import {useApiResource} from '../../../shared/hooks/useApiResource';
import {colors, spacing} from '../../../shared/theme/tokens';
import {
  Button,
  Card,
  EmptyState,
  ErrorState,
  LoadingState,
  StatusBadge,
  typography,
} from '../../../shared/ui/components';
import {FormField} from '../../../shared/ui/FormField';
import {
  adminMerchantApi,
  adminMerchantKeys,
  type StoreVerificationQueueItem,
} from '../api/admin-merchant-api';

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
            ? 'Đã duyệt chi nhánh. Chi nhánh hiện đã chuyển sang trạng thái ACTIVE.'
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
      <Text style={typography.section}>Duyệt hồ sơ chi nhánh</Text>

      {notice ? (
        <Text accessibilityLiveRegion="polite" style={notice.error ? styles.error : styles.success}>
          {notice.text}
        </Text>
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
        items.map(item => (
          <Card key={item.id} style={styles.card}>
            <View style={styles.headerRow}>
              <View style={styles.info}>
                <Text style={styles.storeName}>{item.store.name}</Text>
                <Text style={styles.meta}>Mã: {item.store.code}</Text>
                <Text style={typography.body}>
                  {item.store.addressLine}, {item.store.city}
                </Text>
                <Text style={styles.meta}>Nộp lúc: {item.submittedAt}</Text>
              </View>
              <StatusBadge label={item.status} />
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
                variant="secondary"
                busy={busyKey === `REJECTED-${item.id}`}
                onPress={() => review(item.id, 'REJECTED')}
              />
            </View>
          </Card>
        ))
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {gap: spacing.md, padding: spacing.md},
  card: {gap: spacing.sm},
  headerRow: {flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: spacing.sm},
  info: {flex: 1, gap: 2},
  storeName: {color: colors.text, fontSize: 16, fontWeight: '800'},
  meta: {color: colors.muted, fontSize: 13},
  actions: {gap: spacing.xs},
  error: {color: colors.danger, fontSize: 14},
  success: {color: colors.primary, fontSize: 14, fontWeight: '700'},
});

