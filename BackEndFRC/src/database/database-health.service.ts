import { Inject, Injectable } from "@nestjs/common";
import { PrismaService } from "./prisma.service";

export type DatabaseHealth = { status: "up" | "down" };

@Injectable()
export class DatabaseHealthService {
  constructor(
    @Inject(PrismaService)
    private readonly prisma: Pick<PrismaService, "$queryRaw">,
  ) {}

  async check(): Promise<DatabaseHealth> {
    try {
      await this.prisma.$queryRaw`SELECT 1 AS ok`;
      return { status: "up" };
    } catch {
      return { status: "down" };
    }
  }
}
