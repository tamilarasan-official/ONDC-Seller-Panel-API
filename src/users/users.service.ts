import { BadRequestException, Inject, Injectable } from '@nestjs/common';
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
import { UserRole } from 'src/config/constants';
import { MailService } from 'src/shared/mail.service';
import { ConfigService } from '@nestjs/config';
import { OtpService } from '../otp/otp.service';
import { OtpPurpose } from '../otp/entities/otp-verification.entity';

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
    private dataSource: DataSource,
    private readonly mailService: MailService,
    private readonly configService: ConfigService,
    private readonly otpService: OtpService,
  ) { }

  async create(createUserDto: CreateUserDto) {
    // const plainPassword = 'Store@Valar2025'
    const plainPassword = Math.random().toString(36).slice(-8);
    const hashedPassword = await bcrypt.hash(plainPassword, 10);

    const existingUser = await this.userRepository.findOne({
      where: [
        { email: createUserDto.email },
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
      email: createUserDto.email,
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

    const frontendUrl = this.configService.get('FRONTEND_URL');

    setImmediate(() => {
      this.mailService
        .userCreation(createUserDto.email, {
          email: createUserDto.email,
          password: plainPassword,
          loginUrl: frontendUrl,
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

    if (!otpVerificationResult.success || !otpVerificationResult.data?.verified) {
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
            { email: createUserDto.email },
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
        email: createUserDto.email,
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

  async findAll(page: number = 1, limit: number = 10, user: any, orgCode: string) {
    const query = this.userRepository
      .createQueryBuilder('user')
      .leftJoinAndSelect('user.roles', 'roles')
      .leftJoinAndSelect('user.stores', 'stores')
      .leftJoinAndSelect('stores.store', 'store')
      .where('store.organization_code = :orgCode', { orgCode })
      .orderBy('user.id', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    if ([3, 4].some((roleId) => user.roles.includes(roleId))) {
      if (user.stores && user.stores.length > 0) {
        query.andWhere('store.id IN (:...storeIds)', { storeIds: user.stores });
      } else {
        throw new BadRequestException(
          new ResponseDto(
            false,
            'No stores mapped for the logged in user',
            400,
          ),
        );
      }
    }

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
    const { stores, role, ...restDto } = updateUserDto;

    // Use transaction for atomicity
    return await this.dataSource.transaction(async (manager) => {
      const user = await manager.findOne(User, {
        where: { id },
      });
      if (!user) {
        return new ResponseDto(false, 'User not found', 404);
      }

      // Update basic user fields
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
      .where('user.email = :email', { email })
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
    const user = await this.userRepository
    .createQueryBuilder('user')
    .leftJoinAndSelect('user.roles', 'roles')
    .leftJoinAndSelect('user.stores', 'userStores')
    .leftJoinAndSelect('userStores.store', 'store', 'store.organization_code = :orgCode', { orgCode })
    .where('user.email = :email', { email })
    .orWhere('user.phone_number = :phone_number', { phone_number })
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

    return new ResponseDto(true, 'Profile fetched successfully', 200, result);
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
    const { stores, role, ...restDto } = updateUserDto;

    const profile = await this.userRepository.findOne({
      where: { id: user.id },
      relations: ['roles', 'stores', 'stores.store'],
    });

    if (!profile) {
      return new ResponseDto(false, 'User not found', 404);
    }

    Object.assign(profile, restDto);
    await this.userRepository.save(profile);

    return new ResponseDto(true, 'Profile updated successfully', 200);
  }
}
