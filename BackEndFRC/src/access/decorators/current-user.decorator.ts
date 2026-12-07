import { createParamDecorator, type ExecutionContext } from "@nestjs/common";
import type { RequestWithPrincipal } from "../contracts/authenticated-principal";

export const CurrentUser = createParamDecorator(
  (_data: unknown, context: ExecutionContext) =>
    context.switchToHttp().getRequest<RequestWithPrincipal>().principal,
);
