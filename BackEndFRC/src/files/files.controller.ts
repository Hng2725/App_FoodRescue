import {
  Body,
  Controller,
  Get,
  Inject,
  Param,
  Post,
  UseGuards,
} from "@nestjs/common";
import { ApiBearerAuth, ApiBody, ApiTags } from "@nestjs/swagger";
import { CurrentUser } from "../access/decorators/current-user.decorator";
import type { AuthenticatedPrincipal } from "../access/contracts/authenticated-principal";
import { AccessTokenGuard } from "../access/guards/access-token.guard";
import { CompleteUploadDto } from "./dto/complete-upload.dto";
import { CreateUploadIntentDto } from "./dto/create-upload-intent.dto";
import { FilesService } from "./files.service";
import { OptionalAccessTokenGuard } from "./optional-access-token.guard";

@ApiTags("files")
@Controller("files")
export class FilesController {
  constructor(@Inject(FilesService) private readonly files: FilesService) {}

  @Post("upload-intents")
  @ApiBearerAuth()
  @ApiBody({ type: CreateUploadIntentDto })
  @UseGuards(AccessTokenGuard)
  createUploadIntent(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Body() input: CreateUploadIntentDto,
  ) {
    return this.files.createUploadIntent(principal, input);
  }

  @Post("complete")
  @ApiBearerAuth()
  @ApiBody({ type: CompleteUploadDto })
  @UseGuards(AccessTokenGuard)
  completeUpload(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Body() input: CompleteUploadDto,
  ) {
    return this.files.completeUpload(principal, input);
  }

  @Get(":id/download")
  @UseGuards(OptionalAccessTokenGuard)
  createDownloadUrl(
    @CurrentUser() principal: AuthenticatedPrincipal | undefined,
    @Param("id") fileId: string,
  ) {
    return this.files.createDownloadUrl(principal ?? null, fileId);
  }
}
