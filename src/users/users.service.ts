import { Inject, Injectable } from '@nestjs/common';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { InjectRepository } from '@nestjs/typeorm';
import { User } from './entities/user.entity';
import { Repository } from 'typeorm';
import * as bcrypt from 'bcrypt';
import { ResponseDto } from 'src/shared/response.dto';
import { UserStore } from './entities/user-store.entity';
import { Role } from 'src/roles/entities/role.entity';
import { Store } from 'src/stores/entities/store.entity';
import { DtoFactory } from 'src/shared/mappers/factory.util';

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
  ) {}

  async create(createUserDto: CreateUserDto) {
    // const plainPassword = Math.random().toString(36).slice(-8);
    const plainPassword = 'Store@Valar2025'
    const hashedPassword = await bcrypt.hash(plainPassword, 10);

    const user = this.userRepository.create({
      name: createUserDto.name,
      email: createUserDto.email,
      phone_number: createUserDto.phone_number,
      password: hashedPassword,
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

    return new ResponseDto(true, 'User created successfully', 201, {
      plain: plainPassword,
    });
  }

  async findAll(page: number = 1, limit: number = 10) {
    const [results, total] = await this.userRepository.findAndCount({
      skip: (page - 1) * limit,
      take: limit,
      order: {
        id: 'DESC',
      },
      relations: ['roles', 'stores', 'stores.store']
    });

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
      relations: ['roles', 'stores', 'stores.store']
    });
    if (!user) {
      return new ResponseDto(false, 'User not found', 404);
    }

    const result = DtoFactory.userDto(user);

    return new ResponseDto(true, 'User retrieved successfully', 200, result);
  }

  update(id: number, updateUserDto: UpdateUserDto) {
    return `This action updates a #${id} user`;
  }

  remove(id: number) {
    return `This action removes a #${id} user`;
  }

  async findByEmail(email: string) {
    const user = await this.userRepository.findOne({
      where: { email },
      loadRelationIds: { relations: ['roles'] },
      relations: ['stores', 'stores.store']
    });

    if(!user) return null;

    const store_ids = user.stores?.map((userStore) => userStore.store?.id) || [];

    return {
      ...user,
      store_ids
    };
  }

  async profile(user: any) {

    const profile = await this.userRepository.findOne({
      where: {id: user.id},
      relations: ['roles', 'stores', 'stores.store']
    });

    if (!profile) {
      return new ResponseDto(false, 'User not found', 404);
    }

    const result = DtoFactory.userDto(profile);

    return new ResponseDto(true, 'Profile fetched successfully', 200, result);
  }
}
