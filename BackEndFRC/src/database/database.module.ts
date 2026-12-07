import { Global, Module } from "@nestjs/common";
import { DatabaseHealthService } from "./database-health.service";
import { PrismaService } from "./prisma.service";
import { OfferInventoryRepository } from "./repositories/offer-inventory.repository";

@Global()
@Module({
  providers: [PrismaService, DatabaseHealthService, OfferInventoryRepository],
  exports: [PrismaService, DatabaseHealthService, OfferInventoryRepository],
})
export class DatabaseModule {}
