import { Inject, Injectable } from "@nestjs/common";
import { PrismaService } from "../../database/prisma.service";
import type { StudentImpact } from "../contracts/student-impact";

@Injectable()
export class StudentRepository {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  getProfile(userId: string) {
    return this.prisma.studentProfile.findUnique({ where: { userId } });
  }

  updateProfile(
    userId: string,
    data: { studentCode?: string; university?: string; faculty?: string },
  ) {
    return this.prisma.studentProfile.update({ where: { userId }, data });
  }

  async hasPendingVerification(userId: string): Promise<boolean> {
    return (
      (await this.prisma.studentVerification.count({
        where: { studentId: userId, status: "PENDING" },
      })) > 0
    );
  }

  submitVerification(userId: string, documentFileId: string) {
    return this.prisma.$transaction(async (transaction) => {
      const submission = await transaction.studentVerification.create({
        data: { studentId: userId, documentFileId, status: "PENDING" },
      });
      await transaction.studentProfile.update({
        where: { userId },
        data: { verification: "PENDING" },
      });
      return submission;
    });
  }

  listVerifications(userId: string) {
    return this.prisma.studentVerification.findMany({
      where: { studentId: userId },
      orderBy: { submittedAt: "desc" },
      take: 50,
    });
  }

  async getImpact(userId: string): Promise<StudentImpact> {
    const orders = await this.prisma.order.findMany({
      where: { studentId: userId, status: "COMPLETED" },
      select: {
        id: true,
        items: {
          select: {
            quantity: true,
            originalPriceVnd: true,
            unitPriceVnd: true,
          },
        },
      },
    });
    let rescuedItems = 0;
    let savedVnd = 0;
    for (const order of orders) {
      for (const item of order.items) {
        rescuedItems += item.quantity;
        savedVnd +=
          (item.originalPriceVnd - item.unitPriceVnd) * item.quantity;
      }
    }
    return { completedOrders: orders.length, rescuedItems, savedVnd };
  }
}
