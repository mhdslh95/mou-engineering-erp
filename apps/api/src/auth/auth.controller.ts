import { Body, Controller, Delete, Get, Param, Post, Query, Req, Res, UnauthorizedException } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { AuthService } from './auth.service';
import { ChangePasswordDto, CreateUserDto, ForgotPasswordDto, LoginDto, ResetPasswordDto, VerifyTotpDto, EnrollTotpDto } from './auth.dto';
import { RequirePermission, type Request } from '../common/actor';
import { CSRF_HEADER, REFRESH_COOKIE, clearCsrfCookieHeader, clearRefreshCookieHeader, createCsrfToken, csrfCookieHeader, parseCookies, refreshCookieHeader, verifyCsrf } from '../common/cookies';

interface ResponseLike { setHeader(name: string, value: string[]): void; }
type SessionResult = { refreshToken: string } & Record<string, unknown>;

@ApiTags('auth') @Controller('auth') export class AuthController {
  constructor(private readonly service: AuthService) {}
  private async principal(req: Request, allowEnrolment = false) {
    const header = req.header('authorization') ?? '';
    const resolved = header.startsWith('Bearer ') ? await this.service.resolveAccessToken(header.slice(7)) : null;
    if (!resolved) throw new UnauthorizedException('Bearer token required');
    if (!allowEnrolment && resolved.scope !== 'full') throw new UnauthorizedException('TOTP enrolment required before full access');
    return resolved;
  }
  // The refresh token leaves only as an HttpOnly cookie, never in a body.
  private withSessionCookies<T extends SessionResult>(res: ResponseLike, session: T): Omit<T, 'refreshToken'> {
    const { refreshToken, ...body } = session;
    res.setHeader('Set-Cookie', [refreshCookieHeader(refreshToken), csrfCookieHeader(createCsrfToken())]);
    return body;
  }
  @RequirePermission('roles.manage') @Post('users') createUser(@Body() dto: CreateUserDto) { return this.service.createUser(dto); }
  @RequirePermission('roles.manage') @Get('users') listUsers(@Query('legalEntityId') legalEntityId: string) { return this.service.listUsers(legalEntityId); }
  @Post('login') async login(@Body() dto: LoginDto, @Req() req: Request & { ip?: string }, @Res({ passthrough: true }) res: ResponseLike) {
    return this.withSessionCookies(res, await this.service.login({ ...dto, ip: req.ip }));
  }
  @Post('refresh') async refresh(@Req() req: Request, @Res({ passthrough: true }) res: ResponseLike) {
    verifyCsrf(req.header('cookie'), req.header(CSRF_HEADER));
    const refreshToken = parseCookies(req.header('cookie'))[REFRESH_COOKIE];
    if (!refreshToken) throw new UnauthorizedException('Refresh cookie required');
    return this.withSessionCookies(res, await this.service.refresh(refreshToken));
  }
  @Post('logout') async logout(@Req() req: Request, @Res({ passthrough: true }) res: ResponseLike) {
    verifyCsrf(req.header('cookie'), req.header(CSRF_HEADER));
    const refreshToken = parseCookies(req.header('cookie'))[REFRESH_COOKIE];
    const result = refreshToken ? await this.service.revokeByRefreshToken(refreshToken) : { revoked: false };
    res.setHeader('Set-Cookie', [clearRefreshCookieHeader(), clearCsrfCookieHeader()]);
    return result;
  }
  @Post('forgot-password') forgot(@Body() dto: ForgotPasswordDto) { return this.service.forgotPassword(dto.legalEntityId, dto.email); }
  @Post('reset-password') reset(@Body() dto: ResetPasswordDto) { return this.service.resetPassword(dto.resetToken, dto.newPassword); }
  @Get('sessions') async sessions(@Req() req: Request) { const p = await this.principal(req, true); return this.service.listSessions(p.userId, p.sessionId); }
  @Post('sessions/revoke-others') async revokeOthers(@Req() req: Request) { const p = await this.principal(req, true); return this.service.revokeOtherSessions(p.userId, p.sessionId, p.legalEntityId, p.actorId); }
  @Delete('sessions/:id') async revokeSession(@Req() req: Request, @Param('id') id: string) { return this.service.revokeSession((await this.principal(req, true)).userId, id); }
  @Delete('devices/:deviceId') async revokeDevice(@Req() req: Request, @Param('deviceId') deviceId: string) { return this.service.revokeDevice((await this.principal(req)).userId, deviceId); }
  @Post('change-password') async changePassword(@Req() req: Request, @Body() dto: ChangePasswordDto) { return this.service.changePassword((await this.principal(req)).userId, dto.currentPassword, dto.newPassword); }
  @Post('totp/enroll') async enroll(@Req() req: Request, @Body() dto: EnrollTotpDto) { return this.service.enrollTotp((await this.principal(req, true)).userId, dto.currentPassword); }
  @Post('totp/verify') async verify(@Req() req: Request, @Body() dto: VerifyTotpDto) { const p = await this.principal(req, true); return this.service.verifyTotpEnrollment(p.userId, dto.code, p.sessionId); }
}
