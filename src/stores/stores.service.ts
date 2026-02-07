import {
  BadRequestException,
  Injectable,
  Logger,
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
import { BulkInsertUtil } from './utils/bulk-insert.util';
import { Organization } from 'src/organization/entities/organization.entity';
import { OndcService } from 'src/ondc/ondc.service';

@Injectable()
export class StoresService {
  private readonly logger = new Logger(StoresService.name);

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
    private readonly reviewRepository: Repository<Review>,
    @InjectRepository(Organization)
    private readonly organizationRepository: Repository<Organization>,
    private readonly ondcService: OndcService,
  ) { }

  async create(
    createStoreDto: CreateStoreDto,
    files: Express.Multer.File[],
    user?: any,
    orgCode?: string,
  ) {
    const startTime = Date.now();
    this.logger.log(`[PERF] Store creation started at ${new Date().toISOString()}`);

    const queryRunner = this.dataSource.createQueryRunner();
    const connectStart = Date.now();
    await queryRunner.connect();
    this.logger.log(`[PERF] Query runner connected in ${Date.now() - connectStart}ms`);

    const transactionStart = Date.now();
    await queryRunner.startTransaction();
    this.logger.log(`[PERF] Transaction started in ${Date.now() - transactionStart}ms`);

    try {
      let existingUser: User | null = null;
      if (createStoreDto.owner_phone_number && createStoreDto.owner_email) {
        // Removed pessimistic lock - unique constraints handle duplicate prevention
        const userCheckStart = Date.now();
        existingUser = await queryRunner.manager
          .createQueryBuilder(User, 'user')
          .where('user.phone_number = :phone_number OR user.email = :email', {
            phone_number: createStoreDto.owner_phone_number,
            email: createStoreDto.owner_email,
          })
          .getOne();
        this.logger.log(`[PERF] User check completed in ${Date.now() - userCheckStart}ms`);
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

      // Pre-fetch user data and permissions to avoid queries inside loop
      let adminUserData: User | null = null;
      let adminStorePermissions: boolean = false;
      if (existingUser && existingUser.id !== user?.id && user?.roles?.includes(3)) {
        // Only pre-fetch if needed (admin creating store for existing user)
        adminUserData = await queryRunner.manager.findOne(User, { where: { id: user.id } });

        if (adminUserData && user?.roles?.[0]?.id) {
          const userRole = await queryRunner.manager.findOne(Role, {
            where: { id: user.roles[0].id }
          });
          adminStorePermissions = (userRole?.permissions as any)?.stores?.create || false;
        }
      }

      const createdStores: Store[] = [];
      const userStoreMappings: UserStore[] = []; // Collect UserStore mappings for batch save
      let plainPassword = 'existing password';
      let storeBankDetail: StoreBankDetail | null = null;
      let mainStoreId: number | null = null;
      let adminStoreUser: User | null = null;

      const storeLoopStart = Date.now();
      this.logger.log(`[PERF] Starting store creation loop for ${storeAddresses.length} store(s)`);

      for (const [index, address] of storeAddresses.entries()) {
        const storeCreateStart = Date.now();
        this.logger.log(`[PERF] Creating store ${index + 1}/${storeAddresses.length}`);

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

        // Set created_by before initial save
        store.created_by = user.id;

        // Track main store ID and set parent_store_id for branch stores before save
        if (address_type === 'main' && index === 0) {
          // Will set mainStoreId after first save
        } else if (address_type === 'branch' && index > 0 && mainStoreId) {
          store.parent_store_id = mainStoreId;
        }

        // Save store once initially to get valid ID (needed for foreign keys and file paths)
        const storeSaveStart = Date.now();
        await queryRunner.manager.save(store);
        this.logger.log(`[PERF] Store ${index + 1} initial save completed in ${Date.now() - storeSaveStart}ms`);

        // Track main store ID after save
        if (address_type === 'main' && index === 0) {
          mainStoreId = store.id;
        }

        if (address) {
          const addressStart = Date.now();
          const storeAddress = queryRunner.manager.create(StoreAddress, {
            ...address,
            store,
          });
          await queryRunner.manager.save(storeAddress);
          this.logger.log(`[PERF] Store ${index + 1}: Address saved in ${Date.now() - addressStart}ms`);
        }

        // bank detail creation
        if (createStoreDto.bankDetail && index === 0) {
          const bankDetailStart = Date.now();
          storeBankDetail = queryRunner.manager.create(StoreBankDetail, {
            ...createStoreDto.bankDetail,
          });
          await queryRunner.manager.save(storeBankDetail);
          this.logger.log(`[PERF] Store ${index + 1}: Bank detail saved in ${Date.now() - bankDetailStart}ms`);
          store.bankDetail = storeBankDetail;
          // Don't save store here - will save once at the end with all relations
        } else if (storeBankDetail) {
          // Assign the existing bank detail to this store
          store.bankDetail = storeBankDetail;
          // Don't save store here - will save once at the end with all relations
        }

        const timingStart = Date.now();
        if (createStoreDto.timing) {
          const storeTiming = queryRunner.manager.create(StoreTiming, {
            ...createStoreDto.timing,
            store,
          });
          await queryRunner.manager.save(storeTiming);
          this.logger.log(`[PERF] Store ${index + 1}: StoreTiming saved in ${Date.now() - timingStart}ms`);

          // Handle available days - OPTIMIZED: Use bulk insert for better performance
          if (
            createStoreDto.timing.available_days &&
            createStoreDto.timing.available_days.length > 0
          ) {
            const availableDaysStart = Date.now();
            await BulkInsertUtil.bulkInsertAvailableDays(
              queryRunner.manager,
              store.id,
              createStoreDto.timing.available_days.map(day => Number(day)),
            );
            this.logger.log(`[PERF] Store ${index + 1}: AvailableDays bulk inserted in ${Date.now() - availableDaysStart}ms (${createStoreDto.timing.available_days.length} days)`);
          }

          // Handle holidays
          if (
            createStoreDto.timing.holidays &&
            createStoreDto.timing.holidays.length > 0
          ) {
            const holidaysStart = Date.now();
            const storeHolidays = createStoreDto.timing.holidays.map((holiday) =>
              queryRunner.manager.create(StoreHoliday, {
                date: new Date(holiday),
                store,
              }),
            );
            await queryRunner.manager.save(storeHolidays);
            this.logger.log(`[PERF] Store ${index + 1}: Holidays saved in ${Date.now() - holidaysStart}ms (${storeHolidays.length} holidays)`);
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
          this.logger.log(`[PERF] Store ${index + 1}: Default StoreTiming saved in ${Date.now() - timingStart}ms`);

          // Handle available days - OPTIMIZED: Use bulk insert for better performance
          if (
            available_days &&
            available_days.length > 0
          ) {
            const availableDaysStart = Date.now();
            await BulkInsertUtil.bulkInsertAvailableDays(
              queryRunner.manager,
              store.id,
              available_days.map(day => Number(day)),
            );
            this.logger.log(`[PERF] Store ${index + 1}: Default AvailableDays bulk inserted in ${Date.now() - availableDaysStart}ms (${available_days.length} days)`);
          }

          store.timing = storeTiming;
          // Don't save store here - will save once at the end with all relations
        }
        this.logger.log(`[PERF] Store ${index + 1}: Total timing creation completed in ${Date.now() - timingStart}ms`);

        // Handle payment method - Default COD is disabled and Online payment is enabled
        const paymentMethod = queryRunner.manager.create(StorePaymentMethod, {
          cod: false,
          online: true,
          store: store,
        });
        await queryRunner.manager.save(paymentMethod);

        if (createStoreDto.deliveryType) {
          const deliveryTypeStart = Date.now();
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
          this.logger.log(`[PERF] Store ${index + 1}: DeliveryType saved in ${Date.now() - deliveryTypeStart}ms`);

          // Handle delivery charges
          if (
            createStoreDto.deliveryType.deliveryCharges &&
            createStoreDto.deliveryType.deliveryCharges.length > 0
          ) {
            const deliveryChargesStart = Date.now();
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
            this.logger.log(`[PERF] Store ${index + 1}: DeliveryCharges saved in ${Date.now() - deliveryChargesStart}ms (${deliveryCharges.length} charges)`);
          }

          store.deliveryType = deliveryType;
          // Don't save store here - will save once at the end with all relations
        }

        const configStart = Date.now();
        if (createStoreDto.config && typeof createStoreDto.config === 'object') {
          this.logger.log(`[PERF] Store ${index + 1}: Starting config creation (from DTO)`);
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
            storeConfig.delivery_charges_acquired_by = orgCode === 'tazty' ? 2 : 1;
            if (isFoodStore) {
              storeConfig.delivery_tat = 'PT30M';
            } else {
              storeConfig.delivery_tat = 'PT24H';
            }
            storeConfig.delivery_radius = 5;
          }

          const configSaveStart = Date.now();
          await queryRunner.manager.save(storeConfig);
          this.logger.log(`[PERF] Store ${index + 1}: StoreConfig saved in ${Date.now() - configSaveStart}ms`);

          // Handle pincodes with batch save (if provided)
          if (pincodes && pincodes.length > 0) {
            const pincodesStart = Date.now();
            const pincodeEntities = pincodes.map((pincode) =>
              queryRunner.manager.create(StoreConfigPincode, {
                config: storeConfig,
                pincode,
              }),
            );
            await queryRunner.manager.save(pincodeEntities);
            this.logger.log(`[PERF] Store ${index + 1}: Pincodes saved in ${Date.now() - pincodesStart}ms (${pincodeEntities.length} pincodes)`);
          }

          // Handle zones with batch save (if provided)
          if (zones && zones.length > 0) {
            const zoneProcessingStart = Date.now();
            this.logger.log(`[PERF] Store ${index + 1}: Processing ${zones.length} zone(s)`);
            const zoneEntities = await Promise.all(
              zones.map(async (zone, zoneIdx) => {
                const singleZoneStart = Date.now();
                const zoneEntity = queryRunner.manager.create(StoreConfigZone, {
                  config: storeConfig,
                  state: zone.state,
                });

                // Handle zone cities with batch save
                if (zone.cities && zone.cities.length > 0) {
                  let citiesPincodes: { [cityName: string]: string[] } = {};

                  // Fetch pincodes for cities if not provided - OPTIMIZED: Batch query instead of sequential
                  const citiesWithoutPincodes = zone.cities.filter(
                    (city) => !city.pincodes || city.pincodes.length === 0,
                  );

                  if (citiesWithoutPincodes.length > 0) {
                    // Batch query: fetch all pincodes for all cities in this zone in a single query
                    const locationQueryStart = Date.now();
                    const cityNames = citiesWithoutPincodes.map(city => city.name.toUpperCase());
                    this.logger.log(`[PERF] Store ${index + 1} Zone ${zoneIdx + 1}: Fetching pincodes for ${cityNames.length} cities`);
                    const allLocations = await queryRunner.manager.find(Location, {
                      where: {
                        state: zone.state.toUpperCase(),
                        city: In(cityNames),
                      },
                      select: ['pincode', 'city'],
                    });
                    this.logger.log(`[PERF] Store ${index + 1} Zone ${zoneIdx + 1}: Location query completed in ${Date.now() - locationQueryStart}ms (found ${allLocations.length} locations)`);

                    // Group pincodes by city
                    const locationsByCity = new Map<string, Set<string>>();
                    for (const loc of allLocations) {
                      const cityKey = loc.city.toUpperCase();
                      if (!locationsByCity.has(cityKey)) {
                        locationsByCity.set(cityKey, new Set<string>());
                      }
                      locationsByCity.get(cityKey)!.add(loc.pincode);
                    }

                    // Build citiesPincodes map from batched results
                    for (const city of citiesWithoutPincodes) {
                      const cityKey = city.name.toUpperCase();
                      citiesPincodes[city.name] = locationsByCity.has(cityKey)
                        ? Array.from(locationsByCity.get(cityKey)!)
                        : [];
                    }
                  }

                  const cityEntities = zone.cities.map((city) =>
                    queryRunner.manager.create(StoreConfigZoneCity, {
                      name: city.name,
                      pincodes: city.pincodes || citiesPincodes[city.name] || [],
                      charge_mode: city.charge_mode || 'FREE',
                      fixed_charge: city.fixed_charge || 0,
                      zone: zoneEntity,
                    }),
                  );
                  zoneEntity.cities = cityEntities;
                }

                this.logger.log(`[PERF] Store ${index + 1} Zone ${zoneIdx + 1}: Zone entity created in ${Date.now() - singleZoneStart}ms`);
                return zoneEntity;
              }),
            );
            // Save zones in batch (cities will be cascade saved)
            const zoneSaveStart = Date.now();
            await queryRunner.manager.save(zoneEntities);
            this.logger.log(`[PERF] Store ${index + 1}: All zones saved in ${Date.now() - zoneSaveStart}ms`);
            this.logger.log(`[PERF] Store ${index + 1}: Total zone processing time: ${Date.now() - zoneProcessingStart}ms`);
          }

          // Link config to store
          store.config = storeConfig;
          // Don't save store here - will save once at the end with all relations
          this.logger.log(`[PERF] Store ${index + 1}: Total config creation (from DTO) completed in ${Date.now() - configStart}ms`);
        }
        else {
          this.logger.log(`[PERF] Store ${index + 1}: Starting default config creation`);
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
            config.delivery_charges_acquired_by = orgCode === 'tazty' ? 2 : 1;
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
            config.delivery_charges_acquired_by = orgCode === 'tazty' ? 2 : 1;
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
          const defaultConfigSaveStart = Date.now();
          await queryRunner.manager.save(storeConfig);
          this.logger.log(`[PERF] Store ${index + 1}: Default StoreConfig saved in ${Date.now() - defaultConfigSaveStart}ms`);

          // Link config to store
          store.config = storeConfig;
          // Don't save store here - will save once at the end with all relations
          this.logger.log(`[PERF] Store ${index + 1}: Total default config creation completed in ${Date.now() - configStart}ms`);
        }

        // Add Product Timings after storeConfig is saved (config must exist)
        if (store.config && isFoodStore) {
          const productTimingsStart = Date.now();
          this.logger.log(`[PERF] Store ${index + 1}: Starting product timings creation`);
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
          // OPTIMIZED: Use bulk insert for better performance
          await BulkInsertUtil.bulkInsertProductTimings(
            queryRunner.manager,
            store.config.id,
            defaultProductTimings,
          );
          this.logger.log(`[PERF] Store ${index + 1}: ProductTimings bulk inserted in ${Date.now() - productTimingsStart}ms (${defaultProductTimings.length} timings)`);
        }

        // NOTE: File uploads moved outside transaction to avoid blocking
        // Files will be uploaded after transaction commit and stores updated

        // Save store once with all relations set (final save)
        const finalSaveStart = Date.now();
        const savedStore = await queryRunner.manager.save(store);
        this.logger.log(`[PERF] Store ${index + 1} final save completed in ${Date.now() - finalSaveStart}ms`);
        this.logger.log(`[PERF] Store ${index + 1} TOTAL creation time: ${Date.now() - storeCreateStart}ms`);
        createdStores.push(savedStore);

        // user creation and store mapping - collect for batch save
        if (!existingUser && index === 0) {
          const { user, plain } = await this.createStoreUser(
            store,
            queryRunner.manager,
          );
          adminStoreUser = user;
          plainPassword = plain;

          // Map the newly created user to the store (collect for batch save)
          const userStore = queryRunner.manager.create(UserStore, { user: adminStoreUser, store: store });
          userStoreMappings.push(userStore);
        } else if (!existingUser && index > 0) {
          const userStore = queryRunner.manager.create(UserStore, { user: adminStoreUser!, store: store });
          userStoreMappings.push(userStore);
        }
        else if (existingUser) {
          // Create userStore mapping for store owner (collect for batch save)
          const userStore = queryRunner.manager.create(UserStore, { user: existingUser, store: store });
          userStoreMappings.push(userStore);

          // If the store is created by an admin, also map the admin to the store
          // Use pre-fetched user data and permissions (fetched before loop)
          if (existingUser.id !== user.id && adminUserData && adminStorePermissions) {
            const adminUserStore = queryRunner.manager.create(UserStore, {
              user: adminUserData,
              store: store
            });
            userStoreMappings.push(adminUserStore);
          }
        }
      }

      // Batch save all UserStore mappings at once (reduces database round trips)
      const userStoreSaveStart = Date.now();
      if (userStoreMappings.length > 0) {
        await queryRunner.manager.save(UserStore, userStoreMappings);
        this.logger.log(`[PERF] UserStore batch save completed in ${Date.now() - userStoreSaveStart}ms (${userStoreMappings.length} mappings)`);
      }

      const commitStart = Date.now();
      await queryRunner.commitTransaction();
      this.logger.log(`[PERF] Transaction committed in ${Date.now() - commitStart}ms`);
      this.logger.log(`[PERF] Total transaction time: ${Date.now() - storeLoopStart}ms`);

      if (files && files.length > 0) {
        const logoFile = files.find(f => f.fieldname === 'logo');

        if (logoFile && mainStoreId) {

          const logoPath = await this.saveFile(
            logoFile,
            mainStoreId,
            'logo'
          );

          await this.storeRepository.update(mainStoreId, {
            logo: logoPath,
          });

          await this.storeRepository.update(
            { parent_store_id: mainStoreId },
            { logo: logoPath }
          );
        }
      }

      // OPTIMIZED: Don't reload stores - use existing entities with relations already set
      // This avoids the expensive reload query that loads unnecessary nested relations
      // The stores already have all necessary relations from the transaction
      const reloadStart = Date.now();
      this.logger.log(`[PERF] Starting store reload/validation for ${createdStores.length} store(s)`);

      // Only reload if we need to ensure relations are loaded, but use query builder to control what's loaded
      const validStores = await Promise.all(
        createdStores.map(async (store, idx) => {
          const singleReloadStart = Date.now();
          // Use query builder to explicitly control loaded relations and avoid nested eager loading
          const reloadedStore = await this.storeRepository
            .createQueryBuilder('store')
            .leftJoinAndSelect('store.category', 'category')
            .leftJoinAndSelect('store.address', 'address')
            .leftJoinAndSelect('store.bankDetail', 'bankDetail')
            .leftJoinAndSelect('store.timing', 'timing')
            .leftJoinAndSelect('store.config', 'config')
            .leftJoinAndSelect('store.deliveryType', 'deliveryType')
            .where('store.id = :id', { id: store.id })
            .getOne();

          this.logger.log(`[PERF] Store ${idx + 1} reload completed in ${Date.now() - singleReloadStart}ms`);
          return reloadedStore;
        })
      );

      this.logger.log(`[PERF] All stores reloaded in ${Date.now() - reloadStart}ms`);

      // Filter out any null stores (shouldn't happen, but safety check)
      const filteredStores = validStores.filter((store): store is Store => store !== null);

      // File uploads moved outside transaction to avoid blocking
      // Upload files asynchronously after transaction commit
      // Files are typically for the main store (first store)
      if (files?.length && filteredStores.length > 0) {
        const fileFields = ['logo'];
        setImmediate(async () => {
          try {
            // Upload files for the first store (main store) only
            // If you need files for multiple stores, handle separately
            const mainStore = filteredStores[0];
            for (const file of files) {
              if (fileFields.includes(file.fieldname)) {
                const filePath = await this.saveFile(file, mainStore.id, 'logo');
                // Update store with file path in a separate operation
                await this.storeRepository.update(mainStore.id, { logo: filePath });
              }
            }
          } catch (error) {
            console.error('Error uploading files after store creation:', error);
            // Log error but don't fail the request - stores are already created
          }
        });
      }

      const storeLocations = addresses?.map(s =>
        [s.address3, s.city, s.state].filter(Boolean).join(', ')
      ) || [];

      // const baseUrl = orgCode === 'valar' ? `${process.env.VALAR_FRONTEND_URL}` : `${process.env.TAZTY_FRONTEND_URL}`;
      // setImmediate(() => {
      //   if (filteredStores[0]?.category?.name) {
      //     this.mailService
      //       .storeCreation(createStoreDto.owner_email, {
      //         orgCode: filteredStores[0].organization_code,
      //         store: {
      //           name: filteredStores[0].name,
      //           category: filteredStores[0].category.name,
      //           locations: storeLocations,
      //           created_at: filteredStores[0].created_at.toLocaleDateString('en-GB'),
      //           baseUrl: baseUrl,
      //           email: createStoreDto.owner_email,
      //           password: plainPassword,
      //         },
      //       })
      //       .catch((err) => {
      //         console.error('Error sending store creation email:', err.message);
      //       });
      //   }
      // });

      const isValar = orgCode === 'valar';

      const baseUrl = isValar
        ? process.env.VALAR_FRONTEND_URL
        : process.env.TAZTY_FRONTEND_URL;

      setImmediate(() => {
        if (filteredStores[0]?.category?.name) {
          this.mailService
            .storeCreation(createStoreDto.owner_email, {
              orgCode: filteredStores[0].organization_code,
              store: {
                name: filteredStores[0].name,
                category: filteredStores[0].category.name,
                locations: storeLocations,
                created_at: filteredStores[0].created_at.toLocaleDateString('en-GB'),
                baseUrl,
                email: createStoreDto.owner_email,
                phone_number: createStoreDto.owner_phone_number,
                ...(isValar && { password: plainPassword }),
              },
            })
            .catch((err) => {
              console.error('Error sending store creation email:', err.message);
            });
        }
      });

      // Clean store response to remove circular references and subcategories
      const cleanStart = Date.now();
      const cleanedStores = filteredStores.map(store => this.cleanStoreResponse(store));
      this.logger.log(`[PERF] Store response cleaning completed in ${Date.now() - cleanStart}ms`);

      const totalTime = Date.now() - startTime;
      this.logger.log(`[PERF] ========== Store creation COMPLETED in ${totalTime}ms (${(totalTime / 1000).toFixed(2)}s) ==========`);

      return new ResponseDto(true, 'Stores created successfully', 200, { stores: cleanedStores });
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
            configFields.delivery_charges_acquired_by = orgCode === 'tazty' ? 2 : 1;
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
            configFields.delivery_charges_acquired_by = orgCode === 'tazty' ? 2 : 1;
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
            config.delivery_charges_acquired_by = orgCode === 'tazty' ? 2 : 1;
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
            config.delivery_charges_acquired_by = orgCode === 'tazty' ? 2 : 1;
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

      // const baseUrl = orgCode === 'valar' ? `${process.env.VALAR_FRONTEND_URL}` : `${process.env.TAZTY_FRONTEND_URL}`;
      // setImmediate(() => {
      //   this.mailService
      //     .storeCreation(user.data.email, {
      //       orgCode: createdStores[0].organization_code,
      //       store: {
      //         name: createdStores[0].name,
      //         logo: createdStores[0].logo,
      //         category: createdStores[0].category.name,
      //         locations: storeLocations,
      //         created_at: createdStores[0].created_at.toLocaleDateString('en-GB'),
      //         baseUrl: baseUrl,
      //         email: user.data.email,
      //         password: plainPassword,
      //       },
      //     })
      //     .catch((err) => {
      //       console.error('Error sending store creation email:', err.message);
      //     });
      // });

      const isValar = orgCode === 'valar';

      const baseUrl = isValar
        ? process.env.VALAR_FRONTEND_URL
        : process.env.TAZTY_FRONTEND_URL;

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
              baseUrl,
              email: user.data.email,
              phone_number: user.data.phone_number,
              ...(isValar && { password: plainPassword }),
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

    // Fetch support contact information from organization table
    let support_phone_number: string | null = null;
    let support_email: string | null = null;
    let support_available_hours: string = "09:00 AM - 06:00 PM";

    if (orgCode) {
      try {
        const organization = await this.organizationRepository.findOne({
          where: { organization_code: orgCode },
        });

        if (organization) {
          support_phone_number = organization.contact_number || null;
          support_email = organization.email || null;

          // Check if support_available_hours exists as a direct column or in subscriber_details
          if ('support_available_hours' in organization) {
            support_available_hours = (organization as any).support_available_hours || null;
          } else if (organization.subscriber_details && typeof organization.subscriber_details === 'object') {
            // Check in subscriber_details JSONB field
            const subscriberDetails = organization.subscriber_details as any;
            if (subscriberDetails.support_available_hours) {
              support_available_hours = subscriberDetails.support_available_hours;
            }
          }
        }
      } catch (error) {
        // If organization fetch fails, continue without support info
        this.logger.warn(
          `Failed to fetch organization for support contact: ${error.message}`,
        );
      }
    }

    return new ResponseDto(
      true,
      'Store retrieved successfully',
      200,
      {
        ...storeDetails,
        operational_state: operationalState,
        review_count,
        average_rating,
        support_phone_number,
        support_email,
        support_available_hours,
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
    console.log('updateStoreDto: ', updateStoreDto);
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
        // Check if address components changed before updating (save current state for comparison)
        const currentAddressState = store.address
          ? { ...store.address }
          : null;
        const addressComponentsChanged = currentAddressState
          ? this.hasAddressComponentsChanged(currentAddressState, updateStoreDto.address)
          : true;

        if (!store.address) {
          // Create new address - generate formatted_address if not provided
          const newAddress = {
            ...updateStoreDto.address,
            store,
          };
          if (!newAddress.formatted_address) {
            newAddress.formatted_address = this.generateFormattedAddress(newAddress);
          }
          store.address = this.storeAddressRepository.create(newAddress);
        } else {
          // Update existing address
          Object.assign(store.address, updateStoreDto.address);

          // Auto-generate formatted_address if address components changed
          // Use provided formatted_address if explicitly provided, otherwise regenerate
          if (!updateStoreDto.address.formatted_address || addressComponentsChanged) {
            store.address.formatted_address = this.generateFormattedAddress(store.address);
          }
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
        console.log('files?.length: ', files?.length);
        const fileFields = ['logo'];
        console.log('fileFields: ', fileFields);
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

        // After saving all files
        const logoUpdated = files?.some(f => f.fieldname === 'logo');

        if (logoUpdated && store.store_role === 'main') {
          const branches = await this.storeRepository.find({
            where: { parent_store_id: store.id },
          });

          for (const branch of branches) {
            branch.logo = store.logo;
            await this.storeRepository.save(branch);
          }
        }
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

      try {
        const shouldSync =
          updatedStore?.status === 'active' &&
          updatedStore?.config?.is_ondc_enabled === true
        // &&
        // Object.prototype.hasOwnProperty.call(updateStoreDto, 'status');

        console.log('updatedStore?.status: ', updatedStore?.status);
        if (shouldSync) {
          console.log('shouldSync: ', shouldSync);
          const resposne = await this.ondcService.syncStoreToTazty(updatedStore.id);
          console.log('resposne: ', resposne);
        }
      } catch (syncError) {
        console.error(
          `Failed to sync store ${updatedStore?.id} to buyer:`,
          syncError.message,
        );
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

      const store = await this.storeRepository.findOne({
        where: { id, organization_code: orgCode },
        select: ['id', 'logo', 'store_role'],
      });

      if (!store) {
        throw new NotFoundException(new ResponseDto(false, `Store with ID ${id} not found`, 404));
      }

      if (store.store_role === 'branch') {
        if (store.logo) {
          await this.storeRepository.update(store.id, { logo: '' });
        }
        return new ResponseDto(true, 'Image deleted successfully', 200);
      }

      if (store.store_role === 'main') {

        if (store.logo) {
          await this.deleteDocument(store.logo);
          await this.storeRepository.update(store.id, { logo: '' });
        }

        const branches = await this.storeRepository.find({
          where: { parent_store_id: id },
          select: ['id', 'logo'],
        });

        for (const branch of branches) {
          if (branch.logo) {
            await this.storeRepository.update(branch.id, { logo: '' });
          }
        }

        return new ResponseDto(true, 'Image deleted successfully', 200);
      }
    } else if (kycDocumentFields.includes(type)) {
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

      // 🔥 If MAIN store KYC doc deleted → delete same for all branches
      const isMainStoreForKyc = await this.storeRepository.exist({
        where: { id, store_role: 'main' }
      });

      if (isMainStoreForKyc) {
        const branches = await this.storeRepository.find({
          where: { parent_store_id: id },
          relations: ['kycDocument'],
          select: ['id', 'kycDocument'],
        });

        for (const branch of branches) {
          if (branch.kycDocument && branch.kycDocument[type]) {
            const branchFileUrl = branch.kycDocument[type];
            await this.deleteDocument(branchFileUrl);
            await this.storeKYCDocumentRepository.update(branch.kycDocument.id, {
              [type]: '',
            });
          }
        }
      }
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

  /**
   * Bulk delete arbitrary image URLs from the S3 bucket.
   * This is intended for manual cleanup of product/store images.
   */
  async bulkDeleteImages(urls: string[]): Promise<ResponseDto<any>> {
    if (!urls || urls.length === 0) {
      throw new BadRequestException(
        new ResponseDto(false, 'No image URLs provided', 400),
      );
    }

    const results: { url: string; status: 'deleted' | 'skipped' | 'failed'; message?: string }[] = [];
    let successCount = 0;
    let failureCount = 0;

    for (const url of urls) {
      try {
        // Reuse existing validation + delete logic
        const deleted = await this.deleteDocument(url);
        if (deleted) {
          successCount++;
          results.push({ url, status: 'deleted' });
        } else {
          // deleteDocument currently throws on failure, but keep this for safety
          failureCount++;
          results.push({ url, status: 'failed', message: 'Unknown delete status' });
        }
      } catch (err: any) {
        failureCount++;
        results.push({
          url,
          status: 'failed',
          message: err?.message ?? 'Failed to delete image',
        });
      }
    }

    const allDeleted = failureCount === 0;
    const message = allDeleted
      ? 'All images deleted successfully'
      : successCount === 0
        ? 'Failed to delete all images'
        : 'Some images deleted successfully';

    return new ResponseDto(
      allDeleted,
      message,
      allDeleted ? 200 : 207, // 207: multi-status / partial success
      {
        total: urls.length,
        deleted: successCount,
        failed: failureCount,
        results,
      },
    );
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

  /**
   * Clean store response to remove circular references and exclude subcategories
   * - Removes store property from config and timing (circular reference)
   * - Removes productCategories (subcategories) from store response
   * - Cleans category to avoid nested productCategories
   */
  private cleanStoreResponse(store: any): any {
    // Clone store to avoid mutating original
    const cleaned: any = { ...store };

    // Remove productCategories (subcategories) from store
    if (cleaned.productCategories) {
      delete cleaned.productCategories;
    }

    // Clean config to remove circular reference (store property)
    if (cleaned.config) {
      const { store: configStore, ...configWithoutStore } = cleaned.config;
      cleaned.config = configWithoutStore;
    }

    // Clean timing to remove circular reference (store property)
    if (cleaned.timing) {
      const { store: timingStore, ...timingWithoutStore } = cleaned.timing;
      cleaned.timing = timingWithoutStore;
    }

    // Clean category - only return id, name, description, and icon
    if (cleaned.category) {
      cleaned.category = {
        id: cleaned.category.id,
        name: cleaned.category.name,
        description: cleaned.category.description,
        icon: cleaned.category.icon,
      };
    }

    // Clean other relations that might have circular references
    if (cleaned.address && cleaned.address.store) {
      delete cleaned.address.store;
    }

    if (cleaned.bankDetail && cleaned.bankDetail.stores) {
      delete cleaned.bankDetail.stores;
    }

    if (cleaned.deliveryType && cleaned.deliveryType.store) {
      delete cleaned.deliveryType.store;
    }

    // Clean nested config zones if they exist
    if (cleaned.config?.zones) {
      cleaned.config.zones = cleaned.config.zones.map((zone: any) => {
        const { config: zoneConfig, ...zoneWithoutConfig } = zone;
        return zoneWithoutConfig;
      });
    }

    // Clean nested config productTimings if they exist
    if (cleaned.config?.productTimings) {
      cleaned.config.productTimings = cleaned.config.productTimings.map((timing: any) => {
        const { config: timingConfig, products, ...timingWithoutConfig } = timing;
        return timingWithoutConfig;
      });
    }

    return cleaned;
  }

  /**
   * Generate formatted address from address components
   * Format: address1, address2, address3, city, state, pincode, country
   */
  private generateFormattedAddress(address: StoreAddress | any): string {
    const addressParts = [
      address.address1,
      address.address2,
      address.address3,
      address.city,
      address.state,
      address.pincode,
      address.country,
    ].filter(Boolean); // Remove empty/null values

    return addressParts.join(', ');
  }

  /**
   * Check if any address component that affects formatted_address has changed
   */
  private hasAddressComponentsChanged(
    currentAddress: StoreAddress,
    updatedAddress: any,
  ): boolean {
    const addressFields = [
      'address1',
      'address2',
      'address3',
      'city',
      'state',
      'pincode',
      'country',
    ];

    return addressFields.some(
      (field) =>
        updatedAddress[field] !== undefined &&
        updatedAddress[field] !== currentAddress[field],
    );
  }

  /**
   * Calculate distance between two coordinates using Haversine formula
   * Returns distance in kilometers
   */
  private calculateDistance(
    lat1: number,
    lon1: number,
    lat2: number,
    lon2: number,
  ): number {
    const R = 6371; // Earth's radius in kilometers
    const dLat = this.degreesToRadians(lat2 - lat1);
    const dLon = this.degreesToRadians(lon2 - lon1);
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(this.degreesToRadians(lat1)) *
      Math.cos(this.degreesToRadians(lat2)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c;
  }

  /**
   * Convert degrees to radians
   */
  private degreesToRadians(degrees: number): number {
    return degrees * (Math.PI / 180);
  }

  /**
   * Get zone-based store list filtered by zones (array with zone_id, latitude, longitude, radius)
   * Returns stores within any of the specified zones
   * Each store will have the minimum distance from all zones
   * Supports sorting, filtering, and comprehensive statistics
   */
  async getZoneBasedStores(
    zones: Array<{ zone_id: number; latitude: number; longitude: number; radius: number }>,
    organizationCode: string = 'tazty',
    zoneIds?: number[],
    sortBy: string = 'distance',
    status?: string,
    foodType?: string,
    buyerAppEnabled?: boolean,
    maxDistance?: number,
    minDistance?: number,
  ): Promise<ResponseDto<any>> {
    const startTime = Date.now(); // Start performance timer
    try {
      // First, get all stores for the organization
      const stores = await this.storeRepository
        .createQueryBuilder('a')
        .select([
          'a.id',
          'a.display_name',
          'a.logo',
          'a.food_type',
          'a.status',
        ])
        .addSelect([
          'b.delivery_tat',
          'b.is_ondc_enabled',
        ])
        .addSelect([
          'c.latitude',
          'c.longitude',
          'c.formatted_address',
        ])
        .leftJoin('a.config', 'b')
        .leftJoin('a.address', 'c')
        .where('a.organization_code = :orgCode', { orgCode: organizationCode })
        .andWhere('c.latitude IS NOT NULL')
        .andWhere('c.longitude IS NOT NULL')
        .orderBy('a.id', 'ASC')
        .getRawMany();

      // Filter stores by zones and calculate minimum distance
      const storesInZones = stores
        .map((store) => {
          const storeLat = store.c_latitude ? parseFloat(store.c_latitude) : null;
          const storeLon = store.c_longitude ? parseFloat(store.c_longitude) : null;

          if (!storeLat || !storeLon) {
            return null;
          }

          // Check if store is within any of the zones
          let minDistance: number | null = null;
          let closestZoneId: number | null = null;
          let isInZone = false;

          for (const zone of zones) {
            const distance = this.calculateDistance(
              zone.latitude,
              zone.longitude,
              storeLat,
              storeLon,
            );

            // Track minimum distance and closest zone
            if (minDistance === null || distance < minDistance) {
              minDistance = distance;
              closestZoneId = zone.zone_id;
            }

            // Check if store is within this zone's radius
            if (distance <= zone.radius) {
              isInZone = true;
              // If store is in this zone, use this zone's zone_id (prioritize first matching zone)
              if (closestZoneId === null || closestZoneId === zone.zone_id) {
                closestZoneId = zone.zone_id;
              }
            }
          }

          // Only include stores that are within at least one zone
          if (isInZone && minDistance !== null && closestZoneId !== null) {
            // Filter by zone_ids if provided
            if (zoneIds && zoneIds.length > 0 && !zoneIds.includes(closestZoneId)) {
              return null;
            }

            const storeData = {
              id: store.a_id,
              display_name: store.a_display_name,
              logo: store.a_logo,
              food_type: store.a_food_type,
              delivery_tat: store.b_delivery_tat,
              latitude: storeLat,
              longitude: storeLon,
              formatted_address: store.c_formatted_address,
              is_ondc_enabled: store.b_is_ondc_enabled || false,
              status: store.a_status,
              distance: Math.round(minDistance * 100) / 100, // Round to 2 decimal places
              zone_id: closestZoneId, // Zone ID from request
            };

            // Apply additional filters
            if (status && storeData.status !== status) {
              return null;
            }
            if (foodType && storeData.food_type !== foodType) {
              return null;
            }
            if (buyerAppEnabled !== undefined && storeData.is_ondc_enabled !== buyerAppEnabled) {
              return null;
            }
            if (maxDistance !== undefined && storeData.distance > maxDistance) {
              return null;
            }
            if (minDistance !== undefined && storeData.distance < minDistance) {
              return null;
            }

            return storeData;
          }
          return null;
        })
        .filter((store) => store !== null);

      // Apply sorting
      storesInZones.sort((a, b) => {
        let comparison = 0;

        switch (sortBy) {
          case 'distance':
            comparison = (a.distance || 0) - (b.distance || 0);
            break;
          case 'name':
            comparison = (a.display_name || '').localeCompare(b.display_name || '');
            break;
          case 'status':
            comparison = (a.status || '').localeCompare(b.status || '');
            break;
          case 'zone_id':
            comparison = (a.zone_id || 0) - (b.zone_id || 0);
            break;
          default:
            comparison = (a.distance || 0) - (b.distance || 0);
        }

        return comparison;
      });

      // Total count of stores
      const totalItems = storesInZones.length;

      // Calculate summary statistics
      const totalStores = totalItems;
      const totalZones = zones.length;
      const filteredZoneIds = zoneIds && zoneIds.length > 0 ? zoneIds : null;

      // Count stores per zone
      const storesPerZone: Record<number, number> = {};
      storesInZones.forEach((store) => {
        const zoneId = store.zone_id;
        storesPerZone[zoneId] = (storesPerZone[zoneId] || 0) + 1;
      });

      // Build zone details with store counts
      const zoneDetails = zones.map((zone) => ({
        zone_id: zone.zone_id,
        latitude: zone.latitude,
        longitude: zone.longitude,
        radius: zone.radius,
        store_count: storesPerZone[zone.zone_id] || 0,
      }));

      // Calculate coverage statistics
      const zonesWithStores = Object.keys(storesPerZone).length;
      const coveragePercentage = totalZones > 0
        ? Math.round((zonesWithStores / totalZones) * 100 * 100) / 100
        : 0;

      // Calculate distance statistics
      const distances = storesInZones
        .map((store) => store.distance)
        .filter((d) => d !== null && d !== undefined) as number[];

      const averageDistance =
        distances.length > 0
          ? Math.round((distances.reduce((a, b) => a + b, 0) / distances.length) * 100) / 100
          : null;
      const closestStoreDistance =
        distances.length > 0 ? Math.min(...distances) : null;
      const farthestStoreDistance =
        distances.length > 0 ? Math.max(...distances) : null;

      // Count stores by status
      const storesByStatus: Record<string, number> = {};
      storesInZones.forEach((store) => {
        const status = store.status || 'unknown';
        storesByStatus[status] = (storesByStatus[status] || 0) + 1;
      });

      // Count stores by food type
      const storesByFoodType: Record<string, number> = {};
      storesInZones.forEach((store) => {
        const foodType = store.food_type || 'unknown';
        storesByFoodType[foodType] = (storesByFoodType[foodType] || 0) + 1;
      });

      // Count ONDC enabled/disabled stores
      const ondcEnabledCount = storesInZones.filter(
        (store) => store.is_ondc_enabled === true,
      ).length;
      const ondcDisabledCount = totalStores - ondcEnabledCount;

      // Calculate distance ranges
      const distanceRanges = [
        { range: '0-5', min: 0, max: 5 },
        { range: '5-10', min: 5, max: 10 },
        { range: '10-15', min: 10, max: 15 },
        { range: '15-20', min: 15, max: 20 },
        { range: '20+', min: 20, max: Infinity },
      ];

      const distanceRangeCounts = distanceRanges.map((range) => ({
        range: range.range,
        count: distances.filter(
          (d) => d >= range.min && d < range.max,
        ).length,
      }));

      // Build filters applied object
      const filtersApplied: any = {};
      if (filteredZoneIds) filtersApplied.zone_ids = filteredZoneIds;
      if (status) filtersApplied.status = status;
      if (foodType) filtersApplied.food_type = foodType;
      if (buyerAppEnabled !== undefined) filtersApplied.buyer_app_enabled = buyerAppEnabled;
      if (maxDistance !== undefined) filtersApplied.max_distance = maxDistance;
      if (minDistance !== undefined) filtersApplied.min_distance = minDistance;

      // Calculate performance metrics
      const queryTime = Date.now() - startTime;

      // Build summary object
      const summary = {
        total_stores: totalStores,
        total_zones_searched: totalZones,
        zones_with_stores: zonesWithStores,
        coverage_percentage: coveragePercentage,
        zones_filtered: filteredZoneIds,
        stores_per_zone: storesPerZone,
        zone_details: zoneDetails,
        stores_by_status: storesByStatus,
        stores_by_food_type: storesByFoodType,
        ondc_enabled_count: ondcEnabledCount,
        ondc_disabled_count: ondcDisabledCount,
        distance_statistics: {
          average: averageDistance,
          closest: closestStoreDistance,
          farthest: farthestStoreDistance,
        },
        distance_ranges: distanceRangeCounts,
        performance: {
          query_time_ms: queryTime,
        },
        filters_applied: filtersApplied,
      };

      return new ResponseDto(
        true,
        `Found ${totalStores} stores within ${totalZones} zone(s)`,
        200,
        {
          stores: storesInZones,
          summary,
        },
      );
    } catch (error) {
      this.logger.error('Error fetching public store list:', error);
      return new ResponseDto(
        false,
        error?.message || 'Failed to retrieve store list',
        500,
      );
    }
  }

}
