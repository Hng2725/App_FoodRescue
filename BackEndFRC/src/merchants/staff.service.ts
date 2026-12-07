import { Inject, Injectable } from "@nestjs/common";
import { AccessPolicyService } from "../access/access-policy.service";
import { TokenService } from "../auth/token.service";
import {
  TRANSACTIONAL_EMAIL_PORT,
  type TransactionalEmailPort,
} from "../notifications/ports/transactional-email.port";
import type { MerchantMembershipRole } from "../generated/prisma/enums";
import type { AssignStoresDto } from "./dto/assign-stores.dto";
import type { InviteStaffDto } from "./dto/invite-staff.dto";
import { MerchantRepository } from "./repositories/merchant.repository";
import { EntitlementService } from "../subscriptions/entitlement.service";

@Injectable()
export class StaffService {
  constructor(
    @Inject(MerchantRepository) private readonly merchants: MerchantRepository,
    @Inject(AccessPolicyService) private readonly policy: AccessPolicyService,
    @Inject(TokenService) private readonly tokens: TokenService,
    @Inject(TRANSACTIONAL_EMAIL_PORT)
    private readonly email: TransactionalEmailPort,
    @Inject(EntitlementService) private readonly entitlements: EntitlementService,
  ) {}

  async invite(userId: string, merchantId: string, input: InviteStaffDto) {
    await this.policy.requireMerchantAccess(userId, merchantId, "OWNER");
    await this.entitlements.assertCanAddStaff(merchantId);
    const emailAddress = input.email.trim().toLowerCase();
    const rawToken = this.tokens.generateRefreshToken();
    const invitation = await this.merchants.createInvitation({
      merchantId,
      email: emailAddress,
      role: input.role,
      tokenHash: this.tokens.hashOpaqueToken(rawToken),
      invitedByUserId: userId,
      expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
    });
    const [merchant, inviter] = await Promise.all([
      this.merchants.getMerchant(merchantId),
      this.merchants.getUser(userId),
    ]);
    await this.email.sendStaffInvitation({
      email: emailAddress,
      inviterName: inviter?.displayName ?? "Merchant owner",
      merchantName: merchant?.displayName ?? "Merchant",
      token: rawToken,
    });
    return invitation;
  }

  acceptInvitation(rawToken: string, userId: string) {
    return this.merchants.acceptInvitation(
      this.tokens.hashOpaqueToken(rawToken),
      userId,
      new Date(),
    );
  }

  async listStaff(userId: string, merchantId: string) {
    await this.policy.requireMerchantAccess(userId, merchantId, "MANAGER");
    return { items: await this.merchants.listStaff(merchantId) };
  }

  async changeRole(
    userId: string,
    merchantId: string,
    membershipId: string,
    role: MerchantMembershipRole,
  ) {
    await this.policy.requireMerchantAccess(userId, merchantId, "OWNER");
    return this.merchants.changeRole(merchantId, membershipId, role);
  }

  async assignStores(
    userId: string,
    merchantId: string,
    membershipId: string,
    input: AssignStoresDto,
  ) {
    await this.policy.requireMerchantAccess(userId, merchantId, "OWNER");
    return this.merchants.assignStores(merchantId, membershipId, input.storeIds);
  }

  async removeMember(userId: string, merchantId: string, membershipId: string) {
    await this.policy.requireMerchantAccess(userId, merchantId, "OWNER");
    return this.merchants.removeMember(merchantId, membershipId, new Date());
  }

  async transferOwnership(
    userId: string,
    merchantId: string,
    targetMembershipId: string,
  ) {
    await this.policy.requireMerchantAccess(userId, merchantId, "OWNER");
    await this.merchants.transferOwnership(
      merchantId,
      userId,
      targetMembershipId,
    );
    return { transferred: true };
  }
}
