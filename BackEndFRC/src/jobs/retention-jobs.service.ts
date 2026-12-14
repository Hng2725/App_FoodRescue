import { Inject, Injectable } from "@nestjs/common";
import { effectiveSettingValue, PRIVATE_FILE_RETENTION } from "../common/settings/system-settings";
import { PrismaService } from "../database/prisma.service";

@Injectable()
export class RetentionJobsService {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}
  async purge(now = new Date(), limit = 100) {
    const tokenCutoff = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    const setting = await this.prisma.systemSetting.findUnique({ where: { key: PRIVATE_FILE_RETENTION } });
    const retentionDays = effectiveSettingValue(PRIVATE_FILE_RETENTION, setting?.value);
    const fileCutoff = new Date(now.getTime() - retentionDays * 24 * 60 * 60 * 1000);
    const [sessions, resets, verifications, files] = await Promise.all([
      this.prisma.refreshSession.deleteMany({ where: { OR: [{ expiresAt: { lt: tokenCutoff } }, { revokedAt: { lt: tokenCutoff } }] }, limit }),
      this.prisma.passwordResetToken.deleteMany({ where: { expiresAt: { lt: tokenCutoff } }, limit }),
      this.prisma.emailVerificationToken.deleteMany({ where: { expiresAt: { lt: tokenCutoff } }, limit }),
      this.prisma.storedFile.deleteMany({ where: { visibility: "PRIVATE", createdAt: { lt: fileCutoff }, studentVerificationDocuments: { none: {} }, subscriptionPaymentProofs: { none: {} } }, limit }),
    ]);
    return { sessions: sessions.count, resets: resets.count, verifications: verifications.count, files: files.count };
  }
}
