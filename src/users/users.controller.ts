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

@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Post()
  create(@Body() createUserDto: CreateUserDto) {
    return this.usersService.create(createUserDto);
  }

  @Post('user-register')
  createUsers(@Body() createUserDto: CreateUserDto) {
    return this.usersService.createUser(createUserDto);
  }

  @UseGuards(JwtAuthGuard)
  @Get()
  findAll(
    @Query('page') page: number,
    @Query('limit') limit: number,
    @Req() req,
  ) {
    const orgCode = req.headers['org-code'];
    return this.usersService.findAll(page, limit, req.user, orgCode);
  }

  @UseGuards(JwtAuthGuard)
  @Get(':id')
  findOne(@Param('id') id: string, @Req() req) {
    const orgCode = req.headers['org-code'];
    return this.usersService.findOne(+id, orgCode);
  }

  @UseGuards(JwtAuthGuard)
  @Patch(':id')
  update(@Param('id') id: string, @Body() updateUserDto: UpdateUserDto, @Req() req) {
    const orgCode = req.headers['org-code'];
    return this.usersService.update(+id, updateUserDto, orgCode);
  }

  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.usersService.remove(+id);
  }

  @UseGuards(JwtAuthGuard)
  @Get('auth/profile')
  getProfile(@Req() req) {
    const orgCode = req.headers['org-code'];
    return this.usersService.profile(req.user, orgCode);
  }

  @UseGuards(JwtAuthGuard)
  @Post('auth/change-password')
  changePassword(@Req() req, @Body() changePasswordDto: ChangePasswordDto) {
    return this.usersService.changePassword(req.user, changePasswordDto);
  }

  @UseGuards(JwtAuthGuard)
  @Patch('auth/profile-update')
  updateProfile(@Req() req, @Body() updateUserDto: UpdateUserDto) {
    return this.usersService.updateProfile(req.user, updateUserDto);
  }

  @Delete('account/:id/delete')
  @UseGuards(JwtAuthGuard)
  accountDelete(@Param('id') id: string, @Req() req) {
    return this.usersService.accountDelete(+id, req.user);
  }

  // Account Deletion Request Endpoints

  @Post('request-account-deletion')
  requestAccountDeletion(@Body() webDeletionDto: WebDeletionRequestDto, @Req() req) {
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
    @Req() req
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
  getUserDeletionRequests(@Req() req) {
    return this.usersService.getUserDeletionRequests(req.user.id);
  }

  @Post(':id/password-resend')
  async resendPassword(
    @Param('id') userId: number,
  ) {
    return await this.usersService.passwordResend(userId);
  }
}
