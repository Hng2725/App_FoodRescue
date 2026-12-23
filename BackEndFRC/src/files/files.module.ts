import { Module } from "@nestjs/common";
import { AccessModule } from "../access/access.module";
import { FilesController } from "./files.controller";
import { FilesService } from "./files.service";
import { OptionalAccessTokenGuard } from "./optional-access-token.guard";
import { FileRepository } from "./repositories/file.repository";
import { LocalStorageGateway } from "./storage/local-storage.gateway";
import { SupabaseStorageGateway } from "./storage/supabase-storage.gateway";
import { STORAGE_GATEWAY } from "./storage/storage.gateway";

@Module({
  imports: [AccessModule],
  controllers: [FilesController],
  providers: [
    FilesService,
    FileRepository,
    OptionalAccessTokenGuard,
    LocalStorageGateway,
    SupabaseStorageGateway,
    {
      provide: STORAGE_GATEWAY,
      inject: [LocalStorageGateway, SupabaseStorageGateway],
      useFactory: (
        local: LocalStorageGateway,
        supabase: SupabaseStorageGateway,
      ) => (local.isEnabled() ? local : supabase),
    },
  ],
  exports: [FilesService, FileRepository, STORAGE_GATEWAY],
})
export class FilesModule {}
