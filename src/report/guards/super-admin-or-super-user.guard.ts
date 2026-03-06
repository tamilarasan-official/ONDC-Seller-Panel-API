import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Request } from 'express';
import { UserRole } from '../../config/constants';

const ALLOWED_ROLE_IDS = [UserRole.SuperAdmin, UserRole.SuperUser];

@Injectable()
export class SuperAdminOrSuperUserGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<Request>();
    const user = (request as any).user;
    if (!user || !Array.isArray(user.roles)) {
      throw new ForbiddenException(
        'Only Super Admin and Super User can access this resource',
      );
    }
    const hasAccess = user.roles.some((r: number) => ALLOWED_ROLE_IDS.includes(r));
    if (!hasAccess) {
      throw new ForbiddenException(
        'Only Super Admin and Super User can access this resource',
      );
    }
    return true;
  }
}
