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
      const plainPassword = Math.random().toString(36).slice(-8);
      const hashedPassword = await bcrypt.hash(plainPassword, 10);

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

        await queryRunner.manager.update(
          this.userRepository.target,
          existingUser.id,
          {
            password: hashedPassword,
          },
        );

        await queryRunner.commitTransaction();

        return new ResponseDto(
          true,
          'User already registered. Please proceed to register a store.',
          200,
          {
            user_id: existingUser.id,
            password: plainPassword,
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
        password: hashedPassword,
        roles: [role],
        status: 'active',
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
        password: plainPassword,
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

  async findAll(page: number = 1, limit: number = 10, user: any) {
    const query = this.userRepository
      .createQueryBuilder('user')
      .leftJoinAndSelect('user.roles', 'roles')
      .leftJoinAndSelect('user.stores', 'stores')
      .leftJoinAndSelect('stores.store', 'store')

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

  async findOne(id: number) {
    const user = await this.userRepository.findOne({
      where: { id },
      relations: ['roles', 'stores', 'stores.store'],
    });
    if (!user) {
      return new ResponseDto(false, 'User not found', 404);
    }

    const result = DtoFactory.userDto(user);

    return new ResponseDto(true, 'User retrieved successfully', 200, result);
  }

  async update(id: number, updateUserDto: UpdateUserDto) {
    const { stores, role, ...restDto } = updateUserDto;

    const user = await this.userRepository.findOne({
      where: { id },
    });
    if (!user) {
      return new ResponseDto(false, 'User not found', 404);
    }

    Object.assign(user, restDto);
    await this.userRepository.save(user);

    if (role) {
      const userRole = await this.roleRepository.findOne({
        where: { id: role },
      });
      if (!userRole) {
        return new ResponseDto(false, 'Role not found', 404);
      }
      user.roles = [userRole];

      this.userRepository.save(user);
    }

    if (stores && Array.isArray(stores)) {
      await this.userStoreRepository.delete({ user });

      for (const storeId of stores) {
        const store = await this.storeRepository.findOne({
          where: { id: storeId },
        });
        if (!store) {
          return new ResponseDto(false, 'Store not found', 404);
        }

        const userStore = this.userStoreRepository.create({
          user,
          store,
        });
        await this.userStoreRepository.save(userStore);
      }
    }

    return new ResponseDto(true, 'User updated successfully', 200);
  }

  remove(id: number) {
    return `This action removes a #${id} user`;
  }

  async findByEmail(email: string) {
    const user = await this.userRepository.findOne({
      where: { email },
      loadRelationIds: { relations: ['roles'] },
      relations: ['stores', 'stores.store'],
    });

    if (!user) return null;

    const store_ids =
      user.stores?.map((userStore) => userStore.store?.id) || [];

    return {
      ...user,
      store_ids,
    };
  }

  async findByEmailOrMobile(email: string, phone_number: string) {
    const user = await this.userRepository.findOne({
      where: [{ email: email }, { phone_number: phone_number }],
      loadRelationIds: { relations: ['roles'] },
      relations: ['stores', 'stores.store'],
    });

    if (!user) return null;

    const store_ids =
      user.stores?.map((userStore) => userStore.store?.id) || [];

    return {
      ...user,
      store_ids,
    };
  }

  async profile(user: any) {
    const profile = await this.userRepository.findOne({
      where: { id: user.id },
      relations: ['roles', 'stores', 'stores.store'],
    });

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
