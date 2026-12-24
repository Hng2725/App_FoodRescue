import { Inject, Injectable } from "@nestjs/common";
import { lockUserSessions } from "../../auth/repositories/user-session-lock";
import { AppError } from "../../common/errors/app-error";
import { AuditService } from "../../common/audit/audit.service";
import { sanitizeAuditValue } from "../../common/audit/audit-sanitizer";
import { editableSettingKeys, editableSettings, effectiveSettingValue, type EditableSettingKey } from "../../common/settings/system-settings";
import { PrismaService } from "../../database/prisma.service";
import type { Prisma } from "../../generated/prisma/client";
import type { UpsertPlanDto } from "../dto/update-system-setting.dto";

const adminUserSelect = {
  id: true, email: true, displayName: true, status: true, roles: true, createdAt: true,
} satisfies Prisma.UserSelect;

function describeSetting(key: EditableSettingKey, setting?: { value: unknown; description: string | null; updatedAt: Date }) {
  const { minimum, maximum } = editableSettings[key];
  return {
    key,
    value: effectiveSettingValue(key, setting?.value),
    minimum,
    maximum,
    description: setting?.description ?? null,
    updatedAt: setting?.updatedAt ?? null,
  };
}

@Injectable()
export class AdminRepository {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService, @Inject(AuditService) private readonly audit: AuditService) {}
  dashboard() { return Promise.all([this.prisma.user.count(), this.prisma.merchant.count({ where: { deletedAt: null } }), this.prisma.store.count({ where: { deletedAt: null } }), this.prisma.order.count(), this.prisma.report.count({ where: { status: { in: ["OPEN", "IN_REVIEW"] } } })]).then(([users, merchants, stores, orders, openReports]) => ({ users, merchants, stores, orders, openReports })); }
  studentQueue() { return this.prisma.studentVerification.findMany({ where: { status: "PENDING" }, include: { student: { include: { user: { select: { id: true, email: true, displayName: true } } } }, documentFile: { select: { id: true, originalName: true, mimeType: true } } }, orderBy: { submittedAt: "asc" } }); }
  storeQueue() { return this.prisma.storeVerification.findMany({ where: { status: "PENDING" }, include: { store: true }, orderBy: { submittedAt: "asc" } }); }
  async reportQueue(cursor?: string, limit = 20) {
    let pivot: { id: string; createdAt: Date } | null = null;
    if (cursor !== undefined) {
      pivot = await this.prisma.report.findFirst({ where: { id: cursor, status: { in: ["OPEN", "IN_REVIEW"] } }, select: { id: true, createdAt: true } });
      if (pivot === null) return { items: [], nextCursor: null };
    }
    const records = await this.prisma.report.findMany({
      where: {
        status: { in: ["OPEN", "IN_REVIEW"] },
        ...(pivot === null ? {} : { OR: [{ createdAt: { gt: pivot.createdAt } }, { createdAt: pivot.createdAt, id: { gt: pivot.id } }] }),
      },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      take: limit + 1,
    });
    const items = records.slice(0, limit);
    return { items, nextCursor: records.length > limit ? items.at(-1)!.id : null };
  }
  async users(cursor?: string, limit = 20) {
    let pivot: { id: string; createdAt: Date } | null = null;
    if (cursor !== undefined) {
      pivot = await this.prisma.user.findUnique({ where: { id: cursor }, select: { id: true, createdAt: true } });
      if (pivot === null) return { items: [], nextCursor: null };
    }
    const records = await this.prisma.user.findMany({
      where: pivot === null ? undefined : { OR: [{ createdAt: { lt: pivot.createdAt } }, { createdAt: pivot.createdAt, id: { lt: pivot.id } }] },
      select: adminUserSelect,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: limit + 1,
    });
    const items = records.slice(0, limit);
    return { items, nextCursor: records.length > limit ? items.at(-1)!.id : null };
  }
  merchants() { return this.prisma.merchant.findMany({ where: { deletedAt: null }, orderBy: { createdAt: "desc" }, take: 100 }); }
  stores() { return this.prisma.store.findMany({ where: { deletedAt: null }, include: { merchant: { select: { id: true, displayName: true } } }, orderBy: { createdAt: "desc" }, take: 100 }); }
  async offers(filter: { cursor?: string; limit?: number; status?: Prisma.OfferWhereInput["status"]; storeId?: string }) {
    const limit = filter.limit ?? 20;
    const where: Prisma.OfferWhereInput = {
      deletedAt: null,
      ...(filter.status !== undefined ? { status: filter.status } : {}),
      ...(filter.storeId !== undefined ? { storeId: filter.storeId } : {}),
    };
    if (filter.cursor !== undefined) {
      const pivot = await this.prisma.offer.findFirst({ where: { id: filter.cursor, ...where }, select: { id: true } });
      if (pivot === null) return { items: [], nextCursor: null };
    }
    const records = await this.prisma.offer.findMany({
      where,
      include: {
        store: {
          select: {
            id: true,
            name: true,
            merchantId: true,
            status: true,
            merchant: { select: { id: true, displayName: true } },
          },
        },
      },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: limit + 1,
      ...(filter.cursor === undefined ? {} : { cursor: { id: filter.cursor }, skip: 1 }),
    });
    const items = records.slice(0, limit);
    return { items, nextCursor: records.length > limit ? items.at(-1)!.id : null };
  }
  async settings() {
    const records = await this.prisma.systemSetting.findMany({
      where: { key: { in: [...editableSettingKeys] } },
      select: { key: true, value: true, description: true, updatedAt: true },
    });
    return editableSettingKeys.map((key) => describeSetting(key, records.find((record) => record.key === key)));
  }

  async auditLogs(cursor?: bigint, limit = 20) {
    const records = await this.prisma.auditLog.findMany({
      where: cursor === undefined ? undefined : { id: { lt: cursor } },
      orderBy: { id: "desc" },
      take: limit + 1,
      select: {
        id: true, actorUserId: true, merchantId: true, storeId: true,
        action: true, entityType: true, entityId: true, before: true, after: true, createdAt: true,
        actor: { select: { displayName: true, email: true } },
        merchant: { select: { displayName: true } },
        store: { select: { name: true } },
      },
    });
    const items = records.slice(0, limit).map(({ id, before, after, actor, merchant, store, ...item }) => ({
      ...item,
      id: id.toString(),
      actorName: actor?.displayName ?? null,
      actorEmail: actor?.email ?? null,
      merchantName: merchant?.displayName ?? null,
      storeName: store?.name ?? null,
      before: sanitizeAuditValue(before),
      after: sanitizeAuditValue(after),
    }));
    return { items, nextCursor: records.length > limit ? items.at(-1)!.id : null };
  }

  reviewStudent(actorUserId: string, id: string, decision: "APPROVED" | "REJECTED", reason?: string) { return this.prisma.$transaction(async (tx) => { const item = await tx.studentVerification.findUnique({ where: { id } }); if (item === null) throw new AppError("NOT_FOUND", 404, "Resource not found"); if (item.status !== "PENDING") throw new AppError("VALIDATION_ERROR", 409, "Verification was already reviewed"); await tx.studentVerification.update({ where: { id }, data: { status: decision, rejectionReason: reason, reviewedAt: new Date(), reviewerId: actorUserId } }); await tx.studentProfile.update({ where: { userId: item.studentId }, data: { verification: decision } }); await this.audit.record(tx, { actorUserId }, { action: "student.verification.reviewed", entityType: "StudentVerification", entityId: id, before: { status: item.status }, after: { status: decision, reason } }); return tx.studentVerification.findUniqueOrThrow({ where: { id } }); }); }
  reviewStore(actorUserId: string, id: string, decision: "APPROVED" | "REJECTED", reason?: string) { return this.prisma.$transaction(async (tx) => { const item = await tx.storeVerification.findUnique({ where: { id }, include: { store: true } }); if (item === null) throw new AppError("NOT_FOUND", 404, "Resource not found"); if (item.status !== "PENDING") throw new AppError("VALIDATION_ERROR", 409, "Verification was already reviewed"); await tx.storeVerification.update({ where: { id }, data: { status: decision, notes: reason, reviewedAt: new Date(), reviewerId: actorUserId } }); const status = decision === "APPROVED" ? "ACTIVE" : "DRAFT"; await tx.store.update({ where: { id: item.storeId }, data: { status } }); await this.audit.record(tx, { actorUserId, merchantId: item.store.merchantId, storeId: item.storeId }, { action: "store.verification.reviewed", entityType: "StoreVerification", entityId: id, before: { status: item.status }, after: { status: decision, reason } }); return tx.storeVerification.findUniqueOrThrow({ where: { id } }); }); }
  moderateReport(actorUserId: string, id: string, decision: "RESOLVED" | "DISMISSED", note: string, hideTarget: boolean) {
    return this.prisma.$transaction(async (tx) => {
      const report = await tx.report.findUnique({ where: { id } });
      if (report === null) throw new AppError("NOT_FOUND", 404, "Resource not found");
      const changed = await tx.report.updateMany({
        where: { id, status: { in: ["OPEN", "IN_REVIEW"] } },
        data: { status: decision, resolutionNote: note, resolvedAt: new Date() },
      });
      if (changed.count !== 1) throw new AppError("VALIDATION_ERROR", 409, "Report was already moderated");
      const effectiveHideTarget = decision === "RESOLVED" && hideTarget && (report.reviewId !== null || report.offerId !== null);
      if (effectiveHideTarget && report.reviewId !== null) {
        await tx.review.updateMany({ where: { id: report.reviewId }, data: { isHidden: true } });
      }
      if (effectiveHideTarget && report.offerId !== null) {
        await tx.offer.updateMany({ where: { id: report.offerId, deletedAt: null }, data: { status: "CANCELLED" } });
      }
      await this.audit.record(tx, { actorUserId, storeId: report.storeId ?? undefined }, {
        action: "report.moderated",
        entityType: "Report",
        entityId: id,
        before: { status: report.status },
        after: { status: decision, resolutionNote: note, hideTarget: effectiveHideTarget },
      });
      return tx.report.findUniqueOrThrow({ where: { id } });
    });
  }
  moderateUser(actorUserId: string, id: string, suspended: boolean, reason?: string) {
    return this.prisma.$transaction(async (tx) => {
      if (suspended && id === actorUserId) {
        throw new AppError("VALIDATION_ERROR", 409, "Cannot suspend your own account");
      }
      await lockUserSessions(tx, id);
      const user = await tx.user.findUnique({
        where: { id },
        select: { ...adminUserSelect, deletedAt: true, emailVerifiedAt: true },
      });
      if (user === null || user.deletedAt !== null || user.status === "DELETED") {
        throw new AppError("NOT_FOUND", 404, "Resource not found");
      }
      const { deletedAt, emailVerifiedAt, ...listedUser } = user;
      if (!suspended && user.status !== "SUSPENDED") return listedUser;

      const status = suspended ? "SUSPENDED" : emailVerifiedAt === null ? "PENDING" : "ACTIVE";
      if (user.status === status) return listedUser;
      const isAdmin = user.roles.some((entry) => entry.role === "ADMIN");
      if (suspended && isAdmin && user.status === "ACTIVE") {
        const activeAdmins = await tx.user.count({
          where: { status: "ACTIVE", deletedAt: null, roles: { some: { role: "ADMIN" } } },
        });
        if (activeAdmins <= 1) {
          throw new AppError("VALIDATION_ERROR", 409, "Cannot suspend the last active admin");
        }
      }
      const changed = await tx.user.updateMany({
        where: { id, status: user.status, deletedAt },
        data: { status },
      });
      if (changed.count !== 1) throw new AppError("VALIDATION_ERROR", 409, "Account status has changed");
      await tx.refreshSession.updateMany({
        where: { userId: id, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      await this.audit.record(tx, { actorUserId }, {
        action: "user.status.changed",
        entityType: "User",
        entityId: id,
        before: { status: user.status },
        after: { status, ...(reason ? { reason } : {}) },
      });
      return { ...listedUser, status };
    });
  }
  moderateStore(actorUserId: string, id: string, suspended: boolean, reason?: string) {
    return this.prisma.$transaction(async (tx) => {
      const store = await tx.store.findUnique({ where: { id } });
      if (store === null || store.deletedAt !== null) {
        throw new AppError("NOT_FOUND", 404, "Resource not found");
      }
      if (!suspended) {
        if (store.status === "ACTIVE") return store;
        if (store.status !== "SUSPENDED") {
          throw new AppError("VALIDATION_ERROR", 409, "Only suspended stores can be reactivated");
        }
      } else if (store.status === "SUSPENDED") {
        return store;
      }
      const status = suspended ? "SUSPENDED" : "ACTIVE";
      const updated = await tx.store.update({ where: { id }, data: { status } });
      await this.audit.record(
        tx,
        { actorUserId, merchantId: store.merchantId, storeId: id },
        { action: "store.status.changed", entityType: "Store", entityId: id, before: { status: store.status }, after: { status, reason } },
      );
      return updated;
    });
  }
  moderateOffer(actorUserId: string, id: string, suspended: boolean, reason?: string) { return this.prisma.$transaction(async (tx) => { const offer = await tx.offer.findUnique({ where: { id }, include: { store: true } }); if (offer === null) throw new AppError("NOT_FOUND", 404, "Resource not found"); const status = suspended ? "CANCELLED" : "DRAFT"; const updated = await tx.offer.update({ where: { id }, data: { status } }); await this.audit.record(tx, { actorUserId, merchantId: offer.store.merchantId, storeId: offer.storeId }, { action: "offer.status.changed", entityType: "Offer", entityId: id, before: { status: offer.status }, after: { status, reason } }); return updated; }); }
  async createPlan(actorUserId: string, input: UpsertPlanDto) { try { return await this.prisma.$transaction(async (tx) => { const plan = await tx.subscriptionPlan.create({ data: { ...input, staffLimit: input.staffLimit ?? 9999 } }); await this.audit.record(tx, { actorUserId }, { action: "subscription.plan.created", entityType: "SubscriptionPlan", entityId: plan.id, after: plan }); return plan; }); } catch (error) { if (typeof error === "object" && error !== null && "code" in error && error.code === "P2002") throw new AppError("VALIDATION_ERROR", 409, "Plan code already exists"); throw error; } }
  updateSetting(actorUserId: string, key: EditableSettingKey, value: number, description?: string) {
    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${key}::text, 1))::text`;
      const previous = await tx.systemSetting.findUnique({ where: { key } });
      const before = describeSetting(key, previous ?? undefined);
      if (previous?.value === value && (description === undefined || description === previous.description)) {
        return before;
      }
      const data = { value, description, updatedByUserId: actorUserId };
      const saved = await tx.systemSetting.upsert({ where: { key }, update: data, create: { key, ...data } });
      const after = describeSetting(key, saved);
      await this.audit.record(tx, { actorUserId }, {
        action: "system.setting.updated",
        entityType: "SystemSetting",
        entityId: key,
        before: { value: before.value, description: before.description },
        after: { value: after.value, description: after.description },
      });
      return after;
    });
  }
}
