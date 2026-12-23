import {
  Body,
  Controller,
  Get,
  Header,
  Inject,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
  Req,
  Res,
  UseGuards,
} from "@nestjs/common";
import { ApiBearerAuth, ApiBody, ApiParam, ApiTags } from "@nestjs/swagger";
import type { IncomingMessage } from "node:http";
import { CurrentUser } from "../access/decorators/current-user.decorator";
import type { AuthenticatedPrincipal } from "../access/contracts/authenticated-principal";
import { AccessTokenGuard } from "../access/guards/access-token.guard";
import { AppError } from "../common/errors/app-error";
import { ApiEnvelopeResponse } from "../common/openapi/api-envelope-response";
import { CompleteUploadDto } from "./dto/complete-upload.dto";
import { CreateUploadIntentDto } from "./dto/create-upload-intent.dto";
import { SignedDownloadDto, UploadedFileDto, UploadIntentDto } from "./dto/file-responses.dto";
import { FilesService } from "./files.service";
import { OptionalAccessTokenGuard } from "./optional-access-token.guard";
import { LocalStorageGateway } from "./storage/local-storage.gateway";

const MAX_LOCAL_UPLOAD_BYTES = 10 * 1024 * 1024;

interface HttpRequest extends IncomingMessage {
  protocol?: string;
  body?: unknown;
  get?(name: string): string | undefined;
}

interface HttpResponse {
  setHeader(name: string, value: string): void;
  send(body: Buffer): void;
}

function extractOrigin(req: HttpRequest): string | undefined {
  const host = req.get?.("host") ?? req.headers.host;
  if (!host) return undefined;
  return `${req.protocol ?? "http"}://${host}`;
}

function readRawBody(req: HttpRequest): Promise<Buffer> {
  return new Promise((resolveBody, rejectBody) => {
    if (Buffer.isBuffer(req.body)) {
      resolveBody(req.body);
      return;
    }
    const chunks: Buffer[] = [];
    let total = 0;
    req.on("data", (chunk: Buffer) => {
      total += chunk.length;
      if (total > MAX_LOCAL_UPLOAD_BYTES) {
        rejectBody(new AppError("FILE_TOO_LARGE", 400, "Uploaded file exceeds 10 MB limit"));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => resolveBody(Buffer.concat(chunks)));
    req.on("error", rejectBody);
  });
}

@ApiTags("files")
@Controller("files")
export class FilesController {
  constructor(
    @Inject(FilesService) private readonly files: FilesService,
    @Inject(LocalStorageGateway) private readonly localStorage: LocalStorageGateway,
  ) {}

  @Post("upload-intents")
  @ApiBearerAuth()
  @ApiBody({ type: CreateUploadIntentDto })
  @ApiEnvelopeResponse(201, UploadIntentDto)
  @UseGuards(AccessTokenGuard)
  createUploadIntent(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Body() input: CreateUploadIntentDto,
    @Req() req: HttpRequest,
  ) {
    return this.files.createUploadIntent(principal, input, extractOrigin(req));
  }

  @Post("complete")
  @ApiBearerAuth()
  @ApiBody({ type: CompleteUploadDto })
  @ApiEnvelopeResponse(201, UploadedFileDto)
  @UseGuards(AccessTokenGuard)
  completeUpload(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Body() input: CompleteUploadDto,
  ) {
    return this.files.completeUpload(principal, input);
  }

  @Put("local-storage")
  async putLocalObject(
    @Query("bucket") bucket: string,
    @Query("key") key: string,
    @Query("exp") exp: string,
    @Query("sig") sig: string,
    @Req() req: HttpRequest,
  ) {
    if (!this.localStorage.isEnabled()) {
      throw new AppError("NOT_FOUND", 404, "Resource not found");
    }
    this.localStorage.verifySignature("upload", bucket ?? "", key ?? "", exp ?? "", sig ?? "");
    const bytes = await readRawBody(req);
    const rawType = req.get?.("content-type") ?? req.headers["content-type"] ?? "application/octet-stream";
    const mimeType = (Array.isArray(rawType) ? rawType[0] : rawType).split(";")[0]!.trim().toLowerCase();
    await this.localStorage.writeObject(bucket, key, bytes, mimeType);
    return { uploaded: true };
  }

  @Get("local-storage")
  async getLocalObject(
    @Query("bucket") bucket: string,
    @Query("key") key: string,
    @Query("exp") exp: string,
    @Query("sig") sig: string,
    @Res() res: HttpResponse,
  ) {
    if (!this.localStorage.isEnabled()) {
      throw new AppError("NOT_FOUND", 404, "Resource not found");
    }
    this.localStorage.verifySignature("download", bucket ?? "", key ?? "", exp ?? "", sig ?? "");
    const file = await this.localStorage.readObject(bucket, key);
    if (file === null) {
      throw new AppError("NOT_FOUND", 404, "Resource not found");
    }
    res.setHeader("Content-Type", file.mimeType);
    res.setHeader("Cache-Control", "private, no-store");
    res.send(file.bytes);
  }

  @Get(":id/download")
  @Header("Cache-Control", "no-store")
  @ApiParam({ name: "id", type: String })
  @ApiEnvelopeResponse(200, SignedDownloadDto)
  @UseGuards(OptionalAccessTokenGuard)
  createDownloadUrl(
    @CurrentUser() principal: AuthenticatedPrincipal | undefined,
    @Param("id", ParseUUIDPipe) fileId: string,
    @Req() req: HttpRequest,
  ) {
    return this.files.createDownloadUrl(principal ?? null, fileId, extractOrigin(req));
  }
}
