import { Resend } from "resend";
import type { PasswordResetEmailCommand, StaffInvitationEmailCommand, TransactionalEmailPort, VerificationEmailCommand } from "../ports/transactional-email.port";

export class ResendEmailAdapter implements TransactionalEmailPort {
  private readonly resend: Resend;
  constructor(apiKey: string, private readonly from: string, private readonly appUrl: string) { this.resend = new Resend(apiKey); }
  async sendVerification(command: VerificationEmailCommand) { await this.send(command.email, "Verify your FoodRescue Campus email", `${this.appUrl}/verify-email?token=${encodeURIComponent(command.token)}`); }
  async sendPasswordReset(command: PasswordResetEmailCommand) { await this.send(command.email, "Reset your FoodRescue Campus password", `${this.appUrl}/reset-password?token=${encodeURIComponent(command.token)}`); }
  async sendStaffInvitation(command: StaffInvitationEmailCommand) { await this.send(command.email, `Invitation to ${command.merchantName}`, `${this.appUrl}/staff-invitations/${encodeURIComponent(command.token)}`); }
  private async send(to: string, subject: string, text: string) { const result = await this.resend.emails.send({ from: this.from, to, subject, text }); if (result.error !== null) throw new Error(result.error.message); }
}
