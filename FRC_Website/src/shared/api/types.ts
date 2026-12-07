import type { components, paths } from "./generated";

type JsonBody<Operation> = Operation extends {
  requestBody: { content: { "application/json": infer Body } };
} ? Body : never;

export type Role = components["schemas"]["GlobalRole"];
export type AuthUser = components["schemas"]["AuthUserDto"];
export type WebSession = components["schemas"]["WebSessionDto"];
export type ProfileResponse = components["schemas"]["ProfileResponseDto"];
export type UploadIntent = components["schemas"]["UploadIntentDto"];
export type UploadedFile = components["schemas"]["UploadedFileDto"];
export type SignedDownload = components["schemas"]["SignedDownloadDto"];
export type FileCategory = components["schemas"]["FileCategory"];
export type LoginInput = JsonBody<paths["/api/v1/auth/web/login"]["post"]>;
export type RegisterInput = JsonBody<paths["/api/v1/auth/register"]["post"]>;
export type VerifyEmailInput = JsonBody<paths["/api/v1/auth/email/verify"]["post"]>;
export type ForgotPasswordInput = JsonBody<paths["/api/v1/auth/password/forgot"]["post"]>;
export type ResetPasswordInput = JsonBody<paths["/api/v1/auth/password/reset"]["post"]>;
export type ProfileInput = JsonBody<paths["/api/v1/users/me"]["patch"]>;
export type UploadInput = JsonBody<paths["/api/v1/files/upload-intents"]["post"]>;
