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
import { isURL } from 'class-validator';
import { StoreStateService } from './store-state.service';
import { Review } from 'src/reviews/entities/review.entity';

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
    private readonly storeStateService: StoreStateService,
    @InjectRepository(Review)
    private readonly reviewRepository: Repository<Review>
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
      if (createStoreDto.owner_phone_number && createStoreDto.owner_email) {
        existingUser = await queryRunner.manager
          .createQueryBuilder(User, 'user')
          .where('user.phone_number = :phone_number OR user.email = :email', {
            phone_number: createStoreDto.owner_phone_number,
            email: createStoreDto.owner_email,
          })
          .setLock('pessimistic_read')
          .getOne();
      } else {
        throw new BadRequestException(
          new ResponseDto(
            false,
            'Owner phone number and email are required',
            400,
          ),
        );
      }

      const { addresses, bankDetail, timing, deliveryType, config, ...restDto } =
        createStoreDto;

      // Validate addresses array
      if (!addresses || addresses.length === 0) {
        throw new BadRequestException(
          new ResponseDto(
            false,
            'At least one address is required',
            400,
          ),
        );
      }

      // Check if attempting multi-store without proper location_type
      if (addresses.length > 1 && createStoreDto.location_type !== 'multi') {
        throw new BadRequestException(
          new ResponseDto(
            false,
            'Multiple addresses require location_type to be set to "multi"',
            400,
          ),
        );
      }

      // Check if main store location exists and move it to first position if needed
      let storeAddresses = addresses;
      const mainStoreIndex = storeAddresses.findIndex(addr => addr.address_type === 'main');
      if (mainStoreIndex > 0) {
        // Move main store to first position
        const mainStoreAddress = storeAddresses[mainStoreIndex];
        storeAddresses = [mainStoreAddress, ...storeAddresses.filter((_, idx) => idx !== mainStoreIndex)];
      } else if (mainStoreIndex === -1 && storeAddresses.length > 1) {
        // If no main store is specified, first one becomes main
        storeAddresses[0].address_type = 'main';
        storeAddresses.slice(1).forEach(addr => {
          if (!addr.address_type) addr.address_type = 'branch';
        });
      }

      // Pre-fetch category to avoid N queries in loop
      let category: Category | null = null;
      let isFoodStore = false;
      let isGroceryStore = false;
      if (createStoreDto.categoryId) {
        category = await this.categoryRepository.findOne({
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
        if (category.name.toLowerCase() === 'f&b') {
          isFoodStore = true;
        }
        if (category.name.toLowerCase() === 'grocery') {
          isGroceryStore = true;
        }
      }

      const createdStores: Store[] = [];
      let plainPassword = 'existing password';
      let storeBankDetail: StoreBankDetail | null = null;
      let mainStoreId: number | null = null;
      let adminStoreUser: User | null = null;
      for (const [index, address] of storeAddresses.entries()) {

        const address_type = address.address_type || (index === 0 ? 'main' : 'branch');

        restDto.store_role = address_type;
        restDto.store_tags = createStoreDto.store_tags || [];
        const store = queryRunner.manager.create(Store, restDto);

        // Use pre-fetched category
        if (category) {
          store.category = category;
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

        // Set display_name from address if provided, otherwise use name as fallback
        if (address.display_name) {
          store.display_name = address.display_name;
        } else if (!store.display_name) {
          store.display_name = createStoreDto.name;
        }

        // Set fssai_no from address if provided
        if (address.fssai_no) {
          store.fssai_no = address.fssai_no;
        }

        // Save store first to get a valid ID
        store.created_by = user.id;
        await queryRunner.manager.save(store);

        // Track main store ID and set parent_store_id for branch stores
        if (address_type === 'main' && index === 0) {
          mainStoreId = store.id;
        } else if (address_type === 'branch' && index > 0 && mainStoreId) {
          store.parent_store_id = mainStoreId;
          await queryRunner.manager.save(store);
        }

        if (address) {
          const storeAddress = queryRunner.manager.create(StoreAddress, {
            ...address,
            store,
          });
          await queryRunner.manager.save(storeAddress);
        }

        // bank detail creation
        if (createStoreDto.bankDetail && index === 0) {
          storeBankDetail = queryRunner.manager.create(StoreBankDetail, {
            ...createStoreDto.bankDetail,
          });
          await queryRunner.manager.save(storeBankDetail);
          store.bankDetail = storeBankDetail;
          await queryRunner.manager.save(store);
        } else if (storeBankDetail) {
          // Assign the existing bank detail to this store
          store.bankDetail = storeBankDetail;
          await queryRunner.manager.save(store);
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
        else {
          const timings: any = {};
          const available_days = [1, 2, 3, 4, 5, 6, 7];
          if (isFoodStore) {
            timings.opening_time = '07:00';
            timings.closing_time = '22:00';
          } else {
            timings.opening_time = '06:00';
            timings.closing_time = '23:00';
          }

          const storeTiming = queryRunner.manager.create(StoreTiming, {
            ...timings,
            store,
          });
          await queryRunner.manager.save(storeTiming);

          // Handle available days
          if (
            available_days &&
            available_days.length > 0
          ) {
            const availableDays = available_days.map(
              (day) =>
                queryRunner.manager.create(StoreAvailableDay, {
                  day: Number(day),
                  store,
                }),
            );
            await queryRunner.manager.save(availableDays);
          }

          store.timing = storeTiming;
          await queryRunner.manager.save(store);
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

          if (isFoodStore) {
            if (isFoodStore) {
              storeConfig.order_preparation_time = 'PT10M';
            } else {
              storeConfig.order_preparation_time = 'PT1H';
            }
            if (orgCode === 'tazty') {
              storeConfig.order_commission_percentage = 8;
            } else {
              storeConfig.order_commission_percentage = 5;
            }
            storeConfig.delivery_type = 1;
            storeConfig.delivery_charge_type = orgCode === 'tazty' ? 2 : 1;
            storeConfig.delivery_charges_acquired_by = 1;
            if (isFoodStore) {
              storeConfig.delivery_tat = 'PT30M';
            } else {
              storeConfig.delivery_tat = 'PT24H';
            }
            storeConfig.delivery_radius = 5;
          }

          await queryRunner.manager.save(storeConfig);

          // Link config to store
          store.config = storeConfig;
          await queryRunner.manager.save(store);
        }
        else {
          const config: any = {};
          if (isFoodStore || isGroceryStore) {
            config.is_ondc_enabled = false;
            config.is_auto_invoice = false;
            config.is_gst_inclusive = isFoodStore ? false : true;
            config.is_stock_check = isFoodStore ? false : true;
            config.is_pickup_available = false;
            config.minimum_purchase_amount = 100;

            if (isFoodStore) {
              config.order_preparation_time = 'PT10M';
            } else {
              config.order_preparation_time = 'PT1H';
            }
            if (orgCode === 'tazty') {
              config.order_commission_percentage = 8;
            } else {
              config.order_commission_percentage = 5;
            }
            config.delivery_type = 1;
            config.delivery_charge_type = orgCode === 'tazty' ? 2 : 1;
            config.delivery_charges_acquired_by = 1;
            if (isFoodStore) {
              config.delivery_tat = 'PT30M';
            } else {
              config.delivery_tat = 'PT24H';
            }
            config.delivery_radius = 5;
          } else {
            config.is_ondc_enabled = false;
            config.is_auto_invoice = false;
            config.is_gst_inclusive = true;
            config.is_stock_check = true;
            config.is_pickup_available = false;
            config.minimum_purchase_amount = 100;

            config.order_preparation_time = 'PT24H';
            if (orgCode === 'tazty') {
              config.order_commission_percentage = 8;
            } else {
              config.order_commission_percentage = 5;
            }
            config.delivery_type = 1;
            config.delivery_charge_type = orgCode === 'tazty' ? 2 : 1;
            config.delivery_charges_acquired_by = 1;
            if (isFoodStore) {
              config.delivery_tat = 'PT30M';
            } else {
              config.delivery_tat = 'PT24H';
            }
            config.delivery_radius = 5;
          }

          const storeConfig = queryRunner.manager.create(StoreConfig, {
            ...config,
            store,
          });
          await queryRunner.manager.save(storeConfig);

          // Link config to store
          store.config = storeConfig;
          await queryRunner.manager.save(store);
        }

        // Add Product Timings after storeConfig is saved (config must exist)
        if (store.config && isFoodStore) {
          const defaultProductTimings = [
            {
              name: 'Breakfast',
              start_time: '07:00',
              end_time: '10:00',
            },
            {
              name: 'Lunch',
              start_time: '12:00',
              end_time: '14:00',
            },
            {
              name: 'Snacks',
              start_time: '16:00',
              end_time: '18:00',
            },
            {
              name: 'Dinner',
              start_time: '18:00',
              end_time: '22:00',
            },
          ];
          const productTimings = defaultProductTimings.map((timing) =>
            queryRunner.manager.create(StoreConfigProductTimings, {
              ...timing,
              config: store.config,
            }),
          );
          await queryRunner.manager.save(productTimings);
        }

        if (files?.length) {
          const fileFields = ['logo'];

          for (const file of files) {
            if (fileFields.includes(file.fieldname)) {
              const filePath = await this.saveFile(file, store.id, 'logo');
              store.logo = filePath;
            }
          }

        }
        const savedStore = await queryRunner.manager.save(store);
        createdStores.push(savedStore);

        // user creation and store mapping
        if (!existingUser && index === 0) {
          const { user, plain } = await this.createStoreUser(
            store,
            queryRunner.manager,
          );
          adminStoreUser = user;
          plainPassword = plain;

          // Map the newly created user to the store
          const userStore = queryRunner.manager.create(UserStore, { user: adminStoreUser, store: store });
          await queryRunner.manager.save(userStore);
        } else if (!existingUser && index > 0) {
          const userStore = queryRunner.manager.create(UserStore, { user: adminStoreUser!, store: store });
          await queryRunner.manager.save(userStore);
        }
        else if (existingUser) {
          // Create userStore mapping for store owner
          const userStore = queryRunner.manager.create(UserStore, { user: existingUser, store: store });
          await queryRunner.manager.save(userStore);

          // If the store is created by an admin, also map the admin to the store
          if (existingUser.id !== user.id && user.roles?.includes(3)) {
            const userData = await queryRunner.manager.findOne(User, { where: { id: user.id } });
            if (userData) {

              const userPermissions = await queryRunner.manager.findOne(Role, { where: { id: user.roles[0].id } });

              const storePermissions = (userPermissions?.permissions as any)?.stores?.create || false;
              if (storePermissions) {
                const adminUserStore = queryRunner.manager.create(UserStore, { user: userData, store: store });
                await queryRunner.manager.save(adminUserStore);
              }
            }
          }
        }
      }

      await queryRunner.commitTransaction();

      const storeLocations = addresses?.map(s =>
        [s.address3, s.city, s.state].filter(Boolean).join(', ')
      ) || [];

      const baseUrl = orgCode === 'valar' ? `${process.env.VALAR_FRONTEND_URL}` : `${process.env.TAZTY_FRONTEND_URL}`;
      setImmediate(() => {
        this.mailService
          .storeCreation(createStoreDto.owner_email, {
            orgCode: createdStores[0].organization_code,
            store: {
              name: createdStores[0].name,
              category: createdStores[0].category.name,
              locations: storeLocations,
              created_at: createdStores[0].created_at.toLocaleDateString('en-GB'),
              baseUrl: baseUrl,
              email: createStoreDto.owner_email,
              password: plainPassword,
            },
          })
          .catch((err) => {
            console.error('Error sending store creation email:', err.message);
          });
      });

      return new ResponseDto(true, 'Stores created successfully', 200, { stores: createdStores });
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

  async createStoreUser(store: Store, manager: EntityManager) {
    const plainPassword = this.userService.generateSecurePassword(6);
    const hashedPassword = await bcrypt.hash(plainPassword, 10);

    const createUser = manager.create(User, {
      name: store.owner_name,
      email: store.owner_email,
      phone_number: store.owner_phone_number,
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
        addresses,
        bankDetail,
        timing,
        deliveryType,
        config,
        user_id,
        ...restDto
      } = createStoreDto;

      // Validate addresses array
      if (!addresses || addresses.length === 0) {
        throw new BadRequestException(
          new ResponseDto(
            false,
            'At least one address is required',
            400,
          ),
        );
      }

      // Check if attempting multi-store without proper location_type
      if (addresses.length > 1 && createStoreDto.location_type !== 'multi') {
        throw new BadRequestException(
          new ResponseDto(
            false,
            'Multiple addresses require location_type to be set to "multi"',
            400,
          ),
        );
      }

      // Use addresses array
      let storeAddresses = addresses;

      // Check if main store location exists and move it to first position if needed
      const mainStoreIndex = storeAddresses.findIndex(addr => addr.address_type === 'main');
      if (mainStoreIndex > 0) {
        // Move main store to first position
        const mainStoreAddress = storeAddresses[mainStoreIndex];
        storeAddresses = [mainStoreAddress, ...storeAddresses.filter((_, idx) => idx !== mainStoreIndex)];
      } else if (mainStoreIndex === -1 && storeAddresses.length > 1) {
        // If no main store is specified, first one becomes main
        storeAddresses[0].address_type = 'main';
        storeAddresses.slice(1).forEach(addr => {
          if (!addr.address_type) addr.address_type = 'branch';
        });
      }

      // Pre-fetch category to avoid N queries in loop
      let category: Category | null = null;
      let isFoodStore = false;
      let isGroceryStore = false;
      if (createStoreDto.categoryId) {
        category = await this.categoryRepository.findOne({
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
        if (category.name.toLowerCase() === 'f&b') {
          isFoodStore = true;
        }
        if (category.name.toLowerCase() === 'grocery') {
          isGroceryStore = true;
        }
      }

      const createdStores: Store[] = [];
      let storeBankDetail: StoreBankDetail | null = null;
      let storeKYCDocument: StoreKYCDocument | null = null;
      let mainStoreId: number | null = null;

      for (const [index, storeAddress] of storeAddresses.entries()) {

        restDto.store_role = storeAddress.address_type || (index === 0 ? 'main' : 'branch');
        restDto.store_tags = createStoreDto.store_tags || [];
        const store = queryRunner.manager.create(Store, restDto);

        // Use pre-fetched category
        if (category) {
          store.category = category;
        }

        // Set display_name from address or fallback to name
        if (storeAddress.display_name) {
          store.display_name = storeAddress.display_name;
        } else {
          store.display_name = createStoreDto.name;
        }

        // Set fssai_no from address if provided
        if (storeAddress.fssai_no) {
          store.fssai_no = storeAddress.fssai_no;
        }

        store.organization_code = orgCode || 'valar';

        // Save store first to get a valid ID
        store.created_by = user_id;
        await queryRunner.manager.save(store);

        // Set parent_store_id for branch stores and track main store ID
        const address_type = storeAddress.address_type || (index === 0 ? 'main' : 'branch');
        if (address_type === 'main' && index === 0) {
          mainStoreId = store.id;
        } else if (address_type === 'branch' && index > 0 && mainStoreId) {
          store.parent_store_id = mainStoreId;
          await queryRunner.manager.save(store);
        }

        if (storeAddress) {
          const storeAddressEntity = queryRunner.manager.create(StoreAddress, {
            ...storeAddress,
            store,
          });
          await queryRunner.manager.save(storeAddressEntity);
        }

        // bank detail creation - shared across stores
        if (createStoreDto.bankDetail && index === 0) {
          storeBankDetail = queryRunner.manager.create(StoreBankDetail, {
            ...createStoreDto.bankDetail,
          });
          await queryRunner.manager.save(storeBankDetail);
          store.bankDetail = storeBankDetail;
          await queryRunner.manager.save(store);
        } else if (storeBankDetail) {
          // Assign the existing bank detail to this store
          store.bankDetail = storeBankDetail;
          await queryRunner.manager.save(store);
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
        } else {
          const timings: any = {};
          const available_days = [1, 2, 3, 4, 5, 6, 7];
          if (isFoodStore) {
            timings.opening_time = '07:00';
            timings.closing_time = '22:00';
          } else {
            timings.opening_time = '06:00';
            timings.closing_time = '23:00';
          }
          const storeTiming = queryRunner.manager.create(StoreTiming, {
            ...timings,
            store,
          });
          await queryRunner.manager.save(storeTiming);

          // Handle available days
          if (available_days && available_days.length > 0) {
            const availableDays = available_days.map(
              (day) =>
                queryRunner.manager.create(StoreAvailableDay, {
                  day: Number(day),
                  store,
                }),
            );
            await queryRunner.manager.save(availableDays);
          }

          store.timing = storeTiming;
          await queryRunner.manager.save(store);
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

          if (isFoodStore || isGroceryStore) {
            if (isFoodStore) {
              configFields.order_preparation_time = 'PT10M';
            } else {
              configFields.order_preparation_time = 'PT1H';
            }
            if (orgCode === 'tazty') {
              configFields.order_commission_percentage = 8;
            } else {
              configFields.order_commission_percentage = 5;
            }

            configFields.delivery_type = 1;
            configFields.delivery_charge_type = orgCode === 'tazty' ? 2 : 1;
            configFields.delivery_charges_acquired_by = 1;
            if (isFoodStore) {
              configFields.delivery_tat = 'PT30M';
            } else {
              configFields.delivery_tat = 'PT24H';
            }
            configFields.delivery_radius = 5;
          } else {
            configFields.is_ondc_enabled = false;
            configFields.is_auto_invoice = false;
            configFields.is_gst_inclusive = true;
            configFields.is_stock_check = true;
            configFields.is_pickup_available = false;
            configFields.minimum_purchase_amount = 100;

            if (isFoodStore) {
              configFields.order_preparation_time = 'PT10M';
            } else {
              configFields.order_preparation_time = 'PT1H';
            }
            if (orgCode === 'tazty') {
              configFields.order_commission_percentage = 8;
            } else {
              configFields.order_commission_percentage = 5;
            }
            configFields.delivery_type = 1;
            configFields.delivery_charge_type = orgCode === 'tazty' ? 2 : 1;
            configFields.delivery_charges_acquired_by = 1;
            if (isFoodStore) {
              configFields.delivery_tat = 'PT30M';
            } else {
              configFields.delivery_tat = 'PT24H';
            }
            configFields.delivery_radius = 5;
          }

          const storeConfig = queryRunner.manager.create(StoreConfig, {
            ...configFields,
            store,
          });

          await queryRunner.manager.save(storeConfig);

          // Link config to store
          store.config = storeConfig;
          await queryRunner.manager.save(store);
        } else {
          const config: any = {};
          if (isFoodStore || isGroceryStore) {
            config.is_ondc_enabled = false;
            config.is_auto_invoice = false;
            config.is_gst_inclusive = isFoodStore ? false : true;
            config.is_stock_check = isFoodStore ? false : true;
            config.is_pickup_available = false;
            config.minimum_purchase_amount = 100;

            if (isFoodStore) {
              config.order_preparation_time = 'PT10M';
            } else {
              config.order_preparation_time = 'PT1H';
            }
            if (orgCode === 'tazty') {
              config.order_commission_percentage = 8;
            } else {
              config.order_commission_percentage = 5;
            }
            config.delivery_type = 1;
            config.delivery_charge_type = orgCode === 'tazty' ? 2 : 1;
            config.delivery_charges_acquired_by = 1;
            if (isFoodStore) {
              config.delivery_tat = 'PT30M';
            } else {
              config.delivery_tat = 'PT24H';
            }
            config.delivery_radius = 5;
          } else {
            config.is_ondc_enabled = false;
            config.is_auto_invoice = false;
            config.is_gst_inclusive = true;
            config.is_stock_check = true;
            config.is_pickup_available = false;
            config.minimum_purchase_amount = 100;

            config.order_preparation_time = 'PT24H';
            if (orgCode === 'tazty') {
              config.order_commission_percentage = 8;
            } else {
              config.order_commission_percentage = 5;
            }
            config.delivery_type = 1;
            config.delivery_charge_type = orgCode === 'tazty' ? 2 : 1;
            config.delivery_charges_acquired_by = 1;
            if (isFoodStore) {
              config.delivery_tat = 'PT30M';
            } else {
              config.delivery_tat = 'PT24H';
            }
            config.delivery_radius = 5;
          }

          const storeConfig = queryRunner.manager.create(StoreConfig, {
            ...config,
            store,
          });
          await queryRunner.manager.save(storeConfig);

          // Link config to store
          store.config = storeConfig;
          await queryRunner.manager.save(store);
        }

        // Add Product Timings after storeConfig is saved (config must exist)
        if (store.config && isFoodStore) {
          const defaultProductTimings = [
            {
              name: 'Breakfast',
              start_time: '07:00:00',
              end_time: '10:00:00',
            },
            {
              name: 'Lunch',
              start_time: '12:00:00',
              end_time: '14:00:00',
            },
            {
              name: 'Snacks',
              start_time: '16:00:00',
              end_time: '18:00:00',
            },
            {
              name: 'Dinner',
              start_time: '18:00:00',
              end_time: '20:00:00',
            },
          ];
          const productTimings = defaultProductTimings.map((timing) =>
            queryRunner.manager.create(StoreConfigProductTimings, {
              ...timing,
              config: store.config,
            }),
          );
          await queryRunner.manager.save(productTimings);
        }

        // Handle file uploads - KYC documents should be shared, logo per store
        if (files?.length) {
          // Create KYC document only for first store, will be shared
          if (!storeKYCDocument && index === 0) {
            storeKYCDocument = this.storeKYCDocumentRepository.create({});
          }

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

          for (const file of files) {
            if (fileFields.includes(file.fieldname)) {
              const filePath = await this.saveFile(file, store.id, 'logo');
              store.logo = filePath;
            } else if (file.fieldname.startsWith('kycDocument[') && index === 0) {
              // Only process KYC documents on first store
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
              if (match && kycDocumentFields.includes(match[1]) && storeKYCDocument) {
                storeKYCDocument[match[1]] = await this.saveFile(
                  file,
                  store.id,
                  'kyc-documents',
                );
              }
            }
          }

          if (index === 0 && storeKYCDocument) {
            // Save KYC document only for first store
            await this.storeKYCDocumentRepository.save(storeKYCDocument);
            store.kycDocument = storeKYCDocument;
          } else if (storeKYCDocument && index > 0) {
            // Assign existing KYC document to other stores
            store.kycDocument = storeKYCDocument;
          }
          await queryRunner.manager.save(store);
        } else if (storeKYCDocument && index > 0) {
          // Assign existing KYC document to other stores when no files uploaded
          store.kycDocument = storeKYCDocument;
          await queryRunner.manager.save(store);
        }

        const savedStore = await queryRunner.manager.save(store);
        createdStores.push(savedStore);

        // Map store to user within transaction
        const userStore = queryRunner.manager.create(UserStore, {
          user: { id: user_id },
          store: savedStore,
        });
        await queryRunner.manager.save(userStore);
      }

      await queryRunner.commitTransaction();

      // Update user after transaction
      // const plainPassword = Math.random().toString(36).slice(-8);
      const plainPassword = this.userService.generateSecurePassword(6);
      const hashedPassword = await bcrypt.hash(plainPassword, 10);

      const userData = {
        password: hashedPassword,
        stores: createdStores.map(s => s.id),
        status: 'active'
      };

      await this.userService.update(createStoreDto.user_id, userData);
      const user: any = await this.userService.findOne(createStoreDto.user_id, orgCode);

      // Send email with multiple locations
      const storeLocations = storeAddresses?.map(s =>
        [s.address3, s.city, s.state].filter(Boolean).join(', ')
      ) || [];

      const baseUrl = orgCode === 'valar' ? `${process.env.VALAR_FRONTEND_URL}` : `${process.env.TAZTY_FRONTEND_URL}`;
      setImmediate(() => {
        this.mailService
          .storeCreation(user.data.email, {
            orgCode: createdStores[0].organization_code,
            store: {
              name: createdStores[0].name,
              logo: createdStores[0].logo,
              category: createdStores[0].category.name,
              locations: storeLocations,
              created_at: createdStores[0].created_at.toLocaleDateString('en-GB'),
              baseUrl: baseUrl,
              email: user.data.email,
              password: plainPassword,
            },
          })
          .catch((err) => {
            console.error('Error sending store creation email:', err.message);
          });
      });

      return new ResponseDto(true, 'Stores registered successfully', 200, { stores: createdStores });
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
        .leftJoinAndSelect('store.address', 'address')
        .leftJoinAndSelect('store.config', 'config');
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

    const storeIds = results.map(s => s.id);

    const reviewMap = new Map<number, { count: number; avg: number }>();

    const rawReviews: any = await this.reviewRepository
      .createQueryBuilder('r')
      .select('r.store_id', 'store_id')
      .addSelect('COUNT(r.id)', 'count')
      .addSelect('AVG(r.rating)', 'avg')
      .where('r.store_id IN (:...ids)', { ids: storeIds })
      .groupBy('r.store_id')
      .getRawMany();

    for (const r of rawReviews) {
      reviewMap.set(Number(r.store_id), {
        count: Number(r.count),
        avg: Number(r.avg),
      });
    }

    const storeList = group
      ? DtoFactory.storeBasicDtoArray(results)
      : DtoFactory.storeListDtoArray(results, reviewMap);

    // Fetch store states for all stores
    const storesWithState = await Promise.all(
      storeList.map(async (store) => {
        try {
          const state = await this.storeStateService.getEffectiveState(store.id);
          return {
            ...store,
            operational_state: {
              effective_status: state.effective_status,
              next_change_at: state.next_change_at,
              next_change_at_utc: state.next_change_at_utc,
            },
          };
        } catch (error) {
          // If state fetch fails, return store without state
          return {
            ...store,
            operational_state: null,
          };
        }
      }),
    );

    return new ResponseDto(true, 'Stores retrieved successfully', 200, {
      stores: storesWithState,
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

    // Fetch store state
    let operationalState: { effective_status: string; next_change_at: string | null } | null = null;
    try {
      const state = await this.storeStateService.getEffectiveState(id);
      operationalState = {
        effective_status: state.effective_status,
        next_change_at: state.next_change_at,
      };
    } catch (error) {
      // If state fetch fails, continue without state
      console.warn(`Failed to fetch store state for store ${id}: ${error.message}`);
    }

    const review = await this.reviewRepository
      .createQueryBuilder("review")
      .select("review.store_id", "store_id")
      .addSelect("COUNT(review.id)", "count")
      .addSelect("AVG(review.rating)", "avg")
      .where("review.store_id = :storeId", { storeId: id })
      .groupBy("review.store_id")
      .getRawOne();

    const review_count = review ? Number(review.count) : 0;
    const average_rating = review ? Number(review.avg) : null;

    return new ResponseDto(
      true,
      'Store retrieved successfully',
      200,
      {
        ...storeDetails,
        operational_state: operationalState,
        review_count,
        average_rating
      },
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

      // Update Address (single address relationship)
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

      if (updateStoreDto.fssai_no) {
        store.fssai_no = updateStoreDto.fssai_no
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
          store.bankDetail || this.storeBankDetailRepository.create({});
        Object.assign(bankDetail, updateStoreDto.bankDetail);
        await this.storeBankDetailRepository.save(bankDetail);

        // Update store to reference the bank detail
        store.bankDetail = bankDetail;
        await this.storeRepository.save(store);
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

        let kycDocument;

        if (store.store_role === 'branch' && store.parent_store_id) {
          const parent = await this.storeRepository.findOne({
            where: { id: store.parent_store_id },
            relations: ['kycDocument'],
          });

          if (parent?.kycDocument) {
            kycDocument = parent.kycDocument;
          }
        }

        if (!kycDocument && store.kycDocument) {
          kycDocument = store.kycDocument;
        }

        if (!kycDocument) {
          kycDocument = this.storeKYCDocumentRepository.create({});
          await this.storeKYCDocumentRepository.save(kycDocument);

          store.kycDocument = kycDocument;
          await this.storeRepository.save(store);

          await this.dataSource.transaction(async (manager) => {

            store.kycDocument = kycDocument;
            await manager.save(store);

            if (store.store_role === 'main') {
              const branches = await manager.find(Store, {
                where: { parent_store_id: store.id },
              });

              for (const branch of branches) {
                branch.kycDocument = kycDocument;
                await manager.save(branch);
              }

              return;
            }

            if (store.store_role === 'branch' && store.parent_store_id) {
              const parent = await manager.findOne(Store, {
                where: { id: store.parent_store_id },
              });

              if (parent) {
                parent.kycDocument = kycDocument;
                await manager.save(parent);

                const siblings = await manager.find(Store, {
                  where: { parent_store_id: store.parent_store_id },
                });

                for (const sibling of siblings) {
                  sibling.kycDocument = kycDocument;
                  await manager.save(sibling);
                }
              }
            }
          });
        }

        for (const file of files) {
          if (fileFields.includes(file.fieldname)) {
            store.logo = await this.saveFile(file, store.id, 'logo');
            continue;
          }

          if (file.fieldname.startsWith('kycDocument[')) {
            if (!allowedMimeTypes.includes(file.mimetype) || file.size > maxFileSize) {
              throw new BadRequestException(
                new ResponseDto(false, 'Files must be jpg, png, or pdf under 2MB.', 400),
              );
            }

            const match = file.fieldname.match(/kycDocument\[(.+?)\]/);
            const field = match?.[1];

            if (field && kycDocumentFields.includes(field)) {
              kycDocument[field] = await this.saveFile(
                file,
                store.id,
                'kyc-documents',
              );
            }
          }
        }

        await this.storeKYCDocumentRepository.save(kycDocument);
        await this.storeRepository.save(store);
      }

      const isKyc =
        updateStoreDto.is_kyc_verified === true;

      if (isKyc && store.store_role === 'main') {
        store.is_kyc_verified = true;
        await this.storeRepository.save(store);

        const branches = await this.storeRepository.find({
          where: { parent_store_id: store.id },
        });

        for (const branch of branches) {
          branch.is_kyc_verified = true;
          await this.storeRepository.save(branch);
        }
      }

      // return this.findOne(store.id);
      const updatedStore = await this.storeRepository.findOne({
        where: { id: store.id },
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

      // Fetch store state
      let operationalState: { effective_status: string; next_change_at: string | null } | null = null;
      try {
        const state = await this.storeStateService.getEffectiveState(store.id);
        operationalState = {
          effective_status: state.effective_status,
          next_change_at: state.next_change_at,
        };
      } catch (error) {
        // If state fetch fails, continue without state
        console.warn(`Failed to fetch store state for store ${store.id}: ${error.message}`);
      }

      if (updatedStore?.config?.is_ondc_enabled === true && Object.prototype.hasOwnProperty.call(updateStoreDto, 'status')) {
        const activeStatus = updateStoreDto.status === 'active' ? true : false;
        this.storeStateService.pushStoreStatusToBuyer(updatedStore.id, activeStatus)
      }

      // Add operational state to store response
      return {
        ...updatedStore,
        operational_state: operationalState,
      };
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

  async deleteImage(id: number, type: string, orgCode?: string): Promise<ResponseDto<any>> {
    if (!id) {
      throw new BadRequestException(new ResponseDto(false, 'Store ID is required', 400));
    }

    if (isNaN(id)) {
      throw new BadRequestException(new ResponseDto(false, 'Store ID is not a number', 400));
    }

    if (id <= 1) {
      throw new BadRequestException(new ResponseDto(false, 'Store ID is not valid', 400));
    }

    if (!orgCode) {
      throw new BadRequestException(new ResponseDto(false, 'Organization code is required', 400));
    }

    const kycDocumentFields = [
      'pan_card',
      'aadhar_card',
      'address_proof',
      'cancelled_cheque',
      'owner_pan_card',
      'store_front_image',
    ];

    let fileUrl = '';
    if (type === 'logo') {
      // Get the full store entity
      const store = await this.storeRepository.findOne({
        where: { id, organization_code: orgCode },
        select: ['id', 'logo'],
      });

      if (!store) {
        throw new NotFoundException(new ResponseDto(false, `Store with ID ${id} not found`, 404));
      }

      if (!store.logo) {
        throw new BadRequestException(new ResponseDto(false, 'Store does not have a logo', 400));
      }
      fileUrl = store.logo;
      const deleted = await this.deleteDocument(fileUrl);
      if (!deleted) {
        throw new BadRequestException(new ResponseDto(false, 'Failed to delete store logo', 400));
      }
      await this.storeRepository.update(id, { logo: '' });
    }
    else if (kycDocumentFields.includes(type)) {
      const store = await this.storeRepository.findOne({
        where: { id, organization_code: orgCode },
        relations: ['kycDocument'],
        select: ['id', 'kycDocument', 'status'],
      });

      if (!store) {
        throw new NotFoundException(new ResponseDto(false, `Store with ID ${id} not found`, 404));
      }

      if (store.status !== 'pending') {
        throw new BadRequestException(new ResponseDto(false, 'The KYC verified document cannot be deleted. For any changes please contact support.', 400));
      }

      if (!store.kycDocument) {
        throw new BadRequestException(new ResponseDto(false, 'Store does not have a KYC document', 400));
      }
      fileUrl = store.kycDocument[type as keyof StoreKYCDocument] as string;
      if (!fileUrl) {
        throw new BadRequestException(new ResponseDto(false, 'KYC document not found', 400));
      }
      const deleted = await this.deleteDocument(fileUrl);
      if (!deleted) {
        throw new BadRequestException(new ResponseDto(false, 'Failed to delete document', 400));
      }
      await this.storeKYCDocumentRepository.update(store.kycDocument.id, { [type]: '' });
    }
    else {
      throw new BadRequestException(new ResponseDto(false, 'Invalid image type', 400));
    }
    return new ResponseDto(true, 'Image deleted successfully', 200);
  }

  async deleteDocument(url: string): Promise<boolean> {
    if (isURL(url, { protocols: ['http', 'https'] })) {
      if (url.includes(this.uploadService.bucketBaseUrl)) {
        const deleted = await this.uploadService.deleteFileFromUrl(url);
        if (!deleted) {
          throw new BadRequestException(new ResponseDto(false, 'Failed to delete document', 400));
        }
      }
    } else {
      throw new BadRequestException(new ResponseDto(false, 'Invalid document URL', 400));
    }
    return true;
  }

  async getOwnerPhoneNumbersList() {
    const owner_phone_number = await this.storeRepository
      .createQueryBuilder('store')
      .where('owner_phone_number IS NOT NULL')
      .select(['owner_phone_number'])
      .distinct(true)
      .getRawMany();
    const phone_numbers = owner_phone_number.map((item) => item.owner_phone_number);

    return new ResponseDto(true, 'Phone numbers found', 200, phone_numbers);
  }

}
