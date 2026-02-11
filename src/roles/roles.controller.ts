import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  Query,
} from '@nestjs/common';
import { RolesService } from './roles.service';
import { CreateRoleDto } from './dto/create-role.dto';
import { UpdateRoleDto } from './dto/update-role.dto';

@Controller('roles')
export class RolesController {
  constructor(private readonly rolesService: RolesService) { }

  @Post()
  create(@Body() createRoleDto: CreateRoleDto) {
    return this.rolesService.create(createRoleDto);
  }

  /**
   * Get Roles List API
   * 
   * Retrieves a paginated list of roles with user count statistics.
   * 
   * @param page - Page number for pagination (default: 1)
   * @param limit - Number of items per page (default: 10)
   * @returns ResponseDto containing:
   *   - roles: Array of roles with user count statistics (total_users, active_users, inactive_users, pending_users)
   *   - total: Total number of roles
   *   - page: Current page number
   *   - limit: Items per page
   *   - totalPages: Total number of pages
   * 
   * @example Response:
   * {
   *   "success": true,
   *   "message": "Roles retrieved successfully",
   *   "data": {
   *     "roles": [
   *       {
   *         "id": 1,
   *         "name": "Super Admin",
   *         "description": "...",
   *         "status": true,
   *         "permissions": {...},
   *         "total_users": 5,
   *         "active_users": 3,
   *         "inactive_users": 2,
   *         "pending_users": 1
   *       }
   *     ],
   *     "total": 10,
   *     "page": 1,
   *     "limit": 10,
   *     "totalPages": 1
   *   }
   * }
   */
  @Get()
  findAll(@Query('page') page: 1, @Query('limit') limit: 10) {
    return this.rolesService.findAll(page, limit);
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.rolesService.findOne(+id);
  }

  @Patch(':id')
  update(@Param('id') id: string, @Body() updateRoleDto: UpdateRoleDto) {
    return this.rolesService.update(+id, updateRoleDto);
  }
}
