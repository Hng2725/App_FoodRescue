import { Inject, Injectable } from "@nestjs/common";
import type { Socket } from "socket.io";
import { AuthRepository } from "../auth/repositories/auth.repository";
import { TokenService } from "../auth/token.service";

@Injectable()
export class SocketAuthMiddleware {
  constructor(@Inject(TokenService) private readonly tokens: TokenService, @Inject(AuthRepository) private readonly auth: AuthRepository) {}
  async authenticate(socket: Socket) {
    const authToken = typeof socket.handshake.auth.token === "string" ? socket.handshake.auth.token : undefined;
    const header = socket.handshake.headers.authorization;
    const bearer = typeof header === "string" ? /^Bearer\s+(.+)$/i.exec(header)?.[1] : undefined;
    const token = authToken ?? bearer;
    if (token === undefined) throw new Error("UNAUTHORIZED");
    const claims = await this.tokens.verifyAccessToken(token);
    if (!await this.hasActiveSession(claims.sub, claims.sid)) throw new Error("UNAUTHORIZED");
    return claims;
  }

  async hasActiveSession(userId: string, sessionId: string) {
    const session = await this.auth.findRefreshSessionById(sessionId);
    return session !== null && session.userId === userId && session.revokedAt === null &&
      session.expiresAt > new Date() && session.user.status === "ACTIVE" && session.user.emailVerifiedAt !== null;
  }
}
