import { Inject, Injectable } from "@nestjs/common";
import { randomInt } from "node:crypto";
import { PasswordService } from "../auth/password.service";

@Injectable()
export class PickupCodeService {
  constructor(@Inject(PasswordService) private readonly passwords: PasswordService) {}
  async generate() {
    const raw = randomInt(0, 1_000_000).toString().padStart(6, "0");
    return { raw, hash: await this.passwords.hash(raw), last4: raw.slice(-4) };
  }
  verify(hash: string, raw: string) { return this.passwords.verify(hash, raw); }
}
