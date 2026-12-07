import { Inject, Injectable } from "@nestjs/common";
import { AdminRepository } from "./repositories/admin.repository";

@Injectable()
export class AdminQueryService {
  constructor(@Inject(AdminRepository) private readonly admin: AdminRepository) {}
  dashboard() { return this.admin.dashboard(); }
  studentQueue() { return this.admin.studentQueue().then((items) => ({ items })); }
  storeQueue() { return this.admin.storeQueue().then((items) => ({ items })); }
  reportQueue() { return this.admin.reportQueue().then((items) => ({ items })); }
  users() { return this.admin.users().then((items) => ({ items })); }
  merchants() { return this.admin.merchants().then((items) => ({ items })); }
  stores() { return this.admin.stores().then((items) => ({ items })); }
  auditLogs() { return this.admin.auditLogs().then((items) => ({ items })); }
}
