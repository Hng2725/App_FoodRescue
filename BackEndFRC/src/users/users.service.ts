import { HttpStatus, Inject, Injectable } from "@nestjs/common";
import { AppError } from "../common/errors/app-error";
import { FileRepository } from "../files/repositories/file.repository";
import type { UpdateMyProfileDto } from "./dto/update-my-profile.dto";
import type { ProfileDto } from "./dto/profile-response.dto";
import { UsersRepository } from "./repositories/users.repository";

@Injectable()
export class UsersService {
  constructor(
    @Inject(UsersRepository) private readonly users: UsersRepository,
    @Inject(FileRepository) private readonly files: FileRepository,
  ) {}

  async getMe(userId: string) {
    const user = await this.users.findProfile(userId);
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
    const user = await this.users.updateProfile(userId, {
      displayName: input.displayName,
      phone: input.phone,
      avatarFileId: input.avatarFileId,
    });
    return { user: this.publicUser(user) };
  }

  private publicUser({ roles, ...user }: Omit<ProfileDto, "roles"> & { roles: Array<{ role: ProfileDto["roles"][number] }> }): ProfileDto {
    return { ...user, roles: roles.map(({ role }) => role) };
  }

  private notFound(): AppError {
    return new AppError("NOT_FOUND", HttpStatus.NOT_FOUND, "Resource not found");
  }
}
