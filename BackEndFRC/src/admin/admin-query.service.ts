import { Inject, Injectable } from "@nestjs/common";
import { AppError } from "../common/errors/app-error";
import type { AdminAuditPageDto, AdminOffersPageDto, AdminReportsPageDto, AdminUsersPageDto } from "./dto/admin-page.dto";
import { AdminRepository } from "./repositories/admin.repository";

@Injectable()
export class AdminQueryService {
  constructor(@Inject(AdminRepository) private readonly admin: AdminRepository) {}
  dashboard() { return this.admin.dashboard(); }
  studentQueue() { return this.admin.studentQueue().then((items) => ({ items })); }
  storeQueue() { return this.admin.storeQueue().then((items) => ({ items })); }
  reportQueue({ cursor, limit }: AdminReportsPageDto = { limit: 20 } as AdminReportsPageDto) { return this.admin.reportQueue(cursor, limit); }
  users({ cursor, limit }: AdminUsersPageDto) { return this.admin.users(cursor, limit); }
  merchants() { return this.admin.merchants().then((items) => ({ items })); }
  stores() { return this.admin.stores().then((items) => ({ items })); }
  offers(query: AdminOffersPageDto) { return this.admin.offers(query); }
  settings() { return this.admin.settings().then((items) => ({ items })); }
  auditLogs({ cursor, limit }: AdminAuditPageDto) {
    const after = cursor === undefined ? undefined : BigInt(cursor);
    if (after !== undefined && after > 9_223_372_036_854_775_807n) {
      throw new AppError("VALIDATION_ERROR", 400, "Audit cursor is outside the supported range");
    }
    return this.admin.auditLogs(after, limit);
  }
}
