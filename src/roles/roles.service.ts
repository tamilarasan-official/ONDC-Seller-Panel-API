import { Injectable } from '@nestjs/common';
import { CreateRoleDto } from './dto/create-role.dto';
import { UpdateRoleDto } from './dto/update-role.dto';
import { InjectRepository } from '@nestjs/typeorm';
import { Role } from './entities/role.entity';
import { Repository } from 'typeorm';
import { ResponseDto } from 'src/shared/response.dto';
import { DtoFactory } from 'src/shared/mappers/factory.util';

@Injectable()
export class RolesService {
  constructor(
    @InjectRepository(Role)
    private readonly roleRepository: Repository<Role>,
  ) {}

  async create(createRoleDto: CreateRoleDto) {
    const role = this.roleRepository.create(createRoleDto);

    await this.roleRepository.save(role);
    const result = DtoFactory.roleDto(role);

    return new ResponseDto(true, 'Role created successfully', 201, result);
  }

  async findAll(page: number, limit: number) {
    const [roles, total] = await this.roleRepository.findAndCount({
      skip: (page - 1) * limit,
      take: limit,
      order: { id: 'DESC' },
    });

    if (!roles || roles.length === 0) {
      throw new ResponseDto(false, `No roles found`, 404);
    }

    const result = DtoFactory.roleDtoArray(roles);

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
