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
    const session = await this.auth.findRefreshSessionById(claims.sid);
    if (session === null || session.userId !== claims.sub || session.revokedAt !== null || session.expiresAt <= new Date() || session.user.status !== "ACTIVE") throw new Error("UNAUTHORIZED");
    socket.data.userId = claims.sub;
    socket.data.sessionId = claims.sid;
    return claims;
  }
}
