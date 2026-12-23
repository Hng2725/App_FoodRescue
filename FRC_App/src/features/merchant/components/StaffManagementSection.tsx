import {useState} from 'react';
import {Pressable, StyleSheet, Text, View} from 'react-native';
import {assertApiSession, currentApiSession} from '../../../shared/api/client';
import {errorMessage} from '../../../shared/api/envelope';
import {queryClient} from '../../../shared/api/query-client';
import {useApiResource} from '../../../shared/hooks/useApiResource';
import {colors, radii, spacing} from '../../../shared/theme/tokens';
import {
  Button,
  Card,
  ErrorState,
  LoadingState,
  typography,
} from '../../../shared/ui/components';
import {FormField} from '../../../shared/ui/FormField';
import {
  merchantApi,
  merchantKeys,
  type MerchantRole,
  type StaffMember,
  type StoreRecord,
} from '../api/merchant-api';
import {
  AntDeleteOutlined,
  AntMailOutlined,
  AntShopFilled,
  AntSwapOutlined,
  AntTeamOutlined,
  AntUserAddOutlined,
} from './MerchantAntIcons';

const ROLE_TAG_STYLES: Record<
  MerchantRole,
  {color: string; backgroundColor: string; borderColor: string}
> = {
  OWNER: {color: colors.success, backgroundColor: colors.successSurface, borderColor: '#C5E6DA'},
  MANAGER: {color: colors.warning, backgroundColor: colors.warningSurface, borderColor: '#F1DFAF'},
  STAFF: {color: colors.muted, backgroundColor: colors.background, borderColor: colors.border},
};

const STAFF_ROLES: Array<'MANAGER' | 'STAFF'> = ['MANAGER', 'STAFF'];

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'NV';
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return (parts[0]![0]! + parts[parts.length - 1]![0]!).toUpperCase();
}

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

  const [showInvite, setShowInvite] = useState(false);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<'MANAGER' | 'STAFF'>('STAFF');
  const [busyKey, setBusyKey] = useState('');
  const [notice, setNotice] = useState<{error: boolean; text: string}>();
  const [editingMemberId, setEditingMemberId] = useState<string>();
  const [selectedStoreIds, setSelectedStoreIds] = useState<string[]>([]);

  if (myRole === 'STAFF') {
    return (
      <Card style={styles.emptyRoleCard}>
        <AntTeamOutlined size={24} color={colors.muted} />
        <Text style={typography.body}>
          Chỉ OWNER hoặc MANAGER mới xem được danh sách nhân viên.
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
        setShowInvite(false);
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
      <View style={styles.topRow}>
        <Text style={styles.listHeading}>
          Nhân viên ({staffQuery.data?.items.length ?? 0})
        </Text>
        {isOwner ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => setShowInvite(v => !v)}
            style={({pressed}) => [styles.inviteToggle, pressed && styles.pressed]}>
            <AntUserAddOutlined size={15} color={colors.primary} />
            <Text style={styles.inviteToggleText}>{showInvite ? 'Đóng' : 'Mời nhân viên'}</Text>
          </Pressable>
        ) : null}
      </View>

      {isOwner && showInvite ? (
        <View style={styles.inviteCard}>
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

          <View style={styles.rolePickRow}>
            {(['STAFF', 'MANAGER'] as const).map(role => {
              const active = inviteRole === role;
              return (
                <Pressable
                  key={role}
                  accessibilityRole="button"
                  onPress={() => setInviteRole(role)}
                  style={[styles.rolePickChip, active && styles.rolePickChipActive]}>
                  <Text style={[styles.rolePickText, active && styles.rolePickTextActive]}>
                    {role === 'STAFF' ? 'Nhân viên' : 'Quản lý'}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <Button
            label="Gửi lời mời"
            icon={<AntMailOutlined size={15} color={colors.surface} />}
            onPress={sendInvite}
            busy={busyKey === 'invite'}
          />
        </View>
      ) : null}

      {notice ? (
        <View style={[styles.noticeBox, notice.error ? styles.noticeError : styles.noticeSuccess]}>
          <Text accessibilityLiveRegion="polite" style={notice.error ? styles.textDanger : styles.textSuccess}>
            {notice.text}
          </Text>
        </View>
      ) : null}

      {staffQuery.isPending ? (
        <LoadingState label="Đang tải nhân viên…" />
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
        <View style={styles.groupedList}>
          {staffQuery.data.items.map((member, index) => {
            const isEditingStores = editingMemberId === member.id;
            const assignedNames =
              member.role === 'OWNER'
                ? ['Tất cả chi nhánh']
                : member.storeAccess.map(
                    a => stores.find(s => s.id === a.storeId)?.name ?? a.storeId,
                  );

            return (
              <View
                key={member.id}
                style={[styles.memberRow, index > 0 && styles.rowDivider]}>
                <View style={styles.memberHeader}>
                  <View style={styles.avatar}>
                    <Text style={styles.avatarText}>{initials(member.user.displayName)}</Text>
                  </View>
                  <View style={styles.memberInfo}>
                    <Text style={styles.memberName} numberOfLines={1}>
                      {member.user.displayName}
                    </Text>
                    <Text style={styles.memberEmail} numberOfLines={1}>
                      {member.user.email}
                    </Text>
                  </View>
                  <Text style={[styles.roleTag, ROLE_TAG_STYLES[member.role]]}>{member.role}</Text>
                </View>

                <View style={styles.branchLine}>
                  <AntShopFilled size={12} color="#B8561B" />
                  <Text style={styles.meta} numberOfLines={1}>
                    {assignedNames.length > 0 ? assignedNames.join(', ') : 'Chưa gán chi nhánh'}
                  </Text>
                </View>

                {isOwner && member.role !== 'OWNER' ? (
                  <View style={styles.ownerActions}>
                    <View style={styles.actionRow}>
                      {STAFF_ROLES.filter(r => r !== member.role).map(role => (
                        <Pressable
                          key={role}
                          accessibilityRole="button"
                          onPress={() =>
                            runAction(
                              `role-${member.id}-${role}`,
                              () =>
                                merchantApi
                                  .changeStaffRole(merchantId, member.id, role)
                                  .then(() => undefined),
                              `Đã đổi vai trò thành ${role}.`,
                            )
                          }
                          style={({pressed}) => [styles.actionChip, pressed && styles.pressed]}>
                          <AntSwapOutlined size={12} color={colors.primary} />
                          <Text style={styles.actionChipText}>Sang {role}</Text>
                        </Pressable>
                      ))}

                      <Pressable
                        accessibilityRole="button"
                        onPress={() =>
                          isEditingStores ? setEditingMemberId(undefined) : startAssignStores(member)
                        }
                        style={({pressed}) => [styles.actionChip, pressed && styles.pressed]}>
                        <AntShopFilled size={12} color={colors.primary} />
                        <Text style={styles.actionChipText}>
                          {isEditingStores ? 'Đóng' : 'Chi nhánh'}
                        </Text>
                      </Pressable>
                    </View>

                    {isEditingStores ? (
                      <View style={styles.assignBox}>
                        <View style={styles.chipRow}>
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
                          label="Lưu chi nhánh"
                          busy={busyKey === `assign-${member.id}`}
                          onPress={() =>
                            runAction(
                              `assign-${member.id}`,
                              async () => {
                                await merchantApi.assignStores(
                                  merchantId,
                                  member.id,
                                  selectedStoreIds,
                                );
                                setEditingMemberId(undefined);
                              },
                              'Đã cập nhật chi nhánh.',
                            )
                          }
                        />
                      </View>
                    ) : null}

                    <View style={styles.footerActions}>
                      {member.userId !== userId ? (
                        <Pressable
                          accessibilityRole="button"
                          onPress={() =>
                            runAction(
                              `transfer-${member.id}`,
                              () =>
                                merchantApi
                                  .transferOwnership(merchantId, member.id)
                                  .then(() => undefined),
                              'Đã chuyển quyền chủ sở hữu.',
                            )
                          }
                          style={({pressed}) => [styles.textLink, pressed && styles.pressed]}>
                          <Text style={styles.textLinkLabel}>Chuyển OWNER</Text>
                        </Pressable>
                      ) : null}

                      <Pressable
                        accessibilityRole="button"
                        onPress={() =>
                          runAction(
                            `remove-${member.id}`,
                            () =>
                              merchantApi.removeStaff(merchantId, member.id).then(() => undefined),
                            'Đã gỡ nhân viên.',
                          )
                        }
                        style={({pressed}) => [styles.textLink, pressed && styles.pressed]}>
                        <AntDeleteOutlined size={12} color={colors.danger} />
                        <Text style={[styles.textLinkLabel, styles.textDanger]}>Gỡ quyền</Text>
                      </Pressable>
                    </View>
                  </View>
                ) : null}
              </View>
            );
          })}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {gap: 12},
  pressed: {opacity: 0.7},
  emptyRoleCard: {alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.xl},
  topRow: {flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between'},
  listHeading: {color: colors.brand, fontSize: 18, fontWeight: '800'},
  inviteToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: colors.tint,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 9,
  },
  inviteToggleText: {color: colors.primary, fontSize: 13, fontWeight: '700'},
  inviteCard: {
    backgroundColor: colors.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 15,
    gap: 12,
  },
  rolePickRow: {flexDirection: 'row', gap: spacing.sm},
  rolePickChip: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 9,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  rolePickChipActive: {backgroundColor: colors.tint, borderColor: colors.tint},
  rolePickText: {color: colors.muted, fontSize: 13, fontWeight: '600'},
  rolePickTextActive: {color: colors.primary, fontWeight: '700'},

  noticeBox: {padding: 12, borderRadius: 12, borderWidth: 1},
  noticeError: {backgroundColor: colors.dangerSurface, borderColor: '#F2C9C3'},
  noticeSuccess: {backgroundColor: colors.successSurface, borderColor: '#C5E6DA'},
  textDanger: {color: colors.danger, fontSize: 13, fontWeight: '600'},
  textSuccess: {color: colors.success, fontSize: 13, fontWeight: '600'},

  groupedList: {
    backgroundColor: colors.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 15,
  },
  memberRow: {paddingVertical: 14, gap: 8},
  rowDivider: {borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border},
  memberHeader: {flexDirection: 'row', alignItems: 'center', gap: 11},
  avatar: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#EEF3F7',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {color: colors.brand, fontSize: 13, fontWeight: '700'},
  memberInfo: {flex: 1, gap: 2},
  memberName: {color: colors.text, fontSize: 15, fontWeight: '700'},
  memberEmail: {color: colors.muted, fontSize: 12},
  roleTag: {
    fontSize: 11,
    fontWeight: '700',
    borderWidth: 1,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radii.small,
    overflow: 'hidden',
  },
  branchLine: {flexDirection: 'row', alignItems: 'center', gap: 5, paddingLeft: 49},
  meta: {flex: 1, color: colors.muted, fontSize: 12},

  ownerActions: {gap: 8, paddingLeft: 49, paddingTop: 2},
  actionRow: {flexDirection: 'row', gap: 8},
  actionChip: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    minHeight: 36,
    borderRadius: 9,
    backgroundColor: colors.tint,
  },
  actionChipText: {color: colors.primary, fontSize: 12, fontWeight: '700'},
  assignBox: {gap: 8},
  chipRow: {flexDirection: 'row', flexWrap: 'wrap', gap: 6},
  chip: {
    borderRadius: 9,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  activeChip: {backgroundColor: colors.tint, borderColor: colors.tint},
  chipText: {color: colors.muted, fontSize: 12, fontWeight: '600'},
  activeChipText: {color: colors.primary, fontWeight: '700'},
  footerActions: {flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: 2},
  textLink: {flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: 2},
  textLinkLabel: {color: colors.muted, fontSize: 12, fontWeight: '600'},
});
