import { apiRequest } from "../../shared/api/api-client";
import type { components } from "../../shared/api/generated";
import type {
  ForgotPasswordInput, ProfileInput, ProfileResponse, RegisterInput, ResetPasswordInput, VerifyEmailInput,
} from "../../shared/api/types";

type Schemas = components["schemas"];

export const authApi = {
  register: (body: RegisterInput) =>
    apiRequest<Schemas["AuthUserResponseDto"]>("/auth/register", { method: "POST", body }),
  verify: (body: VerifyEmailInput) =>
    apiRequest<Schemas["VerifiedEmailDto"]>("/auth/email/verify", { method: "POST", body }),
  forgotPassword: (body: ForgotPasswordInput) =>
    apiRequest<Schemas["PasswordResetAcceptedDto"]>("/auth/password/forgot", { method: "POST", body }),
  resetPassword: (body: ResetPasswordInput) =>
    apiRequest<Schemas["PasswordResetDto"]>("/auth/password/reset", { method: "POST", body }),
  async getProfile(signal: AbortSignal) {
    return (await apiRequest<ProfileResponse>("/users/me", { auth: true, signal })).data.user;
  },
  async updateProfile(body: ProfileInput) {
    return (await apiRequest<ProfileResponse>("/users/me", { auth: true, method: "PATCH", body })).data.user;
  },
};
