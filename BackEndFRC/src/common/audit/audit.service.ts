import { Injectable } from "@nestjs/common";
import type { Prisma } from "../../generated/prisma/client";
import { sanitizeAuditValue } from "./audit-sanitizer";

type AuditClient = { auditLog: { create(args: unknown): Promise<unknown> } };

@Injectable()
export class AuditService {
  record(client: AuditClient, context: { actorUserId?: string; merchantId?: string; storeId?: string; ipAddress?: string; userAgent?: string }, change: { action: string; entityType: string; entityId?: string; before?: unknown; after?: unknown }) {
    return client.auditLog.create({ data: { ...context, ...change, before: change.before === undefined ? undefined : sanitizeAuditValue(change.before) as Prisma.InputJsonValue, after: change.after === undefined ? undefined : sanitizeAuditValue(change.after) as Prisma.InputJsonValue } });
  }
}
