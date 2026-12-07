import { Module } from "@nestjs/common";
import { AccessModule } from "../access/access.module";
import { AuditService } from "../common/audit/audit.service";
import { AdminController } from "./admin.controller";
import { AdminQueryService } from "./admin-query.service";
import { AdminService } from "./admin.service";
import { AdminRepository } from "./repositories/admin.repository";

@Module({ imports: [AccessModule], controllers: [AdminController], providers: [AuditService, AdminRepository, AdminQueryService, AdminService], exports: [AuditService, AdminRepository, AdminService] })
export class AdminModule {}
