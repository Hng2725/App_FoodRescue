import { Injectable } from "@nestjs/common";
import { randomBytes } from "node:crypto";

@Injectable()
export class OrderNumberService {
  generate(at = new Date()) {
    const date = at.toISOString().slice(0, 10).replaceAll("-", "");
    return `FRC-${date}-${randomBytes(4).toString("hex").toUpperCase()}`;
  }
}
