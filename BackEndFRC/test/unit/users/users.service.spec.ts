import { describe, expect, it, vi } from "vitest";
import { UsersService } from "../../../src/users/users.service";

describe("UsersService", () => {
  it("updates only the authenticated user's editable profile fields", async () => {
    const prisma = {
      user: {
        update: vi.fn().mockResolvedValue({
          id: "user-1",
          email: "student@campus.edu.vn",
          displayName: "New Name",
          phone: "0900000000",
          avatarFileId: null,
          status: "ACTIVE",
          emailVerifiedAt: new Date(),
          roles: [{ role: "STUDENT" }],
        }),
      },
    };
    const service = new UsersService(prisma as never, {} as never);

    const result = await service.updateMe("user-1", {
      displayName: "New Name",
      phone: "0900000000",
    });

    expect(result.user).toMatchObject({ id: "user-1", displayName: "New Name" });
    expect(prisma.user.update).toHaveBeenCalledWith({
      where: { id: "user-1" },
      data: { displayName: "New Name", phone: "0900000000" },
      include: { roles: { select: { role: true } } },
    });
  });
});
