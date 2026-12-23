import { Body, Controller, Delete, Get, Param, Post, Req, UnauthorizedException } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { AuthService } from './auth.service';
import { ChangePasswordDto, CreateUserDto, ForgotPasswordDto, LoginDto, RefreshDto, ResetPasswordDto, VerifyTotpDto, EnrollTotpDto } from './auth.dto';
import { RequirePermission, type Request } from '../common/actor';
@ApiTags('auth') @Controller('auth') export class AuthController {
  constructor(private readonly service: AuthService) {}
  private async principal(req: Request, allowEnrolment = false) {
    const header = req.header('authorization') ?? '';
    const resolved = header.startsWith('Bearer ') ? await this.service.resolveAccessToken(header.slice(7)) : null;
    if (!resolved) throw new UnauthorizedException('Bearer access token required');
    if (!allowEnrolment && resolved.scope !== 'full') throw new UnauthorizedException('TOTP enrolment required before full access');
    return resolved;
  }
  @RequirePermission('roles.manage') @Post('users') createUser(@Body() dto: CreateUserDto) { return this.service.createUser(dto); }
  @Post('login') login(@Body() dto: LoginDto, @Req() req: Request & { ip?: string }) { return this.service.login({ ...dto, ip: req.ip }); }
  @Post('refresh') refresh(@Body() dto: RefreshDto) { return this.service.refresh(dto.refreshToken); }
  @Post('forgot-password') forgot(@Body() dto: ForgotPasswordDto) { return this.service.forgotPassword(dto.legalEntityId, dto.email); }
  @Post('reset-password') reset(@Body() dto: ResetPasswordDto) { return this.service.resetPassword(dto.resetToken, dto.newPassword); }
  @Get('sessions') async sessions(@Req() req: Request) { return this.service.listSessions((await this.principal(req, true)).userId); }
  @Delete('sessions/:id') async revokeSession(@Req() req: Request, @Param('id') id: string) { return this.service.revokeSession((await this.principal(req, true)).userId, id); }
  @Delete('devices/:deviceId') async revokeDevice(@Req() req: Request, @Param('deviceId') deviceId: string) { return this.service.revokeDevice((await this.principal(req)).userId, deviceId); }
  @Post('change-password') async changePassword(@Req() req: Request, @Body() dto: ChangePasswordDto) { return this.service.changePassword((await this.principal(req)).userId, dto.currentPassword, dto.newPassword); }
  @Post('totp/enroll') async enroll(@Req() req: Request, @Body() dto: EnrollTotpDto) { return this.service.enrollTotp((await this.principal(req, true)).userId, dto.currentPassword); }
  @Post('totp/verify') async verify(@Req() req: Request, @Body() dto: VerifyTotpDto) { const p = await this.principal(req, true); return this.service.verifyTotpEnrollment(p.userId, dto.code, p.sessionId); }
}
