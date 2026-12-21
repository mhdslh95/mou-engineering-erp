import { CanActivate, ExecutionContext, ForbiddenException, Injectable, createParamDecorator } from '@nestjs/common';
export interface Request { header(name: string): string | undefined; }
export interface Actor { id: string; role: 'admin' | 'project_manager' | 'viewer'; }

export function isProductionLike(env = process.env.NODE_ENV): boolean {
  return env === 'production' || env === 'staging';
}
export function actorFromRequest(req: Request): Actor {
  if (isProductionLike()) return { id: 'unauthenticated', role: 'viewer' };
  const roleHeader = String(req.header('x-actor-role') ?? 'viewer');
  const role = roleHeader === 'admin' || roleHeader === 'project_manager' ? roleHeader : 'viewer';
  return { id: String(req.header('x-actor-id') ?? 'local-viewer'), role };
}
export const CurrentActor = createParamDecorator((_data: unknown, ctx: ExecutionContext): Actor =>
  actorFromRequest(ctx.switchToHttp().getRequest<Request>()));

@Injectable()
export class ActorHeadersGuard implements CanActivate {
  canActivate(ctx: ExecutionContext): boolean {
    if (!isProductionLike()) return true;
    const req = ctx.switchToHttp().getRequest<Request>();
    if (req.header('x-actor-id') || req.header('x-actor-role')) {
      throw new ForbiddenException('Temporary actor headers are disabled outside development');
    }
    return true;
  }
}
@Injectable()
export class WriteAccessGuard implements CanActivate {
  canActivate(ctx: ExecutionContext): boolean {
    const actor = actorFromRequest(ctx.switchToHttp().getRequest<Request>());
    if (actor.role === 'viewer') throw new ForbiddenException('Viewer role cannot modify projects or sites');
    return true;
  }
}
