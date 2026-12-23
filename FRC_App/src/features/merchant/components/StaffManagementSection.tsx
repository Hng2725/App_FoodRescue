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
        <View style={styles.surface}>
          <View style={styles.sectionTitleRow}>
            <AntUserAddOutlined size={17} color={colors.primary} />
            <Text style={styles.sectionTitle}>Mời nhân viên mới</Text>
          </View>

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
                    {role === 'STAFF' ? 'Nhân viên (STAFF)' : 'Quản lý (MANAGER)'}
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
        <View
          style={[
            styles.noticeBox,
            notice.error ? styles.noticeError : styles.noticeSuccess,
          ]}>
          <Text
            accessibilityLiveRegion="polite"
            style={notice.error ? styles.textDanger : styles.textSuccess}>
            {notice.text}
          </Text>
        </View>
      ) : null}

      <Text style={styles.listHeading}>
        Nhân sự hiện tại ({staffQuery.data?.items.length ?? 0})
      </Text>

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
                  <AntShopFilled size={13} color={colors.muted} />
                  <Text style={styles.meta} numberOfLines={2}>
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
                          style={({pressed}) => [styles.outlineBtn, pressed && styles.pressed]}>
                          <AntSwapOutlined size={13} color={colors.primary} />
                          <Text style={styles.outlineBtnText}>Đổi sang {role}</Text>
                        </Pressable>
                      ))}

                      <Pressable
                        accessibilityRole="button"
                        onPress={() =>
                          isEditingStores ? setEditingMemberId(undefined) : startAssignStores(member)
                        }
                        style={({pressed}) => [styles.outlineBtn, pressed && styles.pressed]}>
                        <AntShopFilled size={13} color={colors.primary} />
                        <Text style={styles.outlineBtnText}>
                          {isEditingStores ? 'Đóng chọn CN' : 'Gán chi nhánh'}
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
                          label="Lưu phân công chi nhánh"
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
                              'Đã cập nhật chi nhánh phụ trách.',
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
                          <AntSwapOutlined size={13} color={colors.muted} />
                          <Text style={styles.textLinkLabel}>Chuyển quyền OWNER</Text>
                        </Pressable>
                      ) : null}

                      <Pressable
                        accessibilityRole="button"
                        onPress={() =>
                          runAction(
                            `remove-${member.id}`,
                            () =>
                              merchantApi.removeStaff(merchantId, member.id).then(() => undefined),
                            'Đã thu hồi thành viên.',
                          )
                        }
                        style={({pressed}) => [styles.textLink, pressed && styles.pressed]}>
                        <AntDeleteOutlined size={13} color={colors.danger} />
                        <Text style={[styles.textLinkLabel, styles.textDanger]}>Thu hồi quyền</Text>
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
  container: {gap: spacing.md},
  pressed: {opacity: 0.7},
  emptyRoleCard: {alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.xl},
  surface: {
    backgroundColor: colors.surface,
    borderRadius: radii.medium,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    gap: spacing.md,
  },
  sectionTitleRow: {flexDirection: 'row', alignItems: 'center', gap: spacing.sm},
  sectionTitle: {color: colors.text, fontSize: 16, fontWeight: '700'},
  rolePickRow: {flexDirection: 'row', gap: spacing.sm},
  rolePickChip: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 10,
    borderRadius: radii.small,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  rolePickChipActive: {backgroundColor: colors.tint, borderColor: colors.primary},
  rolePickText: {color: colors.muted, fontSize: 13, fontWeight: '600'},
  rolePickTextActive: {color: colors.primary, fontWeight: '700'},

  noticeBox: {padding: spacing.md, borderRadius: radii.medium, borderWidth: 1},
  noticeError: {backgroundColor: colors.dangerSurface, borderColor: colors.danger},
  noticeSuccess: {backgroundColor: colors.successSurface, borderColor: colors.success},
  textDanger: {color: colors.danger, fontSize: 13, fontWeight: '600'},
  textSuccess: {color: colors.success, fontSize: 13, fontWeight: '600'},

  listHeading: {color: colors.text, fontSize: 17, fontWeight: '800', letterSpacing: -0.2},
  groupedList: {
    backgroundColor: colors.surface,
    borderRadius: radii.medium,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.lg,
  },
  memberRow: {paddingVertical: spacing.md, gap: spacing.sm},
  rowDivider: {borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border},
  memberHeader: {flexDirection: 'row', alignItems: 'center', gap: spacing.md},
  avatar: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: colors.tint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {color: colors.primary, fontSize: 13, fontWeight: '800'},
  memberInfo: {flex: 1, gap: 2},
  memberName: {color: colors.text, fontSize: 15, fontWeight: '700'},
  memberEmail: {color: colors.muted, fontSize: 12},
  roleTag: {
    color: colors.muted,
    fontSize: 11,
    fontWeight: '700',
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radii.small,
    overflow: 'hidden',
  },
  branchLine: {flexDirection: 'row', alignItems: 'center', gap: 6, paddingLeft: 50},
  meta: {flex: 1, color: colors.muted, fontSize: 12},

  ownerActions: {gap: spacing.sm, paddingTop: spacing.xs},
  actionRow: {flexDirection: 'row', gap: spacing.sm},
  outlineBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    minHeight: 38,
    borderRadius: radii.small,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  outlineBtnText: {color: colors.primary, fontSize: 12, fontWeight: '700'},
  assignBox: {gap: spacing.sm, paddingTop: spacing.xs},
  chipRow: {flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs},
  chip: {
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  activeChip: {backgroundColor: colors.primary, borderColor: colors.primary},
  chipText: {color: colors.text, fontSize: 13, fontWeight: '600'},
  activeChipText: {color: colors.surface},
  footerActions: {flexDirection: 'row', alignItems: 'center', gap: spacing.lg, paddingTop: 2},
  textLink: {flexDirection: 'row', alignItems: 'center', gap: 5, paddingVertical: 2},
  textLinkLabel: {color: colors.muted, fontSize: 12, fontWeight: '600'},
});
