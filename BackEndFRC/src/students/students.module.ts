import { Module } from "@nestjs/common";
import { AccessModule } from "../access/access.module";
import { FilesModule } from "../files/files.module";
import { StudentRepository } from "./repositories/student.repository";
import { StudentsController } from "./students.controller";
import { StudentsService } from "./students.service";

@Module({
  imports: [AccessModule, FilesModule],
  controllers: [StudentsController],
  providers: [StudentRepository, StudentsService],
  exports: [StudentRepository, StudentsService],
})
export class StudentsModule {}
