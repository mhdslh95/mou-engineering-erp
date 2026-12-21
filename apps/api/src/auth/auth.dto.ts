import { IsEmail, IsOptional, IsString, IsUUID, MinLength } from 'class-validator';
export class CreateUserDto { @IsUUID() legalEntityId!: string; @IsString() @MinLength(1) actorId!: string; @IsEmail() email!: string; @IsString() @MinLength(12) password!: string; }
export class LoginDto { @IsUUID() legalEntityId!: string; @IsEmail() email!: string; @IsString() password!: string; @IsString() @MinLength(1) deviceId!: string; @IsOptional() @IsString() deviceName?: string; @IsOptional() @IsString() totpCode?: string; @IsOptional() @IsString() recoveryCode?: string; }
export class RefreshDto { @IsString() refreshToken!: string; }
export class ChangePasswordDto { @IsString() currentPassword!: string; @IsString() @MinLength(12) newPassword!: string; }
export class ForgotPasswordDto { @IsUUID() legalEntityId!: string; @IsEmail() email!: string; }
export class ResetPasswordDto { @IsString() resetToken!: string; @IsString() @MinLength(12) newPassword!: string; }
export class VerifyTotpDto { @IsString() code!: string; }
export class EnrollTotpDto { @IsOptional() @IsString() currentPassword?: string; }
