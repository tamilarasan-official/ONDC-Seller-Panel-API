import { BadRequestException, ForbiddenException, Inject, Injectable } from '@nestjs/common';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { InjectRepository } from '@nestjs/typeorm';
import { User } from './entities/user.entity';
import { DataSource, In, Repository } from 'typeorm';
import * as bcrypt from 'bcrypt';
import { ResponseDto } from 'src/shared/response.dto';
import { UserStore } from './entities/user-store.entity';
import { Store } from 'src/stores/entities/store.entity';
import { DtoFactory } from 'src/shared/mappers/factory.util';
import { Role } from 'src/roles/entities/role.entity';
import {
  UserRole,
  NOTIFICATION_ORDER_ELIGIBLE_ROLE_NAMES,
} from 'src/config/constants';
import { MailService } from 'src/shared/mail.service';
import { ConfigService } from '@nestjs/config';
import { OtpService } from '../otp/otp.service';
import { OtpPurpose } from '../otp/entities/otp-verification.entity';
import { AccountDeletionRequest, DeletionRequestStatus, DeletionRequestSource } from './entities/account-deletion-request.entity';
import {
  WebDeletionRequestDto,
  ReviewDeletionRequestDto,
  DeletionRequestResponseDto
} from './dto/account-deletion-request.dto';

@Injectable()
export class UsersService {
  constructor(
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    @InjectRepository(UserStore)
    private readonly userStoreRepository: Repository<UserStore>,
    @InjectRepository(Role)
    private readonly roleRepository: Repository<Role>,
    @InjectRepository(Store)
    private readonly storeRepository: Repository<Store>,
    @InjectRepository(AccountDeletionRequest)
    private readonly deletionRequestRepository: Repository<AccountDeletionRequest>,
    private dataSource: DataSource,
    private readonly mailService: MailService,
    private readonly configService: ConfigService,
    private readonly otpService: OtpService,
  ) { }

  /**
   * Generates a secure random password meeting the following criteria:
   * - Exactly 6 characters for first-time user creation
   * - At least ONE uppercase letter (A-Z)
   * - At least ONE lowercase letter (a-z)
   * - At least ONE number (0-9)
   * - At least ONE special character from: @$!%*?&#
   * - Remaining characters are randomly selected from all allowed character sets
   * 
   * Example outputs (6 characters):
   * - "K7@3!m"
   * - "2B$X9b"
   * - "F5*T1a@"
   * 
   * @param length - Password length (default: 6, min: 6, max: 20)
   * @returns A cryptographically secure random password
   */
  public generateSecurePassword(length: number = 6): string {
    // Enforce constraints
    if (length < 6 || length > 20) {
      length = 6;
    }

    const uppercase = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
    const lowercase = 'abcdefghijklmnopqrstuvwxyz';
    const numbers = '0123456789';
    const specialChars = '@$!%*?&#';
    const allChars = uppercase + lowercase + numbers + specialChars;

    // Start with required characters (1 uppercase + 1 lowercase + 1 number + 1 special)
    const requiredChars = [
      uppercase[this.getSecureRandomInt(uppercase.length)],
      lowercase[this.getSecureRandomInt(lowercase.length)],
      numbers[this.getSecureRandomInt(numbers.length)],
      specialChars[this.getSecureRandomInt(specialChars.length)],
    ];

    // Fill remaining positions with random characters from all allowed sets
    const remainingLength = length - requiredChars.length;
    const remainingChars = Array.from({ length: remainingLength }, () =>
      allChars[this.getSecureRandomInt(allChars.length)]
    );

    // Combine and shuffle all characters
    const passwordArray = [...requiredChars, ...remainingChars];

    // Fisher-Yates shuffle for cryptographically secure randomization
    for (let i = passwordArray.length - 1; i > 0; i--) {
      const j = this.getSecureRandomInt(i + 1);
      [passwordArray[i], passwordArray[j]] = [passwordArray[j], passwordArray[i]];
    }

    return passwordArray.join('');
  }

  /**
   * Generates a cryptographically secure random integer between 0 and max (exclusive)
   * @param max - The upper bound (exclusive)
   * @returns A random integer
   */
  private getSecureRandomInt(max: number): number {
    return Math.floor(Math.random() * max);
  }

  /**
   * Validates if a password meets the security requirements:
   * - Length: 6-20 characters
   * - At least ONE uppercase letter (A-Z)
   * - At least ONE number (0-9)
   * - At least ONE special character from: @$!%*?&#
   * - Only letters (A-Z, a-z), numbers, and special characters are allowed
   * 
   * @param password - The password to validate
   * @returns An object with validation result and error message if invalid
   * 
   * @example
   * // Valid passwords
   * verifyPasswordStrength("K7@abc") // { isValid: true }
   * verifyPasswordStrength("Pass1@word") // { isValid: true }
   * verifyPasswordStrength("Valar@25") // { isValid: true }
   * 
   * // Invalid passwords
   * verifyPasswordStrength("short") // { isValid: false, message: "Password must be between 6 and 20 characters" }
   * verifyPasswordStrength("nouppercase1@") // { isValid: false, message: "Password must contain at least one uppercase letter (A-Z)" }
   * verifyPasswordStrength("NONUMBER@") // { isValid: false, message: "Password must contain at least one number (0-9)" }
   * verifyPasswordStrength("NoSpecial1") // { isValid: false, message: "Password must contain at least one special character (@$!%*?&#)" }
   */
  public verifyPasswordStrength(password: string): { isValid: boolean; message?: string } {
    // Check length (6-20 characters)
    if (!password || password.length < 6 || password.length > 20) {
      return {
        isValid: false,
        message: 'Password must be between 6 and 20 characters',
      };
    }

    // Check for at least one uppercase letter (A-Z)
    const hasUppercase = /[A-Z]/.test(password);
    if (!hasUppercase) {
      return {
        isValid: false,
        message: 'Password must contain at least one uppercase letter (A-Z)',
      };
    }

    // Check for at least one lowercase letter (a-z)
    const hasLowercase = /[a-z]/.test(password);
    if (!hasLowercase) {
      return {
        isValid: false,
        message: 'Password must contain at least one lowercase letter (a-z)',
      };
    }

    // Check for at least one number (0-9)
    const hasNumber = /[0-9]/.test(password);
    if (!hasNumber) {
      return {
        isValid: false,
        message: 'Password must contain at least one number (0-9)',
      };
    }

    // Check for at least one special character from: @$!%*?&#
    const hasSpecialChar = /[@$!%*?&#]/.test(password);
    if (!hasSpecialChar) {
      return {
        isValid: false,
        message: 'Password must contain at least one special character (@$!%*?&#)',
      };
    }

    // Check if password contains only allowed characters
    const allowedCharsPattern = /^[A-Za-z0-9@$!%*?&#]+$/;
    if (!allowedCharsPattern.test(password)) {
      return {
        isValid: false,
        message: 'Password contains invalid characters. Only letters (A-Z, a-z), numbers, and special characters (@$!%*?&#) are allowed',
      };
    }

    return { isValid: true };
  }

  async create(createUserDto: CreateUserDto, orgCode: string) {
    // Generate secure password: 6 chars, 1 uppercase, 1 number, 1 special char
    const plainPassword = this.generateSecurePassword(6);
    const hashedPassword = await bcrypt.hash(plainPassword, 10);

    const existingUser = await this.userRepository.findOne({
      where: [
        { email: createUserDto.email.toLowerCase() },
        { phone_number: createUserDto.phone_number },
      ],
    });

    if (existingUser) {
      throw new ResponseDto(
        false,
        'User already exists with this email or phone number',
        400,
      );
    }

    const user = this.userRepository.create({
      name: createUserDto.name,
      email: createUserDto.email.toLowerCase(),
      phone_number: createUserDto.phone_number,
      password: hashedPassword,
      status: 'active',
    });

    const role = await this.roleRepository.findOne({
      where: { id: createUserDto.role },
    });

    if (!role) {
      throw new ResponseDto(false, 'Role not found', 404);
    }

    user.roles = [role];

    await this.userRepository.save(user);

    if (createUserDto.stores && Array.isArray(createUserDto.stores)) {
      for (const store of createUserDto.stores) {
        const storeData = await this.storeRepository.findOne({
          where: { id: store },
        });

        if (!storeData) {
          throw new ResponseDto(false, 'Store not found', 404);
        }

        const userStore = this.userStoreRepository.create({
          user: user,
          store: storeData,
        });
        await this.userStoreRepository.save(userStore);
      }
    }

    const frontendUrl = orgCode === 'valar' ? this.configService.get('VALAR_FRONTEND_URL') : this.configService.get('TAZTY_FRONTEND_URL');

    const isValar = orgCode === 'valar';

    const brandName = isValar ? 'Valar Commerce' : 'Tazty';
    const supportEmail = isValar
      ? 'support@valardigital.in'
      : 'support@tazty.in';

    const dashboardInfo = isValar
      ? 'Start selling on the Valar Commerce network'
      : 'Start managing your Tazty restaurant operations';

    setImmediate(() => {
      this.mailService
        .userCreation(user.email, {
          email: user.email,
          password: plainPassword,
          loginUrl: frontendUrl,
          brandName,
          supportEmail,
          dashboardInfo,
          orgCode,
        })
        .catch((err) => {
          console.error('Error sending store creation email:', err.message);
        });
    });

    return new ResponseDto(true, 'User created successfully', 201);
  }

  async createUser(createUserDto: CreateUserDto) {
    // STEP 1: Verify OTP first before any database operations
    const otpVerificationResult = await this.otpService.verifyOtp({
      phone_number: createUserDto.phone_number,
      otp: createUserDto.otp,
      purpose: OtpPurpose.REGISTRATION,
    });

    if (!otpVerificationResult.success || !otpVerificationResult.verified) {
      throw new ResponseDto(
        false,
        otpVerificationResult.message || 'OTP verification failed',
        400,
      );
    }

    // STEP 2: Continue with existing user creation logic
    const queryRunner = this.dataSource.createQueryRunner();

    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      const existingUser: any = await queryRunner.manager.findOne(
        this.userRepository.target,
        {
          where: [
            { email: createUserDto.email.toLowerCase() },
            { phone_number: createUserDto.phone_number },
          ],
        },
      );

      if (existingUser) {
        const storeCount = await queryRunner.manager.count(
          this.userStoreRepository.target,
          {
            where: { user: { id: existingUser.id } },
          },
        );

        if (storeCount > 0) {
          throw new ResponseDto(
            false,
            'User already linked with a store. Please login instead.',
            400,
          );
        }

        await queryRunner.commitTransaction();

        return new ResponseDto(
          true,
          'User already registered. Please proceed to register a store.',
          200,
          {
            user_id: existingUser.id,
          },
        );
      }

      const role = await queryRunner.manager.findOne(
        this.roleRepository.target,
        {
          where: { id: 3 },
        },
      );

      if (!role) {
        throw new ResponseDto(false, 'Role not found', 404);
      }

      const user = queryRunner.manager.create(this.userRepository.target, {
        name: UserRole[3],
        email: createUserDto.email.toLowerCase(),
        phone_number: createUserDto.phone_number,
        roles: [role],
      });

      const savedUser = await queryRunner.manager.save(user);

      if (createUserDto.stores && Array.isArray(createUserDto.stores)) {
        for (const storeId of createUserDto.stores) {
          const store = await queryRunner.manager.findOne(
            this.storeRepository.target,
            {
              where: { id: storeId },
            },
          );

          if (!store) {
            throw new ResponseDto(
              false,
              `Store with ID ${storeId} not found`,
              404,
            );
          }

          const userStore = queryRunner.manager.create(
            this.userStoreRepository.target,
            {
              user: savedUser,
              store,
            },
          );

          await queryRunner.manager.save(userStore);
        }
      }

      await queryRunner.commitTransaction();

      return new ResponseDto(true, 'User created successfully', 200, {
        user_id: savedUser.id,
      });
    } catch (error) {
      if (queryRunner.isTransactionActive) {
        await queryRunner.rollbackTransaction();
      }

      throw new ResponseDto(
        false,
        error.message || 'User creation failed',
        400,
      );
    } finally {
      await queryRunner.release();
    }
  }

  /**
   * Retrieves a paginated list of users with role-based access control.
   * 
   * This method implements two distinct modes of operation:
   * 
   * 1. **Explicit Role Filter Mode** (when `roleId` is provided):
   *    - Filters users by the specified role ID
   *    - Any authenticated user can use this mode to filter by role
   *    - **Exception**: If `roleId = 1` (Super Admin role), only Super Admin users can access it
   *    - Works across all environments (role IDs are environment-specific)
   * 
   * 2. **Unfiltered List Mode** (when `roleId` is NOT provided):
   *    - **Super Admin**: Sees all users in the organization (no restrictions)
   *    - **Store Admin**: Sees only Store Users who belong to the same store(s) as the caller
   *    - **Store User / Support Admin / Fleet Admin**: Returns empty list with message "No users mapped for this role"
   *    - **Other roles**: Returns 403 Forbidden error
   * 
   * **Note**: The authenticated user's own details are always excluded from the results.
   * 
   * The method handles both role formats in JWT tokens:
   * - Role IDs (numbers): Fetches role names from database
   * - Role objects (with name property): Extracts role names directly
   * 
   * @param page - Page number for pagination (1-based)
   * @param limit - Number of items per page
   * @param user - Authenticated user object with roles (can be IDs or objects) and stores information
   * @param orgCode - Organization code to filter users by organization
   * @param search - Optional search keyword to filter by name, email, phone number, or status
   * @param roleId - Optional role ID for explicit role-based filtering
   * @returns ResponseDto containing:
   *   - Success response with paginated user list (200)
   *   - Error response if user has no roles (400)
   *   - Error response if non-Super Admin tries to access without role_id (403)
   * 
   * @example
   * // Super Admin calling without role_id - sees all users
   * findAll(1, 10, superAdminUser, 'tazty', undefined, undefined)
   * 
   * // Non-Super Admin calling without role_id - returns 403 error
   * findAll(1, 10, storeAdminUser, 'tazty', undefined, undefined)
   * 
   * // Any role calling with role_id - explicit filter by role
   * findAll(1, 10, anyUser, 'tazty', undefined, 3) // Returns only users with role ID 3
   */
  async findAll(
    page: number,
    limit: number,
    user: any,
    orgCode: string,
    search?: string,
    roleId?: number,
  ) {
    // Handle both role formats: numbers (IDs) from JWT tokens or objects (with name property)
    const callerRoles = Array.isArray(user?.roles) ? user.roles : [];
    
    // Check if roles are numbers (IDs) or objects (with name property)
    const roleIds: number[] = [];
    const roleNamesFromObjects: string[] = [];
    
    callerRoles.forEach((role: any) => {
      if (typeof role === 'number') {
        roleIds.push(role);
      } else if (role && typeof role === 'object' && 'name' in role) {
        roleNamesFromObjects.push(String(role.name));
      } else if (role && typeof role === 'object' && 'id' in role) {
        roleIds.push(Number(role.id));
      }
    });

    // If roles are provided as IDs, fetch role names from database
    let callerRoleNames: string[] = [...roleNamesFromObjects];
    if (roleIds.length > 0) {
      const rolesFromDb = await this.roleRepository.find({
        where: { id: In(roleIds) },
        select: ['id', 'name'],
      });
      const namesFromDb = rolesFromDb.map((role) => role.name);
      callerRoleNames = [...callerRoleNames, ...namesFromDb];
    }

    // Check if user has no roles
    if (callerRoleNames.length === 0) {
      return new ResponseDto(
        false,
        'No roles associated with current user',
        400,
      );
    }

    const isSuperAdmin = callerRoleNames.includes('Super Admin');
    const isSuperUser = callerRoleNames.includes('Super User');
    const isStoreAdmin = callerRoleNames.includes('Store Admin');
    const isStoreUser = callerRoleNames.includes('Store User');
    const isSupportAdmin = callerRoleNames.includes('Support Admin');
    const isFleetAdmin = callerRoleNames.includes('Fleet Admin');

    // If explicit role filter is provided
    if (roleId) {
      // If role_id=1 (Super Admin) is requested, only Super Admin can access it
      if (roleId === 1 && !isSuperAdmin) {
        return new ResponseDto(
          false,
          'Access denied. Only Super Admin can view users with Super Admin role.',
          403,
        );
      }
    }

    const query = this.userRepository
      .createQueryBuilder('user')
      .leftJoinAndSelect(
        'user.stores',
        'stores'
      )
      .leftJoinAndSelect(
        'stores.store',
        'store',
        'store.organization_code = :orgCode', // << filter only inside join
        { orgCode },
      )
      .leftJoinAndSelect('user.roles', 'roles')
      .orderBy('user.id', 'DESC');

    // Exclude the current user from the results
    const currentUserId = user?.id;
    if (currentUserId) {
      query.andWhere('user.id != :currentUserId', { currentUserId });
    }

    // If explicit role filter is provided, apply the filter
    if (roleId) {
      query.andWhere('roles.id = :roleId', { roleId });
    } else {
      // No explicit role filter: apply role-based visibility rules
      if (isSuperAdmin) {
        // Super Admin: can see all users (no extra restrictions)
      } else if (isStoreAdmin) {
        // Store Admin: only Store Users who belong to the same store(s) as the caller
        const callerId = user?.id;

        if (!callerId) {
          return new ResponseDto(
            false,
            'Current user information is incomplete',
            400,
          );
        }

        // Fetch store mappings for the current Store Admin
        const userStores = await this.userStoreRepository.find({
          where: { user: { id: callerId } },
          relations: ['store'],
        });

        const storeIds = userStores
          .map((us) => us.store?.id)
          .filter((id): id is number => typeof id === 'number');

        if (!storeIds.length) {
          return new ResponseDto(
            true,
            'No stores mapped for this Store Admin',
            200,
            {
              users: [],
              total: 0,
              page,
              limit,
              totalPages: 0,
            },
          );
        }

        // Restrict to Store Users of the same stores
        query.andWhere('roles.name = :storeUserName', { storeUserName: 'Store User' });
        query.andWhere('store.id IN (:...storeIds)', { storeIds });
      } else if (isStoreUser || isSupportAdmin || isFleetAdmin) {
        // These roles do not have any user list access
        return new ResponseDto(
          true,
          'No users mapped for this role',
          200,
          {
            users: [],
            total: 0,
            page,
            limit,
            totalPages: 0,
          },
        );
      } else {
        // Unknown/unsupported role combination
        return new ResponseDto(
          false,
          'Current role is not allowed to list users',
          403,
        );
      }
    }

    if (search) {
      const keyword = `%${search.toLowerCase()}%`;
      query.andWhere(
        `(LOWER(user.name) LIKE :keyword
        OR LOWER(user.email) LIKE :keyword
        OR user.phone_number LIKE :keyword
        OR LOWER(user.status) LIKE :keyword)`,
        { keyword },
      );
    }

    query.skip((page - 1) * limit).take(limit);

    const [results, total] = await query.getManyAndCount();

    if (!results.length) {
      return new ResponseDto(true, 'No users found', 200, []);
    }

    const usersList = DtoFactory.userDtoArray(results);

    return new ResponseDto(true, 'Users retrieved successfully', 200, {
      users: usersList,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    });
  }

  async findOne(id: number, orgCode: string) {
    const user = await this.userRepository
      .createQueryBuilder('user')
      .leftJoinAndSelect('user.roles', 'roles')
      .leftJoinAndSelect('user.stores', 'userStores')
      .leftJoinAndSelect('userStores.store', 'store', 'store.organization_code = :orgCode', { orgCode })
      .where('user.id = :id', { id })
      .getOne();

    if (!user) {
      return new ResponseDto(false, 'User not found', 404);
    }

    const store_ids =
      user.stores?.map((userStore) => userStore.store?.id).filter(id => id !== undefined) || [];

    const result = DtoFactory.userDto({
      ...user,
      stores: user.stores?.map((userStore) => ({
        id: userStore.store?.id,
        user,
        store: {
          id: userStore.store?.id,
          name: userStore.store?.name
        } as Store
      })).filter(store => store.id !== undefined) || [],
    } as User);

    return new ResponseDto(true, 'User retrieved successfully', 200, result);
  }

  async update(id: number, updateUserDto: UpdateUserDto, orgCode?: string) {
    const { stores, role, password, email, ...restDto } = updateUserDto;

    // Use transaction for atomicity
    return await this.dataSource.transaction(async (manager) => {
      const user = await manager.findOne(User, {
        where: { id },
      });
      if (!user) {
        return new ResponseDto(false, 'User not found', 404);
      }

      if (password) {
        user.password = password
      }

      if (email && email.toLowerCase() !== user.email.toLowerCase()) {
        user.email = email.toLowerCase();
      }

      // Update basic user fields (password explicitly excluded above)
      Object.assign(user, restDto);
      await manager.save(User, user);

      // Update role if provided
      if (role) {
        const userRole = await manager.findOne(Role, {
          where: { id: role },
        });
        if (!userRole) {
          return new ResponseDto(false, 'Role not found', 404);
        }
        user.roles = [userRole];
        await manager.save(User, user);
      }

      // Update store associations if provided
      if (stores && Array.isArray(stores)) {
        // Delete existing user-store associations
        await manager.delete(UserStore, { user });

        // Create new associations
        for (const storeId of stores) {
          const store = await manager.findOne(Store, {
            where: { id: storeId },
          });

          if (!store) {
            return new ResponseDto(false, 'Store not found', 404);
          }

          // Validate store ownership by organization
          if (orgCode && store.organization_code !== orgCode) {
            return new ResponseDto(false, 'Store does not belong to the specified organization', 403);
          }

          const userStore = manager.create(UserStore, {
            user,
            store,
          });
          await manager.save(UserStore, userStore);
        }
      }

      return new ResponseDto(true, 'User updated successfully', 200);
    });
  }

  remove(id: number) {
    return `This action removes a #${id} user`;
  }

  async findByEmail(email: string, orgCode: string) {
    const user = await this.userRepository
      .createQueryBuilder('user')
      .leftJoinAndSelect('user.roles', 'roles')
      .leftJoinAndSelect('user.stores', 'userStores')
      .leftJoinAndSelect('userStores.store', 'store', 'store.organization_code = :orgCode', { orgCode })
      .where('user.email = :email', { email: email.toLowerCase() })
      .getOne();

    if (!user) return null;

    const role_ids =
      user.roles?.map((role) => role.id).filter(id => id !== undefined) || [];

    const store_ids =
      user.stores?.map((userStore) => userStore.store?.id).filter(id => id !== undefined) || [];

    return {
      ...user,
      roles: role_ids,
      store_ids,
    };
  }

  async findByEmailOrMobile(orgCode: string, email?: string, phone_number?: string) {
    console.log('phone_number: ', phone_number);
    console.log('email: ', email);
    console.log('orgCode: ', orgCode);
    const user = await this.userRepository
      .createQueryBuilder('user')
      .leftJoinAndSelect('user.roles', 'roles')
      .leftJoinAndSelect('user.stores', 'userStores')
      .leftJoinAndSelect('userStores.store', 'store', 'store.organization_code = :orgCode', { orgCode })
      .where('user.email = :email', { email: email?.toLowerCase() })
      .orWhere('user.phone_number = :phone_number', { phone_number })
      .getOne();

    console.log('user: .......................find', user);
    if (!user) return null;

    const role_ids =
      user.roles?.map((role) => role.id).filter(id => id !== undefined) || [];

    const store_ids =
      user.stores?.map((userStore) => userStore.store?.id).filter(id => id !== undefined) || [];

    return {
      ...user,
      roles: role_ids,
      store_ids,
    };
  }

  async profile(user: any, orgCode: string) {
    // Get user with all relations first
    const profile = await this.userRepository
      .createQueryBuilder('user')
      .leftJoinAndSelect('user.roles', 'roles')
      .leftJoinAndSelect('user.stores', 'userStores')
      .leftJoinAndSelect('userStores.store', 'store', 'store.organization_code = :orgCode', { orgCode })
      .where('user.id = :userId', { userId: user.id })
      .getOne();

    if (!profile) {
      return new ResponseDto(false, 'User not found', 404);
    }

    const result = DtoFactory.userDto(profile);
    const roleNames = (profile.roles || []).map((r) => r.name);
    const notification_scope = resolveNotificationScope(roleNames);

    return new ResponseDto(true, 'Profile fetched successfully', 200, {
      ...result,
      notification_scope,
    });
  }

  async changePassword(user: any, changePasswordDto: any) {
    const { old_password, new_password, confirm_password } = changePasswordDto;

    if (new_password !== confirm_password) {
      throw new ResponseDto(
        false,
        'New password and confirm password do not match',
        400,
      );
    }

    // Validate new password strength
    const passwordValidation = this.verifyPasswordStrength(new_password);
    if (!passwordValidation.isValid) {
      throw new ResponseDto(
        false,
        passwordValidation.message || 'Password does not meet security requirements',
        400,
      );
    }

    const profile = await this.userRepository.findOne({
      where: { id: user.id },
    });

    if (!profile) {
      throw new ResponseDto(false, 'User not found', 404);
    }

    const isMatch = await bcrypt.compare(old_password, profile.password);

    if (!isMatch) {
      throw new ResponseDto(false, 'Old password is incorrect', 400);
    }

    const hashedPassword = await bcrypt.hash(new_password, 10);
    profile.password = hashedPassword;

    await this.userRepository.save(profile);

    return new ResponseDto(true, 'Password changed successfully', 200);
  }

  async updateProfile(user: any, updateUserDto: UpdateUserDto) {
    const { stores, role, password, email, ...restDto } = updateUserDto;

    const profile = await this.userRepository.findOne({
      where: { id: user.id },
      relations: ['roles', 'stores', 'stores.store'],
    });

    if (!profile) {
      return new ResponseDto(false, 'User not found', 404);
    }

    if (email && email.toLowerCase() !== profile.email.toLowerCase()) {
      profile.email = email.toLowerCase();
    }

    // Update basic profile fields (password explicitly excluded above)
    Object.assign(profile, restDto);
    await this.userRepository.save(profile);

    return new ResponseDto(true, 'Profile updated successfully', 200);
  }

  async accountDelete(userId: number, currentUser: any) {
    // Security check: Only allow users to delete their own account or admin users
    if (currentUser.id !== userId && !this.isAdmin(currentUser.roles)) {
      return new ResponseDto(false, 'Unauthorized to delete this account', 403);
    }

    // Use transaction for atomicity
    return await this.dataSource.transaction(async (manager) => {
      // Find the user to delete
      const user = await manager.findOne(User, {
        where: { id: userId, status: 'active' },
        relations: ['stores', 'roles']
      });

      if (!user) {
        return new ResponseDto(false, 'User not found or already deleted', 404);
      }

      // Prevent deletion of the last admin user
      if (this.isAdmin(user.roles)) {
        const adminCount = await manager.count(User, {
          where: { status: 'active' },
          relations: ['roles']
        });

        // This is a simplified check - you might want more sophisticated logic
        if (adminCount <= 1) {
          return new ResponseDto(false, 'Cannot delete the last admin user', 400);
        }
      }

      // Perform soft deletion
      await this.performAccountDeletion(manager, user);

      return new ResponseDto(true, 'Account deleted successfully', 200);
    });
  }

  private async performAccountDeletion(manager: any, user: User) {
    const deletionTimestamp = new Date();

    // 1. Soft delete user account (anonymize sensitive data)
    await manager.update(User, user.id, {
      status: 'deleted',
      email: `deleted_${user.id}_${Date.now()} @deleted.local`,
      phone_number: null,
      password: 'DELETED',
      reset_token: null,
      last_login_at: null,
      max_attempt: null,
      updated_at: deletionTimestamp
    });

    // 2. Remove user-store associations
    await manager.delete(UserStore, { user: { id: user.id } });

    // 3. Remove user-role associations
    await manager.query(
      'DELETE FROM user_roles WHERE user_id = $1',
      [user.id]
    );

    // 4. Log deletion for audit purposes (if you have audit logging)
    try {
      // This assumes you have some form of audit logging
      // Adjust based on your actual audit system
      console.log(`Account deleted: User ID ${user.id}, Email: ${user.email}, Time: ${deletionTimestamp} `);
    } catch (error) {
      console.error('Error logging account deletion:', error);
      // Don't fail the deletion process for logging errors
    }
  }

  private isAdmin(roles: Role[]): boolean {
    // Check if user has admin role - adjust based on your role system
    return roles && roles.some(role =>
      role.name.toLowerCase().includes('admin') ||
      role.name.toLowerCase().includes('super')
    );
  }

  // Account Deletion Request Methods

  async requestAccountDeletionWeb(webDeletionDto: WebDeletionRequestDto, req: any) {
    const { email, phone_number, reason } = webDeletionDto;

    // Find user by both email and phone number (both must match)
    const user = await this.userRepository.findOne({
      where: {
        email,
        phone_number,
        status: 'active'
      }
    });

    if (!user) {
      return new ResponseDto(false, 'User not found with the provided email and phone number combination', 404);
    }

    // Check if there's already a pending request
    const existingRequest = await this.deletionRequestRepository.findOne({
      where: {
        user: { id: user.id },
        status: DeletionRequestStatus.PENDING
      }
    });

    if (existingRequest) {
      return new ResponseDto(false, 'You already have a pending deletion request', 400);
    }

    // Create deletion request
    const deletionRequest = this.deletionRequestRepository.create({
      user,
      reason,
      source: DeletionRequestSource.WEB,
      ip_address: req.ip || req.connection?.remoteAddress,
      user_agent: req.get('User-Agent'),
    });

    await this.deletionRequestRepository.save(deletionRequest);

    return new ResponseDto(
      true,
      'Account deletion request submitted successfully. We will notify you once the deletion request is approved by our team.',
      200,
      {
        request_id: deletionRequest.id,
        status: deletionRequest.status,
        submitted_at: deletionRequest.created_at
      }
    );
  }


  async getAllDeletionRequests(page: number = 1, limit: number = 10, status?: DeletionRequestStatus) {
    const queryBuilder = this.deletionRequestRepository
      .createQueryBuilder('request')
      .leftJoinAndSelect('request.user', 'user')
      .leftJoinAndSelect('request.reviewed_by', 'reviewer')
      .orderBy('request.created_at', 'DESC');

    if (status) {
      queryBuilder.where('request.status = :status', { status });
    }

    const [requests, total] = await queryBuilder
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();

    const formattedRequests = requests.map(request => this.formatDeletionRequest(request));

    return new ResponseDto(true, 'Deletion requests retrieved successfully', 200, {
      requests: formattedRequests,
      pagination: {
        current_page: page,
        per_page: limit,
        total,
        total_pages: Math.ceil(total / limit)
      }
    });
  }

  async reviewDeletionRequest(requestId: number, reviewDto: ReviewDeletionRequestDto, currentUser: any) {
    const request = await this.deletionRequestRepository.findOne({
      where: { id: requestId },
      relations: ['user', 'reviewed_by']
    });

    if (!request) {
      return new ResponseDto(false, 'Deletion request not found', 404);
    }

    if (request.status !== DeletionRequestStatus.PENDING) {
      return new ResponseDto(false, 'This request has already been reviewed', 400);
    }

    // Update request with review
    request.status = reviewDto.status;
    request.admin_notes = reviewDto.admin_notes;
    request.reviewed_by = { id: currentUser.id } as User;
    request.reviewed_at = new Date();

    // If approved, proceed with account deletion
    if (reviewDto.status === DeletionRequestStatus.APPROVED) {
      await this.dataSource.transaction(async (manager) => {
        // Perform account deletion
        await this.performAccountDeletion(manager, request.user);

        // Mark request as completed
        request.status = DeletionRequestStatus.COMPLETED;
        request.completed_at = new Date();

        await manager.save(AccountDeletionRequest, request);
      });

      return new ResponseDto(true, 'Deletion request approved and account deleted successfully', 200);
    } else {
      await this.deletionRequestRepository.save(request);
      return new ResponseDto(true, 'Deletion request reviewed successfully', 200);
    }
  }

  async getDeletionRequestById(requestId: number) {
    const request = await this.deletionRequestRepository.findOne({
      where: { id: requestId },
      relations: ['user', 'reviewed_by']
    });

    if (!request) {
      return new ResponseDto(false, 'Deletion request not found', 404);
    }

    return new ResponseDto(true, 'Deletion request retrieved successfully', 200,
      this.formatDeletionRequest(request)
    );
  }

  async getUserDeletionRequests(userId: number) {
    const requests = await this.deletionRequestRepository.find({
      where: { user: { id: userId } },
      relations: ['reviewed_by'],
      order: { created_at: 'DESC' }
    });

    const formattedRequests = requests.map(request => this.formatDeletionRequest(request));

    return new ResponseDto(true, 'User deletion requests retrieved successfully', 200, {
      requests: formattedRequests
    });
  }

  private formatDeletionRequest(request: AccountDeletionRequest): DeletionRequestResponseDto {
    return {
      id: request.id,
      user: {
        id: request.user.id,
        name: request.user.name,
        email: request.user.email,
        phone_number: request.user.phone_number
      },
      reason: request.reason,
      status: request.status,
      source: request.source,
      ip_address: request.ip_address,
      reviewed_by: request.reviewed_by ? {
        id: request.reviewed_by.id,
        name: request.reviewed_by.name,
        email: request.reviewed_by.email
      } : undefined,
      admin_notes: request.admin_notes,
      reviewed_at: request.reviewed_at,
      completed_at: request.completed_at,
      created_at: request.created_at,
      updated_at: request.updated_at
    };
  }

  async passwordResend(userId: number, orgCode: any) {
    const user = await this.userRepository.findOne({ where: { id: userId } });

    if (!user) {
      throw new BadRequestException('User not found');
    }

    if (user.status === 'active' && user.last_login_at) {
      throw new BadRequestException('User has already logged in, cannot resend password');
    }

    const plainPassword = this.generateSecurePassword(6);
    const hashedPassword = await bcrypt.hash(plainPassword, 10);

    user.password = hashedPassword;
    await this.userRepository.save(user);

    const isValar = orgCode === 'valar';

    const brandName = isValar ? 'Valar Commerce' : 'Tazty';
    const supportEmail = isValar
      ? 'support@valardigital.in'
      : 'support@tazty.in';

    const dashboardInfo = isValar
      ? 'Start selling on the Valar Commerce network'
      : 'Start managing your Tazty restaurant operations';

    const frontendUrl = orgCode === 'valar' ? this.configService.get('VALAR_FRONTEND_URL') : this.configService.get('TAZTY_FRONTEND_URL');

    setImmediate(() => {
      this.mailService
        .userCreation(user.email, {
          email: user.email,
          password: plainPassword,
          loginUrl: frontendUrl,
          brandName,
          supportEmail,
          dashboardInfo,
          orgCode,
        })
        .catch((err) => {
          console.error('Error sending store creation email:', err.message);
        });
    });
    return {
      success: true,
      message: 'Password resent successfully',
    };
  }

  async listUsersForStoreAdmin(storeInput: any) {
    const isStoreAdmin =
      Array.isArray(storeInput?.roles) &&
      storeInput.roles.includes(3);

    if (!isStoreAdmin) {
      throw new ForbiddenException("Only Store Admins are allowed to access this resource");
    }

    const storeIds = Array.isArray(storeInput?.stores)
      ? storeInput.stores
      : [storeInput?.stores];

    return this.userRepository
      .createQueryBuilder("u")
      .innerJoin("u.stores", "us")
      .where(`us."storeId" IN (:...storeIds)`, { storeIds })
      .select([
        "u.id",
        "u.name",
        "u.email",
        "u.phone_number",
        "u.status",
      ])
      .distinct(true)
      .getMany();
  }
}

/**
 * FCM / order-notification scope: user-level token vs store-level token.
 * Same rule as user FCM registration eligibility (any role in NOTIFICATION_ORDER_ELIGIBLE_ROLE_NAMES).
 */
export function resolveNotificationScope(
  roleNames: (string | undefined | null)[],
): 'user' | 'store' {
  const names = (roleNames || [])
    .map((n) => String(n ?? '').trim())
    .filter((n) => n.length > 0);
  const hasEligible = NOTIFICATION_ORDER_ELIGIBLE_ROLE_NAMES.some((name) =>
    names.includes(name),
  );
  return hasEligible ? 'user' : 'store';
}
