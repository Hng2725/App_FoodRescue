import { Injectable } from "@nestjs/common";
import * as argon2 from "argon2";

const ARGON2_OPTIONS: argon2.HashOptions & { raw?: false } = {
  type: argon2.argon2id,
  memoryCost: 19_456,
  timeCost: 2,
  parallelism: 1,
};

@Injectable()
export class PasswordService {
  private dummyHashPromise: Promise<string> | undefined;

  hash(password: string): Promise<string> {
    return argon2.hash(password, ARGON2_OPTIONS);
  }

  async verify(hash: string, password: string): Promise<boolean> {
    try {
      return await argon2.verify(hash, password);
    } catch {
      return false;
    }
  }

  async verifyOrDummy(
    hash: string | null | undefined,
    password: string,
  ): Promise<boolean> {
    const comparisonHash = hash ?? (await this.getDummyHash());
    const valid = await this.verify(comparisonHash, password);
    return hash === null || hash === undefined ? false : valid;
  }

  private getDummyHash(): Promise<string> {
    this.dummyHashPromise ??= this.hash("dummy-password-never-used-for-login");
    return this.dummyHashPromise;
  }
}
