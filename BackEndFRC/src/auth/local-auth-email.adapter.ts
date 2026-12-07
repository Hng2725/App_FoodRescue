import { Logger } from "@nestjs/common";
import {
  LocalTransactionalEmailAdapter,
  type PasswordResetEmailCommand,
  type VerificationEmailCommand,
} from "../notifications/ports/transactional-email.port";

export class LocalAuthEmailAdapter extends LocalTransactionalEmailAdapter {
  private readonly logger = new Logger(LocalAuthEmailAdapter.name);

  constructor(private readonly publicUrl: string) {
    super();
  }

  override async sendVerification(command: VerificationEmailCommand): Promise<void> {
    this.showLink("/verify-email", command.token);
  }

  override async sendPasswordReset(command: PasswordResetEmailCommand): Promise<void> {
    this.showLink("/reset-password", command.token);
  }

  private showLink(path: string, token: string): void {
    const link = new URL(path, this.publicUrl);
    link.searchParams.set("token", token);
    this.logger.log(link.toString());
  }
}
