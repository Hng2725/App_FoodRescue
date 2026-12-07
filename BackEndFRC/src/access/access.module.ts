import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { AccessPolicyService } from "./access-policy.service";
import { AccessTokenGuard } from "./guards/access-token.guard";
import { GlobalRoleGuard } from "./guards/global-role.guard";
import { MerchantAccessGuard } from "./guards/merchant-access.guard";

@Module({
  imports: [AuthModule],
  providers: [
    AccessPolicyService,
    AccessTokenGuard,
    GlobalRoleGuard,
    MerchantAccessGuard,
  ],
  exports: [
    AuthModule,
    AccessPolicyService,
    AccessTokenGuard,
    GlobalRoleGuard,
    MerchantAccessGuard,
  ],
})
export class AccessModule {}
