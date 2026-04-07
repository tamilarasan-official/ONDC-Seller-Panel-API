import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Request } from 'express';
import { UserRole } from '../../config/constants';

@Injectable()
export class TaxReportsSuperAdminGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<Request>();
    const user = (request as any).user as { roles?: number[] } | undefined;
    const roles = user?.roles;
    if (!Array.isArray(roles) || !roles.includes(UserRole.SuperAdmin)) {
      throw new ForbiddenException('Only Super Admin can access tax reports');
    }
    return true;
  }
}
