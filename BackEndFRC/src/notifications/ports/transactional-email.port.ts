import { Injectable } from "@nestjs/common";

export const TRANSACTIONAL_EMAIL_PORT = "TRANSACTIONAL_EMAIL_PORT";

export interface VerificationEmailCommand {
  email: string;
  displayName: string;
  token: string;
}

export interface PasswordResetEmailCommand {
  email: string;
  displayName: string;
  token: string;
}

export interface StaffInvitationEmailCommand {
  email: string;
  inviterName: string;
  merchantName: string;
  token: string;
}

export interface TransactionalEmailPort {
  sendVerification(command: VerificationEmailCommand): Promise<void>;
  sendPasswordReset(command: PasswordResetEmailCommand): Promise<void>;
  sendStaffInvitation(command: StaffInvitationEmailCommand): Promise<void>;
}

@Injectable()
export class LocalTransactionalEmailAdapter implements TransactionalEmailPort {
  sendVerification(command: VerificationEmailCommand): Promise<void> {
    void command;
    return Promise.resolve();
  }

  sendPasswordReset(command: PasswordResetEmailCommand): Promise<void> {
    void command;
    return Promise.resolve();
  }

  sendStaffInvitation(command: StaffInvitationEmailCommand): Promise<void> {
    void command;
    return Promise.resolve();
  }
}
