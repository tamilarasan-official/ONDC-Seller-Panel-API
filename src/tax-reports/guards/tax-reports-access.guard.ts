import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Request } from 'express';
import { In, Repository } from 'typeorm';
import { UserRole } from 'src/config/constants';
import { Role } from 'src/roles/entities/role.entity';

type PermissionEntry = { view?: boolean; create?: boolean; update?: boolean };

/**
 * Allows Super Admin, or any role whose JSON `permissions.taxReports.view` is true.
 */
@Injectable()
export class TaxReportsAccessGuard implements CanActivate {
  constructor(
    @InjectRepository(Role)
    private readonly roleRepository: Repository<Role>,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<Request>();
    const user = (request as { user?: { roles?: unknown[] } }).user;
    if (!user || !Array.isArray(user.roles)) {
      throw new ForbiddenException('Not allowed to access tax reports');
    }

    const isSuperAdmin = user.roles.some(
      (r: number | { id?: number; name?: string }) => {
        if (typeof r === 'number') return r === UserRole.SuperAdmin;
        return r?.id === UserRole.SuperAdmin || r?.name === 'Super Admin';
      },
    );
    if (isSuperAdmin) {
      return true;
    }

    const roleIds = user.roles
      .map((r: number | { id?: number }) =>
        typeof r === 'number' ? r : r?.id,
      )
      .filter(
        (id: number | undefined): id is number =>
          typeof id === 'number' && Number.isFinite(id),
      );

    if (roleIds.length === 0) {
      throw new ForbiddenException('Not allowed to access tax reports');
    }

    const roles = await this.roleRepository.find({
      where: { id: In(roleIds) },
    });

    const allowed = roles.some((role) => {
      const p = role.permissions as Record<string, PermissionEntry> | undefined;
      return p?.taxReports?.view === true;
    });

    if (!allowed) {
      throw new ForbiddenException('Not allowed to access tax reports');
    }
    return true;
  }
}
