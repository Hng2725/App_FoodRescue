import { HttpStatus, Inject, Injectable } from "@nestjs/common";
import { AppError } from "../../common/errors/app-error";
import { PrismaService } from "../../database/prisma.service";
import type { Prisma } from "../../generated/prisma/client";
import type { MerchantMembershipRole } from "../../generated/prisma/enums";
import type { CreateMerchantDto } from "../dto/create-merchant.dto";
import type { CreateStoreDto } from "../dto/create-store.dto";

const cancellationPolicySelect = {
  id: true,
  name: true,
  buyerCancellationCutoffMinutes: true,
  merchant: { select: { displayName: true } },
} satisfies Prisma.StoreSelect;

export type StoreCancellationPolicyRow = Prisma.StoreGetPayload<{ select: typeof cancellationPolicySelect }>;

function activeOwnerMembership(userId: string): Prisma.MerchantMembershipWhereInput {
  return { userId, status: "ACTIVE", role: "OWNER" };
}

function ownedStores(userId: string): Prisma.StoreWhereInput {
  return {
    deletedAt: null,
    merchant: { deletedAt: null, memberships: { some: activeOwnerMembership(userId) } },
  };
}

@Injectable()
export class MerchantRepository {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  async listUserMerchants(userId: string) {
    const memberships = await this.prisma.merchantMembership.findMany({
      where: {
        userId,
        status: "ACTIVE",
        merchant: { deletedAt: null },
      },
      include: {
        merchant: true,
        storeAccess: { select: { storeId: true } },
      },
      orderBy: { joinedAt: "asc" },
    });
    return memberships.map(({ merchant, storeAccess, id, role, status, joinedAt }) => ({
      ...merchant,
      membership: {
        id,
        role,
        status,
        joinedAt,
        storeIds: storeAccess.map((entry) => entry.storeId),
      },
    }));
  }

  async listAssignedStoreIds(membershipId: string): Promise<string[]> {
    const rows = await this.prisma.membershipStore.findMany({
      where: { membershipId },
      select: { storeId: true },
    });
    return rows.map((row) => row.storeId);
  }

  createMerchantWithOwner(ownerId: string, input: CreateMerchantDto) {
    return this.prisma.$transaction(async (transaction) => {
      const merchant = await transaction.merchant.create({ data: input });
      await transaction.userRole.upsert({
        where: { userId_role: { userId: ownerId, role: "MERCHANT" } },
        update: {},
        create: { userId: ownerId, role: "MERCHANT" },
      });
      await transaction.merchantMembership.create({
        data: { merchantId: merchant.id, userId: ownerId, role: "OWNER" },
      });
      return merchant;
    });
  }

  getMerchant(id: string) {
    return this.prisma.merchant.findUnique({ where: { id } });
  }

  getUser(id: string) {
    return this.prisma.user.findUnique({ where: { id } });
  }

  createStore(merchantId: string, input: CreateStoreDto) {
    const { businessHours, ...store } = input;
    return this.prisma.store.create({
      data: {
        ...store,
        merchantId,
        businessHours: {
          create: businessHours.map((hour) => ({
            ...hour,
            opensAt: hour.opensAt
              ? new Date(`1970-01-01T${hour.opensAt}:00.000Z`)
              : null,
            closesAt: hour.closesAt
              ? new Date(`1970-01-01T${hour.closesAt}:00.000Z`)
              : null,
          })),
        },
      },
      include: { businessHours: true },
    });
  }

  updateStore(storeId: string, input: Partial<CreateStoreDto>) {
    const { businessHours, ...store } = input;
    return this.prisma.$transaction(async (transaction) => {
      if (businessHours !== undefined) {
        await transaction.storeBusinessHour.deleteMany({ where: { storeId } });
      }
      return transaction.store.update({
        where: { id: storeId },
        data: {
          ...store,
          ...(businessHours === undefined
            ? {}
            : {
                businessHours: {
                  create: businessHours.map((hour) => ({
                    ...hour,
                    opensAt: hour.opensAt
                      ? new Date(`1970-01-01T${hour.opensAt}:00.000Z`)
                      : null,
                    closesAt: hour.closesAt
                      ? new Date(`1970-01-01T${hour.closesAt}:00.000Z`)
                      : null,
                  })),
                },
              }),
        },
        include: { businessHours: true },
      });
    });
  }

  listStores(merchantId: string, storeIds?: string[]) {
    return this.prisma.store.findMany({
      where: {
        merchantId,
        deletedAt: null,
        ...(storeIds !== undefined ? { id: { in: storeIds } } : {}),
      },
      include: {
        businessHours: true,
        verifications: { orderBy: { submittedAt: "desc" }, take: 1 },
      },
      orderBy: { createdAt: "asc" },
    });
  }

  async hasActiveOwnerMembership(userId: string): Promise<boolean> {
    const membership = await this.prisma.merchantMembership.findFirst({
      where: { ...activeOwnerMembership(userId), merchant: { deletedAt: null } },
      select: { id: true },
    });
    return membership !== null;
  }

  listOwnedStoreCancellationPolicies(userId: string) {
    return this.prisma.store.findMany({
      where: ownedStores(userId),
      orderBy: [{ merchant: { displayName: "asc" } }, { name: "asc" }, { id: "asc" }],
      select: cancellationPolicySelect,
    });
  }

  async updateOwnedStoreCancellationPolicy(userId: string, storeId: string, cutoffMinutes: number) {
    const [updated] = await this.prisma.store.updateManyAndReturn({
      where: { ...ownedStores(userId), id: storeId },
      data: { buyerCancellationCutoffMinutes: cutoffMinutes },
      select: cancellationPolicySelect,
    });
    return updated;
  }

  submitMerchantVerification(merchantId: string) {
    return this.prisma.merchant.update({
      where: { id: merchantId },
      data: { verification: "PENDING" },
    });
  }

  submitStoreVerification(storeId: string) {
    return this.prisma.$transaction(async (transaction) => {
      const store = await transaction.store.findUnique({ where: { id: storeId } });
      if (store === null || store.deletedAt !== null) {
        throw new AppError("NOT_FOUND", HttpStatus.NOT_FOUND, "Resource not found");
      }
      if (store.status !== "DRAFT") {
        throw new AppError(
          "VALIDATION_ERROR",
          HttpStatus.CONFLICT,
          "Only draft stores can be submitted for verification",
        );
      }
      const request = await transaction.storeVerification.create({
        data: { storeId, status: "PENDING" },
      });
      await transaction.store.update({
        where: { id: storeId },
        data: { status: "PENDING_APPROVAL" },
      });
      return request;
    });
  }

  async createInvitation(input: {
    merchantId: string;
    email: string;
    role: MerchantMembershipRole;
    tokenHash: string;
    invitedByUserId: string;
    expiresAt: Date;
  }) {
    const pending = await this.prisma.staffInvitation.findFirst({
      where: { merchantId: input.merchantId, email: input.email, status: "PENDING" },
    });
    if (pending !== null) {
      throw new AppError("INVITATION_ALREADY_PENDING", HttpStatus.CONFLICT, "Invitation is already pending");
    }
    return this.prisma.staffInvitation.create({
      data: input,
      select: {
        id: true,
        merchantId: true,
        email: true,
        role: true,
        status: true,
        invitedByUserId: true,
        expiresAt: true,
        createdAt: true,
      },
    });
  }

  async acceptInvitation(tokenHash: string, userId: string, now: Date) {
    return this.prisma.$transaction(async (transaction) => {
      const invitation = await transaction.staffInvitation.findUnique({
        where: { tokenHash },
      });
      if (invitation === null || invitation.status !== "PENDING") {
        throw new AppError("INVITATION_INVALID", 400, "Invitation is invalid");
      }
      if (invitation.expiresAt <= now) {
        await transaction.staffInvitation.update({
          where: { id: invitation.id },
          data: { status: "EXPIRED" },
        });
        throw new AppError("INVITATION_EXPIRED", 400, "Invitation has expired");
      }
      const user = await transaction.user.findUniqueOrThrow({ where: { id: userId } });
      if (user.email !== invitation.email) {
        throw new AppError("FORBIDDEN", 403, "This action is not allowed");
      }
      await transaction.userRole.upsert({
        where: { userId_role: { userId, role: "MERCHANT" } },
        update: {},
        create: { userId, role: "MERCHANT" },
      });
      const existingMembership = await transaction.merchantMembership.findUnique({
        where: { merchantId_userId: { merchantId: invitation.merchantId, userId } },
        select: { id: true, status: true },
      });
      const membership = await transaction.merchantMembership.upsert({
        where: { merchantId_userId: { merchantId: invitation.merchantId, userId } },
        update: { role: invitation.role, status: "ACTIVE", removedAt: null },
        create: { merchantId: invitation.merchantId, userId, role: invitation.role },
      });
      if (existingMembership !== null && existingMembership.status !== "ACTIVE") {
        await transaction.membershipStore.deleteMany({ where: { membershipId: membership.id } });
      }
      await transaction.staffInvitation.update({
        where: { id: invitation.id },
        data: { status: "ACCEPTED", acceptedByUserId: userId, acceptedAt: now },
      });
      return membership;
    });
  }

  listStaff(merchantId: string) {
    return this.prisma.merchantMembership.findMany({
      where: { merchantId, status: "ACTIVE" },
      include: {
        user: {
          select: {
            id: true,
            email: true,
            displayName: true,
            phone: true,
            status: true,
          },
        },
        storeAccess: true,
      },
      orderBy: { joinedAt: "asc" },
    });
  }

  async changeRole(merchantId: string, membershipId: string, role: MerchantMembershipRole) {
    return this.prisma.$transaction(async (transaction) => {
      const member = await transaction.merchantMembership.findFirst({
        where: { id: membershipId, merchantId, status: "ACTIVE" },
      });
      if (member === null) throw new AppError("NOT_FOUND", 404, "Resource not found");
      if (member.role === "OWNER" && role !== "OWNER") {
        const owners = await transaction.merchantMembership.count({
          where: { merchantId, role: "OWNER", status: "ACTIVE" },
        });
        if (owners <= 1) throw new AppError("LAST_OWNER_REQUIRED", 409, "Merchant must keep an owner");
      }
      return transaction.merchantMembership.update({
        where: { id: membershipId },
        data: { role },
      });
    });
  }

  async assignStores(merchantId: string, membershipId: string, storeIds: string[]) {
    return this.prisma.$transaction(async (transaction) => {
      const member = await transaction.merchantMembership.findFirst({
        where: { id: membershipId, merchantId, status: "ACTIVE" },
      });
      if (member === null) {
        throw new AppError("NOT_FOUND", 404, "Resource not found");
      }
      const uniqueStoreIds = [...new Set(storeIds)];
      const count = await transaction.store.count({
        where: { id: { in: uniqueStoreIds }, merchantId, deletedAt: null },
      });
      if (count !== uniqueStoreIds.length) {
        throw new AppError("NOT_FOUND", 404, "Resource not found");
      }
      await transaction.membershipStore.deleteMany({ where: { membershipId } });
      if (uniqueStoreIds.length > 0) {
        await transaction.membershipStore.createMany({
          data: uniqueStoreIds.map((storeId) => ({ membershipId, storeId })),
        });
      }
      return transaction.merchantMembership.findUniqueOrThrow({
        where: { id: membershipId },
        include: { storeAccess: true },
      });
    });
  }

  async removeMember(merchantId: string, membershipId: string, now: Date) {
    return this.prisma.$transaction(async (transaction) => {
      const member = await transaction.merchantMembership.findUnique({
        where: { id: membershipId },
      });
      if (member === null || member.merchantId !== merchantId || member.status !== "ACTIVE") {
        throw new AppError("NOT_FOUND", 404, "Resource not found");
      }
      if (member.role === "OWNER") {
        const owners = await transaction.merchantMembership.count({
          where: { merchantId, role: "OWNER", status: "ACTIVE" },
        });
        if (owners <= 1) throw new AppError("LAST_OWNER_REQUIRED", 409, "Merchant must keep an owner");
      }
      await transaction.membershipStore.deleteMany({ where: { membershipId } });
      return transaction.merchantMembership.update({
        where: { id: membershipId },
        data: { status: "REMOVED", removedAt: now },
      });
    });
  }

  transferOwnership(merchantId: string, ownerUserId: string, targetMembershipId: string) {
    return this.prisma.$transaction(async (transaction) => {
      const current = await transaction.merchantMembership.findUnique({
        where: { merchantId_userId: { merchantId, userId: ownerUserId } },
      });
      if (current === null || current.role !== "OWNER" || current.status !== "ACTIVE") {
        throw new AppError("FORBIDDEN", 403, "This action is not allowed");
      }
      const target = await transaction.merchantMembership.findUnique({
        where: { id: targetMembershipId },
      });
      if (target === null || target.merchantId !== merchantId) {
        throw new AppError("NOT_FOUND", 404, "Resource not found");
      }
      if (target.id === current.id) {
        throw new AppError("VALIDATION_ERROR", 400, "Cannot transfer ownership to yourself");
      }
      if (target.status !== "ACTIVE") {
        throw new AppError("FORBIDDEN", 403, "This action is not allowed");
      }
      await transaction.merchantMembership.update({
        where: { id: target.id },
        data: { role: "OWNER" },
      });
      await transaction.merchantMembership.update({
        where: { id: current.id },
        data: { role: "MANAGER" },
      });
    });
  }
}
