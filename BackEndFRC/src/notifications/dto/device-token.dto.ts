import { IsEnum, IsString, MaxLength, MinLength } from "class-validator";
enum Platform { IOS = "IOS", ANDROID = "ANDROID", WEB = "WEB" }
export class DeviceTokenDto { @IsString() @MinLength(10) @MaxLength(500) token!: string; @IsEnum(Platform) platform!: "IOS" | "ANDROID" | "WEB"; }
