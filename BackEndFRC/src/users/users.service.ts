import { HttpStatus, Inject, Injectable } from "@nestjs/common";
import { AppError } from "../common/errors/app-error";
import { PrismaService } from "../database/prisma.service";
import { FileRepository } from "../files/repositories/file.repository";
import type { UpdateMyProfileDto } from "./dto/update-my-profile.dto";

@Injectable()
export class UsersService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(FileRepository) private readonly files: FileRepository,
  ) {}

  async getMe(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: { roles: { select: { role: true } } },
    });
    if (user === null) throw this.notFound();
    return { user: this.publicUser(user) };
  }

  async updateMe(userId: string, input: UpdateMyProfileDto) {
    if (input.avatarFileId !== undefined) {
      const file = await this.files.findById(input.avatarFileId);
      if (
        file === null ||
        file.category !== "AVATAR" ||
        !file.objectKey.startsWith(`users/${userId}/avatar/`)
      ) {
        throw this.notFound();
      }
    }
    const user = await this.prisma.user.update({
      where: { id: userId },
      data: {
        ...(input.displayName === undefined
          ? {}
          : { displayName: input.displayName }),
        ...(input.phone === undefined ? {} : { phone: input.phone }),
        ...(input.avatarFileId === undefined
          ? {}
          : { avatarFileId: input.avatarFileId }),
      },
      include: { roles: { select: { role: true } } },
    });
    return { user: this.publicUser(user) };
  }

  private publicUser(user: {
    id: string;
    email: string;
    displayName: string;
    phone: string | null;
    avatarFileId: string | null;
    status: string;
    emailVerifiedAt: Date | null;
    roles: Array<{ role: string }>;
  }) {
    return {
      id: user.id,
      email: user.email,
      displayName: user.displayName,
      phone: user.phone,
      avatarFileId: user.avatarFileId,
      status: user.status,
      emailVerifiedAt: user.emailVerifiedAt,
      roles: user.roles.map(({ role }) => role),
    };
  }

  private notFound(): AppError {
    return new AppError("NOT_FOUND", HttpStatus.NOT_FOUND, "Resource not found");
  }
}
