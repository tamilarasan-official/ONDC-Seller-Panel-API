import { Injectable } from '@nestjs/common';
import { CreateRoleDto } from './dto/create-role.dto';
import { UpdateRoleDto } from './dto/update-role.dto';
import { InjectRepository } from '@nestjs/typeorm';
import { Role } from './entities/role.entity';
import { User } from 'src/users/entities/user.entity';
import { Repository } from 'typeorm';
import { ResponseDto } from 'src/shared/response.dto';
import { DtoFactory } from 'src/shared/mappers/factory.util';

@Injectable()
export class RolesService {
  constructor(
    @InjectRepository(Role)
    private readonly roleRepository: Repository<Role>,
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
  ) {}

  async create(createRoleDto: CreateRoleDto) {
    const role = this.roleRepository.create(createRoleDto);

    await this.roleRepository.save(role);
    const result = DtoFactory.roleDto(role);

    return new ResponseDto(true, 'Role created successfully', 201, result);
  }

  /**
   * Retrieves user counts (total, active, inactive, pending) for the given role IDs
   * @param roleIds - Array of role IDs to get counts for
   * @returns Map with role_id as key and { total, active, inactive, pending } as value
   */
  private async getUserCountsByRole(
    roleIds: number[],
  ): Promise<Map<number, { total: number; active: number; inactive: number; pending: number }>> {
    if (!roleIds || roleIds.length === 0) {
      return new Map();
    }

    // Query to get user counts grouped by role_id and status
    const counts = await this.userRepository
      .createQueryBuilder('user')
      .innerJoin('user.roles', 'role', 'role.id IN (:...roleIds)', { roleIds })
      .select('role.id', 'role_id')
      .addSelect('user.status', 'status')
      .addSelect('COUNT(*)', 'count')
      .groupBy('role.id')
      .addGroupBy('user.status')
      .getRawMany();

    // Initialize map with zeros for all role IDs
    const countsMap = new Map<number, { total: number; active: number; inactive: number; pending: number }>();
    roleIds.forEach((roleId) => {
      countsMap.set(roleId, { total: 0, active: 0, inactive: 0, pending: 0 });
    });

    // Process query results
    counts.forEach((row) => {
      const roleId = Number(row.role_id);
      const status = row.status;
      const count = Number(row.count);

      const currentCounts = countsMap.get(roleId) || { total: 0, active: 0, inactive: 0, pending: 0 };

      // Update counts
      currentCounts.total += count;
      if (status === 'active') {
        currentCounts.active += count;
      } else if (status === 'pending') {
        currentCounts.pending += count;
        // Pending users are also counted as inactive
        currentCounts.inactive += count;
      } else {
        currentCounts.inactive += count;
      }

      countsMap.set(roleId, currentCounts);
    });

    return countsMap;
  }

  /**
   * Retrieves a paginated list of roles with user count statistics
   * 
   * @param page - Page number for pagination (1-based)
   * @param limit - Number of items per page
   * @returns ResponseDto containing roles with user counts (total_users, active_users, inactive_users, pending_users)
   */
  async findAll(page: number, limit: number) {
    const [roles, total] = await this.roleRepository.findAndCount({
      skip: (page - 1) * limit,
      take: limit,
      order: { id: 'DESC' },
    });

    if (!roles || roles.length === 0) {
      throw new ResponseDto(false, `No roles found`, 404);
    }

    // Get role IDs
    const roleIds = roles.map((role) => role.id);

    // Fetch user counts for all roles in one query
    const userCountsMap = await this.getUserCountsByRole(roleIds);

    // Map roles to DTOs and add user counts
    const result = roles.map((role) => {
      const roleDto = DtoFactory.roleDto(role);
      const counts = userCountsMap.get(role.id) || { total: 0, active: 0, inactive: 0, pending: 0 };
      
      return {
        ...roleDto,
        total_users: counts.total,
        active_users: counts.active,
        inactive_users: counts.inactive,
        pending_users: counts.pending,
      };
    });

    return new ResponseDto(true, `Roles retrieved successfully`, 200, {
      roles: result,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    });
  }

  async findOne(id: number) {
    const role = await this.roleRepository.findOne({
      where: { id },
    });

    if (!role) {
      return new ResponseDto(false, 'Role not found', 404);
    }

    const result = DtoFactory.roleDto(role);

    return new ResponseDto(true, 'Role retrieved successfully', 200, result);
  }

  async update(id: number, updateRoleDto: UpdateRoleDto) {
    const role = await this.roleRepository.findOne({
      where: { id },
    });

    if (!role) {
      return new ResponseDto(false, 'Role not found', 404);
    }

    Object.assign(role, updateRoleDto);

    await this.roleRepository.save(role);

    const result = DtoFactory.roleDto(role);

    return new ResponseDto(true, 'Role updated successfully', 200, result);
  }
}
