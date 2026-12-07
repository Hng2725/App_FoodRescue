import type { AccountStatus, GlobalRole } from "../../generated/prisma/enums";

export interface AuthUserRecord {
  id: string;
  email: string;
  passwordHash: string | null;
  displayName: string;
  status: AccountStatus;
  emailVerifiedAt: Date | null;
  roles: GlobalRole[];
}

export interface PublicAuthUser {
  id: string;
  email: string;
  displayName: string;
  status: AccountStatus;
  emailVerifiedAt: Date | null;
  roles: GlobalRole[];
}

export interface RefreshSessionRecord {
  id: string;
  userId: string;
  familyId: string;
  tokenHash: string;
  expiresAt: Date;
  revokedAt: Date | null;
  replacedBySessionId: string | null;
  reuseDetectedAt: Date | null;
  userAgent: string | null;
  ipAddress: string | null;
}

export interface RefreshSessionWithUser extends RefreshSessionRecord {
  user: AuthUserRecord;
}

export interface SessionContext {
  userAgent?: string;
  ipAddress?: string;
}

export interface AccessTokenSubject {
  sub: string;
  sid: string;
  roles: GlobalRole[];
}

export interface AccessTokenPrincipal extends AccessTokenSubject {
  iat: number;
  exp: number;
}

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
  tokenType: "Bearer";
  accessExpiresInSeconds: number;
  refreshExpiresAt: Date;
}
