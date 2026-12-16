import {useState} from 'react';
import {Pressable, StyleSheet, Text, View} from 'react-native';
import {assertApiSession, currentApiSession} from '../../../shared/api/client';
import {errorMessage} from '../../../shared/api/envelope';
import {queryClient} from '../../../shared/api/query-client';
import {useApiResource} from '../../../shared/hooks/useApiResource';
import {colors, radii, spacing} from '../../../shared/theme/tokens';
import {Button, Card, ErrorState, LoadingState, StatusBadge, typography} from '../../../shared/ui/components';
import {FormField} from '../../../shared/ui/FormField';
import {
  merchantApi,
  merchantKeys,
  type MerchantRole,
  type StaffMember,
  type StoreRecord,
} from '../api/merchant-api';

const ROLES: MerchantRole[] = ['OWNER', 'MANAGER', 'STAFF'];

export function StaffManagementSection({
  userId,
  merchantId,
  myRole,
  stores,
}: {
  userId: string;
  merchantId: string;
  myRole: MerchantRole;
  stores: StoreRecord[];
}) {
  const isOwner = myRole === 'OWNER';
  const staffQuery = useApiResource<{items: StaffMember[]}>(
    merchantKeys(userId).staff(merchantId),
    `/merchants/${merchantId}/staff`,
    {enabled: myRole !== 'STAFF'},
  );

  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<'MANAGER' | 'STAFF'>('STAFF');
  const [busyKey, setBusyKey] = useState('');
  const [notice, setNotice] = useState<{error: boolean; text: string}>();
  const [editingMemberId, setEditingMemberId] = useState<string>();
  const [selectedStoreIds, setSelectedStoreIds] = useState<string[]>([]);

  if (myRole === 'STAFF') {
    return (
      <Card>
        <Text style={typography.body}>
          Chỉ chủ sở hữu (OWNER) hoặc quản lý (MANAGER) mới xem được danh sách nhân viên.
        </Text>
      </Card>
    );
  }

  async function runAction(key: string, action: () => Promise<void>, successText: string) {
    if (busyKey) return;
    setNotice(undefined);
    setBusyKey(key);
    const owner = currentApiSession();
    try {
      await action();
      assertApiSession(owner);
      await queryClient.invalidateQueries({queryKey: merchantKeys(userId).staff(merchantId)});
      await queryClient.invalidateQueries({queryKey: merchantKeys(userId).all});
      setNotice({error: false, text: successText});
    } catch (error) {
      setNotice({error: true, text: errorMessage(error)});
    } finally {
      setBusyKey('');
    }
  }

  async function sendInvite() {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(inviteEmail.trim())) {
      setNotice({error: true, text: 'Email nhân viên chưa hợp lệ.'});
      return;
    }
    await runAction(
      'invite',
      async () => {
        await merchantApi.inviteStaff(merchantId, {
          email: inviteEmail.trim().toLowerCase(),
          role: inviteRole,
        });
        setInviteEmail('');
      },
      'Đã gửi lời mời nhân viên.',
    );
  }

  function startAssignStores(member: StaffMember) {
    setEditingMemberId(member.id);
    setSelectedStoreIds(member.storeAccess.map(entry => entry.storeId));
  }

  function toggleStore(storeId: string) {
    setSelectedStoreIds(prev =>
      prev.includes(storeId) ? prev.filter(id => id !== storeId) : [...prev, storeId],
    );
  }

  return (
    <View style={styles.container}>
      {isOwner ? (
        <Card style={styles.card}>
          <Text style={typography.section}>Mời nhân viên mới</Text>
          <FormField label="Email nhân viên">
            <FormField.Label />
            <FormField.Control
              value={inviteEmail}
              onChangeText={setInviteEmail}
              keyboardType="email-address"
              autoCapitalize="none"
              placeholder="staff@campus.edu.vn"
            />
          </FormField>
          <View style={styles.roleRow}>
            {(['STAFF', 'MANAGER'] as const).map(role => (
              <Pressable
                key={role}
                accessibilityRole="button"
                onPress={() => setInviteRole(role)}
                style={[styles.chip, inviteRole === role && styles.activeChip]}>
                <Text style={[styles.chipText, inviteRole === role && styles.activeChipText]}>
                  {role}
                </Text>
              </Pressable>
            ))}
          </View>
          <Button label="Gửi lời mời" onPress={sendInvite} busy={busyKey === 'invite'} />
        </Card>
      ) : null}

      {notice ? (
        <Text accessibilityLiveRegion="polite" style={notice.error ? styles.error : styles.success}>
          {notice.text}
        </Text>
      ) : null}

      {staffQuery.isPending ? (
        <LoadingState label="Đang tải danh sách nhân viên…" />
      ) : staffQuery.isError ? (
        <ErrorState
          title="Không tải được nhân viên"
          message={errorMessage(staffQuery.error)}
          actionLabel="Thử lại"
          onAction={() => {
            staffQuery.refetch();
          }}
        />
      ) : (
        staffQuery.data.items.map(member => {
          const isEditingStores = editingMemberId === member.id;
          return (
            <Card key={member.id} style={styles.card}>
              <View style={styles.memberHeader}>
                <View style={styles.memberInfo}>
                  <Text style={styles.memberName}>{member.user.displayName}</Text>
                  <Text style={typography.body}>{member.user.email}</Text>
                </View>
                <StatusBadge label={member.role} />
              </View>

              <Text style={styles.meta}>
                Chi nhánh được gán:{' '}
                {member.role === 'OWNER'
                  ? 'Tất cả chi nhánh'
                  : member.storeAccess.length > 0
                    ? member.storeAccess
                        .map(a => stores.find(s => s.id === a.storeId)?.name ?? a.storeId)
                        .join(', ')
                    : 'Chưa gán chi nhánh'}
              </Text>

              {isOwner ? (
                <View style={styles.ownerActions}>
                  <View style={styles.roleRow}>
                    {ROLES.filter(r => r !== member.role).map(role => (
                      <Pressable
                        key={role}
                        accessibilityRole="button"
                        onPress={() =>
                          runAction(
                            `role-${member.id}-${role}`,
                            () => merchantApi.changeStaffRole(merchantId, member.id, role).then(() => undefined),
                            `Đã đổi vai trò thành ${role}.`,
                          )
                        }
                        style={styles.chip}>
                        <Text style={styles.chipText}>Đổi sang {role}</Text>
                      </Pressable>
                    ))}
                  </View>

                  {member.role !== 'OWNER' ? (
                    <>
                      <Button
                        label={isEditingStores ? 'Đang chọn chi nhánh…' : 'Gán chi nhánh'}
                        variant="secondary"
                        onPress={() =>
                          isEditingStores ? setEditingMemberId(undefined) : startAssignStores(member)
                        }
                      />
                      {isEditingStores ? (
                        <View style={styles.assignBox}>
                          <View style={styles.roleRow}>
                            {stores.map(store => {
                              const selected = selectedStoreIds.includes(store.id);
                              return (
                                <Pressable
                                  key={store.id}
                                  accessibilityRole="button"
                                  onPress={() => toggleStore(store.id)}
                                  style={[styles.chip, selected && styles.activeChip]}>
                                  <Text style={[styles.chipText, selected && styles.activeChipText]}>
                                    {store.name}
                                  </Text>
                                </Pressable>
                              );
                            })}
                          </View>
                          <Button
                            label="Lưu phân công chi nhánh"
                            busy={busyKey === `assign-${member.id}`}
                            onPress={() =>
                              runAction(
                                `assign-${member.id}`,
                                async () => {
                                  await merchantApi.assignStores(merchantId, member.id, selectedStoreIds);
                                  setEditingMemberId(undefined);
                                },
                                'Đã cập nhật chi nhánh phụ trách.',
                              )
                            }
                          />
                        </View>
                      ) : null}

                      {member.userId !== userId ? (
                        <Button
                          label="Chuyển quyền chủ sở hữu (OWNER)"
                          variant="secondary"
                          busy={busyKey === `transfer-${member.id}`}
                          onPress={() =>
                            runAction(
                              `transfer-${member.id}`,
                              () => merchantApi.transferOwnership(merchantId, member.id).then(() => undefined),
                              'Đã chuyển quyền chủ sở hữu.',
                            )
                          }
                        />
                      ) : null}
                    </>
                  ) : null}

                  <Button
                    label="Thu hồi quyền"
                    variant="plain"
                    busy={busyKey === `remove-${member.id}`}
                    onPress={() =>
                      runAction(
                        `remove-${member.id}`,
                        () => merchantApi.removeStaff(merchantId, member.id).then(() => undefined),
                        'Đã thu hồi thành viên.',
                      )
                    }
                  />
                </View>
              ) : null}
            </Card>
          );
        })
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {gap: spacing.md},
  card: {gap: spacing.sm},
  memberHeader: {flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: spacing.sm},
  memberInfo: {flex: 1, gap: 2},
  memberName: {color: colors.text, fontSize: 16, fontWeight: '700'},
  meta: {color: colors.muted, fontSize: 13},
  roleRow: {flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs},
  chip: {
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  activeChip: {backgroundColor: colors.primary, borderColor: colors.primary},
  chipText: {color: colors.text, fontSize: 13, fontWeight: '700'},
  activeChipText: {color: colors.surface},
  ownerActions: {gap: spacing.xs, paddingTop: spacing.xs},
  assignBox: {gap: spacing.sm, paddingTop: spacing.xs},
  error: {color: colors.danger, fontSize: 14},
  success: {color: colors.primary, fontSize: 14, fontWeight: '700'},
});
