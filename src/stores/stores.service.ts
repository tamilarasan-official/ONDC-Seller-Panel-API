import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { CreateStoreDto, RegisterStoreDto } from './dto/create-store.dto';
import { UpdateStoreDto } from './dto/update-store.dto';
import { InjectRepository } from '@nestjs/typeorm';
import { Category } from 'src/category/entities/category.entity';
import {
  DataSource,
  EntityManager,
  In,
  QueryFailedError,
  Repository,
} from 'typeorm';
import { Store } from './entities/store.entity';
import { ResponseDto } from 'src/shared/response.dto';
import { StoreAddress } from './entities/store-address.entity';
import { StoreBankDetail } from './entities/store-bank-detail.entity';
import { StoreKYCDocument } from './entities/store-kyc-document.entity';
import { StoreTiming } from './entities/store-timing.entity';
import { StoreAvailableDay } from './entities/store-available-day.entity';
import { StoreHoliday } from './entities/store-holiday.entity';
import {
  DAYS,
  DELIVERY_TYPES,
  DELIVERY_CHARGE_TYPE,
  DELIVERY_CHARGE_ACQUIRED_BY,
  UserRole
} from 'src/config/constants';
import { StoreConfig } from './entities/store-config.entity';
import { StoreConfigPincode } from './entities/store-config-pincode.entity';
import path from 'path';
import { MailService } from 'src/shared/mail.service';
import { randomUUID } from 'crypto';
import { StoreDeliveryCharge } from './entities/store-delivery-charge.entity';
import { StoreDeliveryChargeType } from './entities/store-delivery-charge-type.entity';
import { UploadService } from 'src/shared/upload.service';
import { DtoFactory } from 'src/shared/mappers/factory.util';
import { UsersService } from 'src/users/users.service';
import { StorePaymentMethod } from './entities/store-payment-method.entity';
import { StoreConfigZone } from './entities/store-config-zone.entity';
import { StoreConfigZoneCity } from './entities/store-config-zone-city.entity';
import { Location } from '../locations/entities/location.entity';
import { FilterDto } from 'src/filters/dto/create-filter.dto';
import { StoreConfigProductTimings } from './entities/store-config-product-timing.entity';
import { User } from 'src/users/entities/user.entity';
import * as bcrypt from 'bcrypt';
import { Role } from 'src/roles/entities/role.entity';
import { UserStore } from 'src/users/entities/user-store.entity';
import { ProductCategory } from 'src/product-categories/entities/product-category.entity';

@Injectable()
export class StoresService {
  constructor(
    @InjectRepository(Store)
    private storeRepository: Repository<Store>,
    @InjectRepository(StoreAddress)
    private storeAddressRepository: Repository<StoreAddress>,
    @InjectRepository(StoreConfig)
    private storeConfigRepository: Repository<StoreConfig>,
    @InjectRepository(StoreBankDetail)
    private storeBankDetailRepository: Repository<StoreBankDetail>,
    @InjectRepository(StoreKYCDocument)
    private storeKYCDocumentRepository: Repository<StoreKYCDocument>,
    @InjectRepository(StoreTiming)
    private storeTimingRepository: Repository<StoreTiming>,
    @InjectRepository(StoreHoliday)
    private storeHolidayRepository: Repository<StoreHoliday>,
    @InjectRepository(StoreConfigPincode)
    private storeConfigPincodeRepository: Repository<StoreConfigPincode>,
    @InjectRepository(Category)
    private categoryRepository: Repository<Category>,
    private dataSource: DataSource,
    @InjectRepository(StoreAvailableDay)
    private storeAvailableDayRepository: Repository<StoreAvailableDay>,
    private readonly mailService: MailService,
    @InjectRepository(StoreDeliveryCharge)
    private storeDeliveryChargeRepository: Repository<StoreDeliveryCharge>,
    @InjectRepository(StoreDeliveryChargeType)
    private storeDeliveryChargeTypeRepository: Repository<StoreDeliveryChargeType>,
    private readonly uploadService: UploadService,
    private readonly userService: UsersService,
    @InjectRepository(StoreConfigZone)
    private storeConfigZoneRepository: Repository<StoreConfigZone>,
    @InjectRepository(StoreConfigZoneCity)
    private storeConfigZoneCityRepository: Repository<StoreConfigZoneCity>,
    @InjectRepository(Location)
    private locationRepository: Repository<Location>,
    @InjectRepository(StoreConfigProductTimings)
    private readonly storeConfigProductTimingsRepository: Repository<StoreConfigProductTimings>,
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    @InjectRepository(Role)
    private readonly roleRepository: Repository<Role>,
    @InjectRepository(UserStore)
    private readonly userStoreRepository: Repository<UserStore>,
    @InjectRepository(ProductCategory)
    private readonly productCategoryRepository: Repository<ProductCategory>,
  ) { }

  async create(
    createStoreDto: CreateStoreDto,
    files: Express.Multer.File[],
    user?: any,
    orgCode?: string,
  ) {
    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      let existingUser: User | null = null;
      if (createStoreDto.address) {
        existingUser = await queryRunner.manager
          .createQueryBuilder(User, 'user')
          .where('user.phone_number = :phone_number OR user.email = :email', {
            phone_number: createStoreDto.address.owner_phone_number,
            email: createStoreDto.address.owner_email,
          })
          .setLock('pessimistic_read')
          .getOne();

        // if (existingUser) {
        //   throw new BadRequestException(
        //     new ResponseDto(
        //       false,
        //       `Email or phone number already in use. Try logging in or using another.`,
        //       400,
        //     ),
        //   );
        // }
      }

      const { address, bankDetail, timing, deliveryType, config, ...restDto } =
        createStoreDto;

      const store = queryRunner.manager.create(Store, restDto);

      let isFoodStore = false;
      if (createStoreDto.categoryId) {
        const category = await this.categoryRepository.findOne({
          where: { id: createStoreDto.categoryId },
        });
        if (!category) {
          throw new BadRequestException(
            new ResponseDto(
              false,
              `Category ID ${createStoreDto.categoryId} does not exist`,
              400,
            ),
          );
        }
        store.category = category;
        if(category.name.toLowerCase() === 'f&b') {
          isFoodStore = true;
        }
      }

      if (!store.organization_code || store.organization_code.length === 0) {
        throw new BadRequestException(
          new ResponseDto(
            false,
            'Organization code required',
            400,
          ),
        );
      }

      if (orgCode !== store.organization_code) {
        throw new BadRequestException(
          new ResponseDto(
            false,
            'Organization code does not match with header information',
            400,
          ),
        );
      }

      // Save store first to get a valid ID
      store.created_by = user.id;
      await queryRunner.manager.save(store);

      // user creation and store mapping
      let plainPassword = 'existing password';
      if(!existingUser) {
        const { plain } = await this.createStoreUser(
          createStoreDto.address,
          store,
          queryRunner.manager,
        );
        plainPassword = plain;
      }

      if (createStoreDto.address) {
        const storeAddress = queryRunner.manager.create(StoreAddress, {
          ...createStoreDto.address,
          store,
        });
        await queryRunner.manager.save(storeAddress);
      }

      if (createStoreDto.bankDetail) {
        const storeBankDetail = queryRunner.manager.create(StoreBankDetail, {
          ...createStoreDto.bankDetail,
          store,
        });
        await queryRunner.manager.save(storeBankDetail);
      }

      if (createStoreDto.timing) {
        const storeTiming = queryRunner.manager.create(StoreTiming, {
          ...createStoreDto.timing,
          store,
        });
        await queryRunner.manager.save(storeTiming);

        // Handle available days
        if (
          createStoreDto.timing.available_days &&
          createStoreDto.timing.available_days.length > 0
        ) {
          const availableDays = createStoreDto.timing.available_days.map(
            (day) =>
              queryRunner.manager.create(StoreAvailableDay, {
                day: Number(day),
                store,
              }),
          );
          await queryRunner.manager.save(availableDays);
        }

        // Handle holidays
        if (
          createStoreDto.timing.holidays &&
          createStoreDto.timing.holidays.length > 0
        ) {
          const storeHolidays = createStoreDto.timing.holidays.map((holiday) =>
            queryRunner.manager.create(StoreHoliday, {
              date: new Date(holiday),
              store,
            }),
          );
          await queryRunner.manager.save(storeHolidays);
        }
      }

      // Handle payment method - Default COD is disabled and Online payment is enabled
      const paymentMethod = queryRunner.manager.create(StorePaymentMethod, {
        cod: false,
        online: true,
        store: store,
      });
      await queryRunner.manager.save(paymentMethod);

      if (createStoreDto.deliveryType) {
        const deliveryType = queryRunner.manager.create(
          StoreDeliveryChargeType,
          {
            delivery_charge_type_id:
              createStoreDto.deliveryType.delivery_charge_type_id,
            is_threshold: createStoreDto.deliveryType.is_threshold || false,
            threshold_amount: createStoreDto.deliveryType.threshold_amount || 0,
            store: store,
          },
        );

        await queryRunner.manager.save(deliveryType);

        // Handle delivery charges
        if (
          createStoreDto.deliveryType.deliveryCharges &&
          createStoreDto.deliveryType.deliveryCharges.length > 0
        ) {
          const deliveryCharges =
            createStoreDto.deliveryType.deliveryCharges.map((chargeDto) =>
              queryRunner.manager.create(StoreDeliveryCharge, {
                amount: chargeDto.amount,
                state: chargeDto.state,
                city: chargeDto.city,
                minimum: chargeDto.minimum,
                maximum: chargeDto.maximum,
                deliveryChargeType: deliveryType,
              }),
            );

          await queryRunner.manager.save(deliveryCharges);
        }

        store.deliveryType = deliveryType;
        await queryRunner.manager.save(store);
      }

      if (createStoreDto.config && typeof createStoreDto.config === 'object') {
        const {
          pincodes = [],
          zones = [],
          ...configFields
        } = createStoreDto.config || {};

        const storeConfig = queryRunner.manager.create(StoreConfig, {
          ...configFields,
          store,
        });

        if(isFoodStore) {
          storeConfig.order_preparation_time = 'PT10M';
          storeConfig.order_commission_percentage = 8;
          storeConfig.delivery_type = 1;
          storeConfig.delivery_charge_type = orgCode === 'tazty'? 2 : 1;
          storeConfig.delivery_charges_acquired_by = 1;
          storeConfig.delivery_tat = 'PT30M';
          storeConfig.delivery_radius = 5;
        }

        await queryRunner.manager.save(storeConfig);
      }

      if (files?.length) {
        const fileFields = ['logo'];
        for (const file of files) {
          if (fileFields.includes(file.fieldname)) {
            const filePath = await this.saveFile(file, store.id, 'logo');
            store.logo = filePath;
          }
        }
        await queryRunner.manager.save(store);
      }

      await queryRunner.commitTransaction();

      const createdStore = await this.findOne(store.id);

      if(existingUser) {
        const userStore = this.userStoreRepository.create({ user: existingUser, store: store });
        await this.userStoreRepository.save(userStore);
      } 
      
      if (existingUser && existingUser.id !== user.id && user.roles.includes(3)) {
        const userData = await this.userRepository.findOne({
          where: { id: user.id },
        });

        if (!userData) {
          return new ResponseDto(false, 'User not found', 404);
        }

        const userPermissions = await this.roleRepository.findOne({
          where: { id: user.roles[0].id },
        });
        console.log('userPermissions: ', );
        const storePermissions = (userPermissions?.permissions as any)?.stores?.create || false;
        console.log('storePermissions: ', storePermissions);
        
        if(storePermissions) {
          const userStore = this.userStoreRepository.create({ user: userData, store: store });
          await this.userStoreRepository.save(userStore);
        }
      }

      const baseUrl = `${process.env.FRONTEND_URL}`;
      setImmediate(() => {
        this.mailService
          .storeCreation(address.owner_email, {
            id: store.id,
            name: createStoreDto.name,
            city: createStoreDto.address.city,
            state: createStoreDto.address.state,
            logo: store.logo,
            email: createStoreDto.address.owner_email,
            category: store.category.name,
            created_at: store.created_at.toLocaleDateString('en-GB'),
            password: plainPassword,
            baseUrl: baseUrl,
          })
          .catch((err) => {
            console.error('Error sending store creation email:', err.message);
          });
      });

      return createdStore;
    } catch (error) {
      if (queryRunner.isTransactionActive) {
        await queryRunner.rollbackTransaction();
      }
      console.error('Transaction failed:', error);

      if (
        error instanceof QueryFailedError &&
        error.message.includes('duplicate key value violates unique constraint')
      ) {
        throw new BadRequestException(
          new ResponseDto(
            false,
            'A store with the same phone number already exists.',
            400,
          ),
        );
      }

      throw new BadRequestException(
        new ResponseDto(
          false,
          error.message || 'Store creation failed. Please try again later.',
          400,
        ),
      );
    } finally {
      await queryRunner.release();
    }
  }

  async createStoreUser(address: any, store: Store, manager: EntityManager) {
    const plainPassword = this.userService.generateSecurePassword(6);
    const hashedPassword = await bcrypt.hash(plainPassword, 10);

    const createUser = manager.create(User, {
      name: address.owner_name,
      email: address.owner_email,
      phone_number: address.owner_phone_number,
      password: hashedPassword,
      status: 'active',
    });
    await manager.save(createUser);

    const role = await manager.findOne(Role, { where: { id: 3 } });
    if (!role) {
      throw new ResponseDto(false, 'Role not found', 404);
    }

    createUser.roles = [role];
    await manager.save(createUser);

    const userStore = manager.create(UserStore, {
      user: createUser,
      store: store,
    });
    await manager.save(userStore);

    return {
      user: createUser,
      plain: plainPassword,
    };
  }

  async registration(
    createStoreDto: RegisterStoreDto,
    files: Express.Multer.File[],
    orgCode?: string,
  ) {
    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {

      if (!orgCode || orgCode.length === 0) {
        console.log('orgCode.length: ', orgCode?.length);
        console.log('orgCode: ', orgCode);
        throw new BadRequestException(
          new ResponseDto(
            false,
            'Missing Header - Organization code required',
            401,
          ),
        );
      }

      const {
        address,
        bankDetail,
        timing,
        deliveryType,
        config,
        user_id,
        ...restDto
      } = createStoreDto;
      const store = queryRunner.manager.create(Store, restDto);

      let isFoodStore = false;
      if (createStoreDto.categoryId) {
        const category = await this.categoryRepository.findOne({
          where: { id: createStoreDto.categoryId },
        });
        if (!category) {
          throw new BadRequestException(
            new ResponseDto(
              false,
              `Category ID ${createStoreDto.categoryId} does not exist`,
              400,
            ),
          );
        }
        store.category = category;
        if(category.name.toLowerCase() === 'f&b') {
          isFoodStore = true;
        }
      }

      store.display_name = createStoreDto.name;
      store.organization_code = orgCode || 'valar';

      store.created_by = user_id;
      await queryRunner.manager.save(store);

      if (createStoreDto.address) {
        const storeAddress = queryRunner.manager.create(StoreAddress, {
          ...createStoreDto.address,
          store,
        });
        await queryRunner.manager.save(storeAddress);
      }

      if (createStoreDto.bankDetail) {
        const storeBankDetail = queryRunner.manager.create(StoreBankDetail, {
          ...createStoreDto.bankDetail,
          store,
        });
        await queryRunner.manager.save(storeBankDetail);
      }

      if (createStoreDto.timing) {
        const storeTiming = queryRunner.manager.create(StoreTiming, {
          ...createStoreDto.timing,
          store,
        });
        await queryRunner.manager.save(storeTiming);

        // Handle available days
        if (
          createStoreDto.timing.available_days &&
          createStoreDto.timing.available_days.length > 0
        ) {
          const availableDays = createStoreDto.timing.available_days.map(
            (day) =>
              queryRunner.manager.create(StoreAvailableDay, {
                day: Number(day),
                store,
              }),
          );
          await queryRunner.manager.save(availableDays);
        }

        // Handle holidays
        if (
          createStoreDto.timing.holidays &&
          createStoreDto.timing.holidays.length > 0
        ) {
          const storeHolidays = createStoreDto.timing.holidays.map((holiday) =>
            queryRunner.manager.create(StoreHoliday, {
              date: new Date(holiday),
              store,
            }),
          );
          await queryRunner.manager.save(storeHolidays);
        }
      }

      // Handle payment method - Default COD is disabled and Online payment is enabled
      const paymentMethod = queryRunner.manager.create(StorePaymentMethod, {
        cod: false,
        online: true,
        store: store,
      });
      await queryRunner.manager.save(paymentMethod);

      if (createStoreDto.deliveryType) {
        const deliveryType = queryRunner.manager.create(
          StoreDeliveryChargeType,
          {
            delivery_charge_type_id:
              createStoreDto.deliveryType.delivery_charge_type_id,
            is_threshold: createStoreDto.deliveryType.is_threshold || false,
            threshold_amount: createStoreDto.deliveryType.threshold_amount || 0,
            store: store,
          },
        );

        await queryRunner.manager.save(deliveryType);

        // Handle delivery charges
        if (
          createStoreDto.deliveryType.deliveryCharges &&
          createStoreDto.deliveryType.deliveryCharges.length > 0
        ) {
          const deliveryCharges =
            createStoreDto.deliveryType.deliveryCharges.map((chargeDto) =>
              queryRunner.manager.create(StoreDeliveryCharge, {
                amount: chargeDto.amount,
                state: chargeDto.state,
                city: chargeDto.city,
                minimum: chargeDto.minimum,
                maximum: chargeDto.maximum,
                deliveryChargeType: deliveryType,
              }),
            );

          await queryRunner.manager.save(deliveryCharges);
        }

        store.deliveryType = deliveryType;
        await queryRunner.manager.save(store);
      }

      if (createStoreDto.config && typeof createStoreDto.config === 'object') {
        const {
          pincodes = [],
          zones = [],
          ...configFields
        } = createStoreDto.config || {};

        if(isFoodStore) {
          configFields.order_preparation_time = 'PT10M';
          configFields.order_commission_percentage = 8;

          configFields.delivery_type = 1;
          configFields.delivery_charge_type = orgCode === 'tazty'? 2 : 1;
          configFields.delivery_charges_acquired_by = 1;
          configFields.delivery_tat = 'PT30M';
          configFields.delivery_radius = 5;
        }

        const storeConfig = queryRunner.manager.create(StoreConfig, {
          ...configFields,
          store,
        });

        await queryRunner.manager.save(storeConfig);
      }

      if (files?.length) {
        const fileFields = ['logo'];
        const kycDocumentFields = [
          'pan_card',
          'aadhar_card',
          'address_proof',
          'cancelled_cheque',
          'owner_pan_card',
          'store_front_image',
        ];
        const allowedMimeTypes = ['image/jpeg', 'image/png', 'application/pdf'];
        const maxFileSize = 2 * 1024 * 1024;

        const kycDocument =
          store.kycDocument ||
          this.storeKYCDocumentRepository.create({ store });

        for (const file of files) {
          if (fileFields.includes(file.fieldname)) {
            const filePath = await this.saveFile(file, store.id, 'logo');
            store.logo = filePath;
          } else if (file.fieldname.startsWith('kycDocument[')) {
            if (
              !allowedMimeTypes.includes(file.mimetype) ||
              file.size > maxFileSize
            ) {
              throw new BadRequestException(
                new ResponseDto(
                  false,
                  'Attached files must be jpg, png, or pdf under 2MB.',
                  400,
                ),
              );
            }

            const match = file.fieldname.match(/kycDocument\[(.+?)\]/);
            if (match && kycDocumentFields.includes(match[1])) {
              kycDocument[match[1]] = await this.saveFile(
                file,
                store.id,
                'kyc-documents',
              );
            }
          }
        }
        if (!store.kycDocument) {
          store.kycDocument = kycDocument;
        }

        await this.storeKYCDocumentRepository.save(kycDocument);
        await queryRunner.manager.save(store);
      }

      await queryRunner.commitTransaction();

      const createdStore = await this.findOne(store.id);

      const plainPassword = Math.random().toString(36).slice(-8);
      const hashedPassword = await bcrypt.hash(plainPassword, 10);

      const userData = {
        password: hashedPassword,
        stores: [store.id],
        status: 'active'
      };

      await this.userService.update(createStoreDto.user_id, userData);
      const user: any = await this.userService.findOne(createStoreDto.user_id, orgCode);

      const baseUrl = `${process.env.FRONTEND_URL}`;

      setImmediate(() => {
        this.mailService
          .storeCreation(user.data.email, {
            id: store.id,
            name: createStoreDto.name,
            city: createStoreDto.address.city,
            state: createStoreDto.address.state,
            logo: store.logo,
            email: user.data.email,
            category: store.category.name,
            created_at: store.created_at.toLocaleDateString('en-GB'),
            password: plainPassword,
            baseUrl: baseUrl,
          })
          .catch((err) => {
            console.error('Error sending store creation email:', err.message);
          });
      });

      return createdStore;
    } catch (error) {
      if (queryRunner.isTransactionActive) {
        await queryRunner.rollbackTransaction();
      }
      console.error('Transaction failed:', error);

      if (
        error instanceof QueryFailedError &&
        error.message.includes('duplicate key value violates unique constraint')
      ) {
        throw new BadRequestException(
          new ResponseDto(
            false,
            'A store with the same phone number already exists.',
            400,
          ),
        );
      }

      throw new BadRequestException(
        new ResponseDto(
          false,
          error.message || 'Store creation failed. Please try again later.',
          400,
        ),
      );
    } finally {
      await queryRunner.release();
    }
  }

  async findAll(
    page: number = 1,
    limit: number = 10,
    filters?: FilterDto,
    group?: string,
    user?: any,
    orgCode?: string,
  ): Promise<ResponseDto<any>> {
    const queryBuilder = this.storeRepository.createQueryBuilder('store');

    if (group === 'all') {
      queryBuilder.select(['store.id', 'store.name']);
    } else {
      queryBuilder
        .leftJoinAndSelect('store.category', 'category')
        .leftJoinAndSelect('store.address', 'address');
    }
    if (
      user &&
      user.roles?.some((r: number) => r === 3 || r === 4) &&
      user.stores?.length
    ) {
      queryBuilder.where('store.id IN (:...storeIds)', {
        storeIds: user.stores,
      });
    }

    if (orgCode) {
      queryBuilder.andWhere('store.organization_code = :orgCode', {
        orgCode,
      });
    }

    if (filters?.status?.length) {
      queryBuilder.andWhere('store.status IN (:...status)', {
        status: filters.status,
      });
    }

    if (filters?.category_id?.length) {
      queryBuilder.andWhere('category.id IN (:...category_id)', {
        category_id: filters.category_id,
      });
    }

    if (filters?.from_date && filters?.to_date) {
      queryBuilder.andWhere(
        'store.created_at BETWEEN :from_date AND :to_date',
        {
          from_date: filters.from_date,
          to_date: filters.to_date,
        },
      );
    }

    if (filters?.search) {
      const search = `%${filters.search.toLowerCase()}%`;
      queryBuilder.andWhere(
        `(LOWER(store.name) LIKE :search OR 
      LOWER(store.status::text) LIKE :search OR 
      LOWER(category.name) LIKE :search OR 
      LOWER(address.city) LIKE :search)`,
        { search },
      );
    }

    queryBuilder.orderBy('store.id', 'DESC');

    const total = await queryBuilder.getCount();

    if (!group || group !== 'all') {
      queryBuilder.skip((page - 1) * limit).take(limit);
    }

    const results: Store[] = await queryBuilder.getMany();

    if (!results.length) {
      return new ResponseDto(true, 'No stores found', 200, []);
    }

    const storeList = group
      ? DtoFactory.storeBasicDtoArray(results)
      : DtoFactory.storeListDtoArray(results);

    return new ResponseDto(true, 'Stores retrieved successfully', 200, {
      stores: storeList,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    });
  }

  async findOne(id: number, orgCode?: string): Promise<ResponseDto<any>> {
    const store = await this.storeRepository.createQueryBuilder('store').
    leftJoinAndSelect('store.address', 'address').
    leftJoinAndSelect('store.bankDetail', 'bankDetail').
    leftJoinAndSelect('store.availableDays', 'availableDays').
    leftJoinAndSelect('store.kycDocument', 'kycDocument').
    leftJoinAndSelect('store.holidays', 'holidays').
    leftJoinAndSelect('store.timing', 'timing').
    leftJoinAndSelect('store.deliveryType', 'deliveryType').
    leftJoinAndSelect('deliveryType.deliveryCharges', 'deliveryCharges').
    leftJoinAndSelect('store.config', 'config').
    leftJoinAndSelect('store.category', 'category').
    where('store.id = :id', { id }).getOne();

    // const store = await this.storeRepository.findOne({
    //   where: { id },
    //   relations: [
    //     'address',
    //     'bankDetail',
    //     'availableDays',
    //     'kycDocument',
    //     'holidays',
    //     'timing',
    //     'deliveryType',
    //     'deliveryType.deliveryCharges',
    //     'config',
    //     'category',
    //   ],
    // });

    if (!store) {
      throw new NotFoundException(
        new ResponseDto(false, `Store with ID ${id} not found`, 404),
      );
    }

    if (orgCode) {
      store.organization_code = orgCode;
    }

    if (store.config?.id) {
      const config = await this.storeConfigRepository.findOne({
        where: { id: store.config.id },
        relations: ['pincodes', 'zones', 'productTimings', 'zones.cities'],
      }) as StoreConfig;
      store.config = config;
    }

    // if (store.category?.id) {
    //   const category = await this.categoryRepository.findOne({
    //     where: { id: store.category.id },
    //     relations: [
    //       'productCategories',
    //       'attributes',
    //       'attributes.attribute',
    //       'attributes.attribute.variants',
    //     ],
    //   });

    //   if (category?.productCategories?.length) {
    //     for (const productCategory of category.productCategories) {
    //       const detailedCategory = await this.productCategoryRepository.findOne(
    //         {
    //           where: { id: productCategory.id },
    //           relations: [
    //             'attributes',
    //             'attributes.attribute',
    //             'attributes.attribute.variants',
    //           ],
    //         },
    //       );

    //       Object.assign(productCategory, detailedCategory);
    //     }
    //   }

    //   if (category) {
    //     store.category = category;
    //   }
    // }

    store.availableDays = store.availableDays.map((availableDay) => ({
      ...availableDay,
      dayName: DAYS.find((day) => day.id === availableDay.day)?.name,
    }));

    const { products, orders, ...storeDetails } = store;

    return new ResponseDto(
      true,
      'Store retrieved successfully',
      200,
      storeDetails,
    );
  }

  async updateStore(
    storeId: number,
    updateStoreDto: UpdateStoreDto,
    files: Express.Multer.File[],
    user?: any,
    orgCode?: string,
  ) {
    try {
      const store = await this.storeRepository.findOne({
        where: { id: storeId },
        relations: [
          // 'category',
          'address',
          'config',
          'bankDetail',
          'timing',
          'kycDocument',
          'availableDays',
          'holidays',
          'config.pincodes',
          'deliveryType',
          'config.zones',
          'config.zones.cities',
        ],
      });

      if (!store) {
        throw new BadRequestException(
          new ResponseDto(false, `Store with ID ${storeId} not found`, 404),
        );
      }

      if (store.organization_code !== orgCode) {
        throw new BadRequestException(
          new ResponseDto(false, 'Organization code does not match with header information', 400),
        );
      }

      store.updated_by = user.id;

      // Update category if provided
      if (updateStoreDto.categoryId) {
        const category = await this.categoryRepository.findOne({
          where: { id: updateStoreDto.categoryId },
        });

        if (!category) {
          throw new BadRequestException(
            new ResponseDto(
              false,
              `Category ID ${updateStoreDto.categoryId} does not exist`,
              400,
            ),
          );
        }
        store.category = category;
      }

      // Extract nested properties and update store
      const {
        config,
        timing,
        deliveryType,
        logo,
        categoryId,
        address,
        bankDetail,
        kycDocument,
        ...filteredUpdateDto
      } = updateStoreDto;
      Object.assign(store, filteredUpdateDto);
      await this.storeRepository.save(store);

      // Update Address
      if (updateStoreDto.address) {
        if (!store.address) {
          store.address = this.storeAddressRepository.create({
            ...updateStoreDto.address,
            store,
          });
        } else {
          Object.assign(store.address, updateStoreDto.address);
        }
        await this.storeAddressRepository.save(store.address);
      }

      // Update Config
      if (updateStoreDto.config) {
        const storeConfig =
          store.config || this.storeConfigRepository.create({ store });
        Object.assign(storeConfig, updateStoreDto.config);

        await this.storeConfigRepository.save(storeConfig);

        // Handle pincodes update
        if (updateStoreDto.config.pincodes) {
          await this.storeConfigPincodeRepository.delete({
            config: { id: storeConfig.id },
          });
          const pincodes = updateStoreDto.config.pincodes.map((pincode) =>
            this.storeConfigPincodeRepository.create({
              config: storeConfig,
              pincode,
            }),
          );
          await this.storeConfigPincodeRepository.save(pincodes);
        }

        // Handle zones update
        if (updateStoreDto.config.zones) {
          const existingZones = await this.storeConfigZoneRepository.find({
            where: { config: { id: storeConfig.id } },
            relations: ['cities'],
          });

          for (const zone of existingZones) {
            if (zone.cities && zone.cities.length > 0) {
              await this.storeConfigZoneCityRepository.delete({
                zone: { id: zone.id },
              });
            }
          }

          await this.storeConfigZoneRepository.delete({
            config: { id: storeConfig.id },
          });

          const zones = await Promise.all(
            updateStoreDto.config.zones.map(async (zone) => {
              const zoneEntity = this.storeConfigZoneRepository.create({
                config: storeConfig,
                state: zone.state,
              });

              if (zone.cities && zone.cities.length > 0) {
                zoneEntity.cities = await Promise.all(
                  zone.cities.map(async (city) => {
                    let pincodes = city.pincodes || [];

                    if (!pincodes || pincodes.length === 0) {
                      const locations = await this.locationRepository.find({
                        where: {
                          state: zone.state.toUpperCase(),
                          city: city.name.toUpperCase(),
                        },
                        select: ['pincode'],
                      });
                      pincodes = [
                        ...new Set(locations.map((loc) => loc.pincode)),
                      ];
                    }

                    return this.storeConfigZoneCityRepository.create({
                      name: city.name,
                      pincodes,
                      charge_mode: city.charge_mode || 'FREE',
                      fixed_charge: city.fixed_charge || 0,
                    });
                  }),
                );
              }
              return zoneEntity;
            }),
          );
          await this.storeConfigZoneRepository.save(zones);
        }

        //Handle product timings
        if (updateStoreDto.config.product_timings) {
          const incomingTimings = updateStoreDto.config.product_timings || [];

          const existingTimings =
            await this.storeConfigProductTimingsRepository.find({
              where: { config: { id: storeConfig.id } },
            });

          const existingTimingIds = existingTimings.map((t) => t.id);
          const incomingTimingIds = incomingTimings
            .filter((t) => t.id !== undefined)
            .map((t) => Number(t.id));

          const timingsToDelete = existingTimingIds.filter(
            (id) => !incomingTimingIds.includes(id),
          );

          if (timingsToDelete.length > 0) {
            await this.storeConfigProductTimingsRepository.delete(
              timingsToDelete,
            );
          }

          await Promise.all(
            incomingTimings.map(async (timingDto) => {
              let timing;

              if (timingDto.id) {
                timing = await this.storeConfigProductTimingsRepository.findOne(
                  {
                    where: { id: timingDto.id },
                  },
                );

                if (!timing) {
                  throw new BadRequestException(
                    new ResponseDto(
                      false,
                      `Product timing with ID ${timingDto.id} not found`,
                      404,
                    ),
                  );
                }

                Object.assign(timing, timingDto);
              } else {
                timing = this.storeConfigProductTimingsRepository.create({
                  ...timingDto,
                  config: storeConfig,
                });
              }

              return await this.storeConfigProductTimingsRepository.save(
                timing,
              );
            }),
          );
        }
      }

      // Update Store Timing
      if (updateStoreDto.timing) {
        const storeTiming =
          store.timing || this.storeTimingRepository.create({ store });
        Object.assign(storeTiming, updateStoreDto.timing);
        await this.storeTimingRepository.save(storeTiming);

        // Update available days
        if (updateStoreDto.timing.available_days) {
          await this.storeAvailableDayRepository.delete({
            store: { id: store.id },
          });
          const availableDays = updateStoreDto.timing.available_days.map(
            (day) =>
              this.storeAvailableDayRepository.create({
                day: Number(day),
                store,
              }),
          );
          await this.storeAvailableDayRepository.save(availableDays);
        }

        // Update holidays
        if (updateStoreDto.timing.holidays) {
          await this.storeHolidayRepository.delete({ store: { id: store.id } });
          const storeHolidays = updateStoreDto.timing.holidays.map((holiday) =>
            this.storeHolidayRepository.create({
              date: new Date(holiday),
              store,
            }),
          );
          await this.storeHolidayRepository.save(storeHolidays);
        }
      }

      // Update Delivery Type
      if (updateStoreDto.deliveryType) {
        let deliveryType = store.deliveryType;

        if (!deliveryType) {
          // create delivery charge type
          deliveryType = this.storeDeliveryChargeTypeRepository.create({
            delivery_charge_type_id:
              updateStoreDto.deliveryType.delivery_charge_type_id,
            is_threshold: updateStoreDto.deliveryType.is_threshold,
            threshold_amount: updateStoreDto.deliveryType.threshold_amount,
            store: store,
          });
        } else {
          // update delivery charge type if exist
          deliveryType.delivery_charge_type_id =
            updateStoreDto.deliveryType.delivery_charge_type_id;
          deliveryType.is_threshold =
            updateStoreDto.deliveryType.is_threshold ?? false;
          deliveryType.threshold_amount =
            updateStoreDto.deliveryType.threshold_amount ?? 0;
        }

        await this.storeDeliveryChargeTypeRepository.save(deliveryType);

        if (
          updateStoreDto.deliveryType.deliveryCharges &&
          updateStoreDto.deliveryType.deliveryCharges.length > 0
        ) {
          // remove existing delivery charges
          await this.storeDeliveryChargeRepository.delete({
            deliveryChargeType: deliveryType,
          });

          // create new delivery charges
          const deliveryCharges =
            updateStoreDto.deliveryType.deliveryCharges.map((chargeDto) =>
              this.storeDeliveryChargeRepository.create({
                ...chargeDto,
                deliveryChargeType: deliveryType,
              }),
            );

          await this.storeDeliveryChargeRepository.save(deliveryCharges);
        }

        store.deliveryType = deliveryType;
        await this.storeRepository.save(store);
      }

      // Update Bank Details
      if (updateStoreDto.bankDetail) {
        const bankDetail =
          store.bankDetail || this.storeBankDetailRepository.create({ store });
        Object.assign(bankDetail, updateStoreDto.bankDetail);
        await this.storeBankDetailRepository.save(bankDetail);
      }

      // Handle File Uploads
      if (files?.length) {
        const fileFields = ['logo'];
        const kycDocumentFields = [
          'pan_card',
          'aadhar_card',
          'address_proof',
          'cancelled_cheque',
          'owner_pan_card',
          'store_front_image',
        ];
        const allowedMimeTypes = ['image/jpeg', 'image/png', 'application/pdf'];
        const maxFileSize = 2 * 1024 * 1024;

        const kycDocument =
          store.kycDocument ||
          this.storeKYCDocumentRepository.create({ store });

        for (const file of files) {
          if (fileFields.includes(file.fieldname)) {
            store.logo = await this.saveFile(file, store.id, 'logo');
          } else if (file.fieldname.startsWith('kycDocument[')) {
            if (
              !allowedMimeTypes.includes(file.mimetype) ||
              file.size > maxFileSize
            ) {
              throw new BadRequestException(
                new ResponseDto(
                  false,
                  'Attached files must be jpg, png, or pdf under 2MB.',
                  400,
                ),
              );
            }

            const match = file.fieldname.match(/kycDocument\[(.+?)\]/);
            if (match && kycDocumentFields.includes(match[1])) {
              kycDocument[match[1]] = await this.saveFile(
                file,
                store.id,
                'kyc-documents',
              );
            }
          }
        }

        if (!store.kycDocument) {
          store.kycDocument = kycDocument;
        }

        await this.storeKYCDocumentRepository.save(kycDocument);
        await this.storeRepository.save(store);
      }

      // return this.findOne(store.id);
      return await this.storeRepository.findOne({
        where: { id:store.id },
        relations: [
          'address',
          'bankDetail',
          'availableDays',
          'kycDocument',
          'holidays',
          'timing',
          'deliveryType',
          'deliveryType.deliveryCharges',
          'config',
          // 'category',
        ],
      });
    } catch (error) {
      console.error('Store update failed:', error);
      throw new BadRequestException(error.message || 'Store update failed.');
    }
  }

  private async saveFile(
    file: Express.Multer.File,
    storeId: number,
    subPath: string,
  ): Promise<string> {
    const folder = `stores/${storeId}/${subPath}`;
    const fileExt = path.extname(file.originalname);
    const uniqueId = randomUUID();
    const fileName = `${Date.now()}-${uniqueId}${fileExt}`;
    const s3Key = `${folder}/${fileName}`;

    return this.uploadService.uploadFile(file.buffer, file.mimetype, s3Key);
  }

  async deleteImage(id: number): Promise<ResponseDto<any>> {
    const store = await this.storeRepository.findOne({
      where: { id },
    });

    if (!store) {
      throw new NotFoundException(
        new ResponseDto(false, `Store with ID ${id} not found`, 404),
      );
    }

    store.logo = '';
    await this.storeRepository.save(store);

    return new ResponseDto(true, 'Image deleted successfully', 200);
  }

  async getOwnerPhoneNumbersList(){
    const store_address = await this.storeAddressRepository
    .createQueryBuilder('store_address')
    .where('store_address.owner_phone_number IS NOT NULL')
    .getMany();
    const phone_numbers = store_address
      .map((address) => address.owner_phone_number)
      .filter(phone => phone && phone.trim() !== ''); // Filter out null/empty phone numbers
    
    if(phone_numbers.length === 0) {
      return new ResponseDto(false, 'No valid phone numbers found', 400);
    }else{
      return new ResponseDto(false, 'phone numbers found', 200, phone_numbers);
    }
  }
}
