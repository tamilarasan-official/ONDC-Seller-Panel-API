import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  Query,
  UseGuards,
  Req,
  Search,
} from '@nestjs/common';
import { UsersService } from './users.service';
import { ChangePasswordDto, CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import {
  WebDeletionRequestDto,
  ReviewDeletionRequestDto
} from './dto/account-deletion-request.dto';
import { DeletionRequestStatus } from './entities/account-deletion-request.entity';
import { JwtAuthGuard } from 'src/auth/jwt-auth.guard';
import { Request } from 'express';

type RequestWithUser = Request & { user: any };

const extractOrgCode = (req: Request): string => {
  const orgHeader = req.headers['org-code'];
  const orgCode = Array.isArray(orgHeader) ? orgHeader[0] : orgHeader;
  return orgCode ?? '';
};

@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) { }

  @Post()
  create(@Body() createUserDto: CreateUserDto, @Req() req: Request) {
    const orgCode = extractOrgCode(req);
    return this.usersService.create(createUserDto, orgCode);
  }

  @Post('user-register')
  createUsers(@Body() createUserDto: CreateUserDto) {
    return this.usersService.createUser(createUserDto);
  }

  /**
   * Get Users List API
   * 
   * Retrieves a paginated list of users with role-based access control.
   * 
   * Behavior:
   * - If `role_id` is provided: Returns users filtered by the specified role ID. Any authenticated user can use this mode, except when `role_id=1` (Super Admin role) - in that case, only Super Admin can access it.
   * - If `role_id` is NOT provided: Returns users based on the caller's role:
   *   - Super Admin: All users in the organization
   *   - Store Admin: Only Store Users who belong to the same store(s) as the caller (My users list)
   *   - Store User / Support Admin / Fleet Admin: Returns empty list with "No users mapped for this role"
   *   - Other roles: Returns 403 Forbidden error
   * - The authenticated user's own details are always excluded from the results.
   * 
   * @param page - Page number for pagination (default: 0)
   * @param limit - Number of items per page (default: 0)
   * @param search - Optional search keyword to filter by name, email, phone, or status
   * @param role_id - Optional role ID to explicitly filter users by role
   * @param req - Request object containing authenticated user information
   * @returns ResponseDto containing:
   *   - Success response with paginated user list (200)
   *   - Error response if user has no roles (400)
   *   - Error response if non-Super Admin tries to access without role_id (403)
   */
  @UseGuards(JwtAuthGuard)
  @Get()
  findAll(
    @Query('page') page: number,
    @Query('limit') limit: number,
    @Query('search') search: string,
    @Query('role_id') role_id: number,
    @Req() req: RequestWithUser,
  ) {

    const pageNum = page ? Number(page) : 0;
    const limitNum = limit ? Number(limit) : 0;
    const roleIdNum = role_id ? Number(role_id) : undefined;

    const orgCode = extractOrgCode(req);

    return this.usersService.findAll(
      pageNum,
      limitNum,
      req.user,
      orgCode,
      search,
      roleIdNum,
    );
  }

  @UseGuards(JwtAuthGuard)
  @Get(':id')
  findOne(@Param('id') id: string, @Req() req: Request) {
    const orgCode = extractOrgCode(req);
    return this.usersService.findOne(+id, orgCode);
  }

  @UseGuards(JwtAuthGuard)
  @Patch(':id')
  update(
    @Param('id') id: string,
    @Body() updateUserDto: UpdateUserDto,
    @Req() req: Request,
  ) {
    const orgCode = extractOrgCode(req);
    return this.usersService.update(+id, updateUserDto, orgCode);
  }

  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.usersService.remove(+id);
  }

  @UseGuards(JwtAuthGuard)
  @Get('auth/profile')
  getProfile(@Req() req: RequestWithUser) {
    const orgCode = extractOrgCode(req);
    return this.usersService.profile(req.user, orgCode);
  }

  @UseGuards(JwtAuthGuard)
  @Post('auth/change-password')
  changePassword(
    @Req() req: RequestWithUser,
    @Body() changePasswordDto: ChangePasswordDto,
  ) {
    return this.usersService.changePassword(req.user, changePasswordDto);
  }

  @UseGuards(JwtAuthGuard)
  @Patch('auth/profile-update')
  updateProfile(
    @Req() req: RequestWithUser,
    @Body() updateUserDto: UpdateUserDto,
  ) {
    return this.usersService.updateProfile(req.user, updateUserDto);
  }

  @Delete('account/:id/delete')
  @UseGuards(JwtAuthGuard)
  accountDelete(@Param('id') id: string, @Req() req: RequestWithUser) {
    return this.usersService.accountDelete(+id, req.user);
  }

  // Account Deletion Request Endpoints

  @Post('request-account-deletion')
  requestAccountDeletion(
    @Body() webDeletionDto: WebDeletionRequestDto,
    @Req() req: RequestWithUser,
  ) {
    return this.usersService.requestAccountDeletionWeb(webDeletionDto, req);
  }

  @Get('deletion-requests')
  @UseGuards(JwtAuthGuard)
  getAllDeletionRequests(
    @Query('page') page: string = '1',
    @Query('limit') limit: string = '10',
    @Query('status') status?: DeletionRequestStatus
  ) {
    return this.usersService.getAllDeletionRequests(+page, +limit, status);
  }

  @Patch('deletion-requests/:id/review')
  @UseGuards(JwtAuthGuard)
  reviewDeletionRequest(
    @Param('id') id: string,
    @Body() reviewDto: ReviewDeletionRequestDto,
    @Req() req: RequestWithUser,
  ) {
    return this.usersService.reviewDeletionRequest(+id, reviewDto, req.user);
  }

  @Get('deletion-requests/:id')
  @UseGuards(JwtAuthGuard)
  getDeletionRequestById(@Param('id') id: string) {
    return this.usersService.getDeletionRequestById(+id);
  }

  @Get('my-deletion-requests')
  @UseGuards(JwtAuthGuard)
  getUserDeletionRequests(@Req() req: RequestWithUser) {
    return this.usersService.getUserDeletionRequests(req.user.id);
  }

  @Post(':id/password-resend')
  async resendPassword(
    @Param('id') userId: number,
    @Req() req: Request
  ) {
    const orgCode = extractOrgCode(req);
    return await this.usersService.passwordResend(userId, orgCode);
  }

  @UseGuards(JwtAuthGuard)
  @Get('list/store-users')
  async getStoreUsers(@Req() req: RequestWithUser) {
    return this.usersService.listUsersForStoreAdmin(req.user);
  }
}
