import { HttpStatus, Inject, Injectable } from "@nestjs/common";
import { AppError } from "../common/errors/app-error";
import type { MerchantMembershipRole } from "../generated/prisma/enums";
import { PrismaService } from "../database/prisma.service";

const ROLE_RANK: Record<MerchantMembershipRole, number> = {
  STAFF: 1,
  MANAGER: 2,
  OWNER: 3,
};

export type MerchantAccess =
  | { kind: "ADMIN"; merchantId: string }
  | {
      kind: "MEMBERSHIP";
      merchantId: string;
      membershipId: string;
      role: MerchantMembershipRole;
    };

export type StoreAccess =
  | { kind: "ADMIN"; merchantId: string; storeId: string }
  | {
      kind: "MEMBERSHIP";
      merchantId: string;
      storeId: string;
      membershipId: string;
      role: MerchantMembershipRole;
    };

@Injectable()
export class AccessPolicyService {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  async requireMerchantAccess(
    userId: string,
    merchantId: string,
    minimumRole: MerchantMembershipRole = "STAFF",
  ): Promise<MerchantAccess> {
    const roles = await this.globalRoles(userId);
    if (roles.includes("ADMIN")) return { kind: "ADMIN", merchantId };

    const membership = await this.prisma.merchantMembership.findUnique({
      where: { merchantId_userId: { merchantId, userId } },
      select: { id: true, role: true, status: true },
    });
    if (membership !== null && membership.status !== "ACTIVE") {
      throw this.forbidden();
    }
    if (membership === null) {
      if (roles.includes("MERCHANT")) {
        const hasAnotherTenant =
          (await this.prisma.merchantMembership.findFirst({
            where: { userId, status: "ACTIVE" },
            select: { id: true },
          })) !== null;
        if (hasAnotherTenant) throw this.notFound();
      }
      throw this.forbidden();
    }
    this.assertMinimumRole(membership.role, minimumRole);
    return {
      kind: "MEMBERSHIP",
      merchantId,
      membershipId: membership.id,
      role: membership.role,
    };
  }

  async requireStoreAccess(
    userId: string,
    storeId: string,
    minimumRole: MerchantMembershipRole = "STAFF",
  ): Promise<StoreAccess> {
    const store = await this.prisma.store.findUnique({
      where: { id: storeId },
      select: { id: true, merchantId: true },
    });
    if (store === null) throw this.notFound();

    const merchantAccess = await this.requireMerchantAccess(
      userId,
      store.merchantId,
      minimumRole,
    );
    if (merchantAccess.kind === "ADMIN") {
      return { ...merchantAccess, storeId };
    }
    if (merchantAccess.role !== "OWNER") {
      const assignment = await this.prisma.membershipStore.findUnique({
        where: {
          membershipId_storeId: {
            membershipId: merchantAccess.membershipId,
            storeId,
          },
        },
        select: { membershipId: true },
      });
      if (assignment === null) throw this.notFound();
    }
    return { ...merchantAccess, storeId };
  }

  private async globalRoles(userId: string): Promise<string[]> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { roles: { select: { role: true } } },
    });
    if (user === null) throw this.forbidden();
    return user.roles.map(({ role }) => role);
  }

  private assertMinimumRole(
    actual: MerchantMembershipRole,
    required: MerchantMembershipRole,
  ): void {
    if (ROLE_RANK[actual] < ROLE_RANK[required]) throw this.forbidden();
  }

  private forbidden(): AppError {
    return new AppError(
      "FORBIDDEN",
      HttpStatus.FORBIDDEN,
      "This action is not allowed",
    );
  }

  private notFound(): AppError {
    return new AppError(
      "NOT_FOUND",
      HttpStatus.NOT_FOUND,
      "Resource not found",
    );
  }
}
