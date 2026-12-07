import { Inject, Injectable } from "@nestjs/common";
import { PrismaService } from "../../database/prisma.service";
import type { Prisma } from "../../generated/prisma/client";

const profileFields = {
  id: true,
  email: true,
  displayName: true,
  phone: true,
  avatarFileId: true,
  status: true,
  emailVerifiedAt: true,
  roles: { select: { role: true } },
} satisfies Prisma.UserSelect;

@Injectable()
export class UsersRepository {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  findProfile(id: string) {
    return this.prisma.user.findUnique({ where: { id }, select: profileFields });
  }

  updateProfile(id: string, changes: Pick<Prisma.UserUncheckedUpdateInput, "displayName" | "phone" | "avatarFileId">) {
    return this.prisma.user.update({ where: { id }, data: changes, select: profileFields });
  }
}
