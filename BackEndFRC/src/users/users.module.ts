import { Module } from "@nestjs/common";
import { AccessModule } from "../access/access.module";
import { FilesModule } from "../files/files.module";
import { UsersController } from "./users.controller";
import { UsersService } from "./users.service";

@Module({
  imports: [AccessModule, FilesModule],
  controllers: [UsersController],
  providers: [UsersService],
  exports: [UsersService],
})
export class UsersModule {}
