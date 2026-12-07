import { Module } from "@nestjs/common";
import { AccessModule } from "../access/access.module";
import { FilesController } from "./files.controller";
import { FilesService } from "./files.service";
import { OptionalAccessTokenGuard } from "./optional-access-token.guard";
import { FileRepository } from "./repositories/file.repository";
import { SupabaseStorageGateway } from "./storage/supabase-storage.gateway";
import { STORAGE_GATEWAY } from "./storage/storage.gateway";

@Module({
  imports: [AccessModule],
  controllers: [FilesController],
  providers: [
    FilesService,
    FileRepository,
    OptionalAccessTokenGuard,
    { provide: STORAGE_GATEWAY, useClass: SupabaseStorageGateway },
  ],
  exports: [FilesService, FileRepository, STORAGE_GATEWAY],
})
export class FilesModule {}
