import type { GlobalRole } from "../../generated/prisma/enums";

export interface AuthenticatedPrincipal {
  userId: string;
  sessionId: string;
  roles: GlobalRole[];
}

export interface RequestWithPrincipal {
  headers: Record<string, string | string[] | undefined>;
  params: Record<string, string | undefined>;
  principal?: AuthenticatedPrincipal;
}
