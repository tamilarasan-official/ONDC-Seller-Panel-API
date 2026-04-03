import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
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
import { CatalogTaxPolicyService } from 'src/catalog-tax-policy/catalog-tax-policy.service';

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
    @InjectRepository(StorePaymentMethod)
    private storePaymentMethodRepository: Repository<StorePaymentMethod>,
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
    private readonly configService: ConfigService,
    private readonly catalogTaxPolicyService: CatalogTaxPolicyService,
  ) { }

  private async validateStoreCommissionAgainstPolicy(
    orderCommissionPercentage?: number,
  ): Promise<void> {
    if (orderCommissionPercentage == null) return;

    const commission = Number(orderCommissionPercentage);
    if (!Number.isFinite(commission)) return;

    const policy = await this.catalogTaxPolicyService.getPolicyResponse();
    const requiredCommission = Number(policy.minSellerCommission);

    if (policy.fixedSellerCommission) {
      if (Math.abs(commission - requiredCommission) > 0.009) {
        throw new BadRequestException(
          new ResponseDto(
            false,
            `Order commission percentage must be exactly ${requiredCommission}% because Fixed seller commission is enabled in Rules & Defaults.`,
            400,
          ),
        );
      }
      return;
    }

    if (commission + 1e-9 < requiredCommission) {
      throw new BadRequestException(
        new ResponseDto(
          false,
          `Order commission percentage must be at least ${requiredCommission}% as per Rules & Defaults.`,
          400,
        ),
      );
    }
  }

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

      const paymentMethodsToBatch: StorePaymentMethod[] = [];
      // OPTIMIZED Phase 3: Collect deferred configs to process after transaction
      // This allows zone processing and webhooks to happen outside transaction lock
      const deferredConfigs: Array<{
        configId: number;
        storeId: number;
        zones: any[];
        isFoodStore: boolean;
        orgCode: string;
      }> = [];

      // OPTIMIZED Phase 4: Only create main store in transaction
      // Branch stores will be created in parallel after transaction commit
      const branchAddresses = storeAddresses.slice(1); // Collect branches for parallel creation later
      const mainAddressOnly = storeAddresses.slice(0, 1); // Only main store in loop

      for (const [index, address] of mainAddressOnly.entries()) {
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

        // OPTIMIZED Phase 2: Parallelize independent operations (address, timing, bank detail, delivery type)
        // These operations don't depend on each other, so we run them concurrently
        const parallelOpsStart = Date.now();

        // Prepare address operation
        const addressOpPromise = (async () => {
          if (!address) return null;
          const addressStart = Date.now();
          const storeAddress = queryRunner.manager.create(StoreAddress, {
            ...address,
            store,
          });
          // OPTIMIZED: Don't generate formatted_address during transaction (may trigger external API)
          // formatted_address will be generated post-transaction
          if (!storeAddress.formatted_address && address.address1) {
            // Defer formatted_address generation to avoid blocking transaction
            storeAddress.formatted_address = `${address.address1}${address.address2 ? ', ' + address.address2 : ''}${address.city ? ', ' + address.city : ''}${address.state ? ', ' + address.state : ''}${address.pincode ? ', ' + address.pincode : ''}`;
          }
          await queryRunner.manager.save(storeAddress);
          this.logger.log(`[PERF] Store ${index + 1}: Address saved in ${Date.now() - addressStart}ms`);
          return storeAddress;
        })();

        // Prepare bank detail operation
        const bankDetailOpPromise = (async () => {
          const bankDetailStart = Date.now();
          if (createStoreDto.bankDetail && index === 0) {
            storeBankDetail = queryRunner.manager.create(StoreBankDetail, {
              ...createStoreDto.bankDetail,
            });
            await queryRunner.manager.save(storeBankDetail);
            this.logger.log(`[PERF] Store ${index + 1}: Bank detail saved in ${Date.now() - bankDetailStart}ms`);
            store.bankDetail = storeBankDetail;
          } else if (storeBankDetail) {
            store.bankDetail = storeBankDetail;
          }
        })();

        // Prepare timing operation (includes available days and holidays)
        const timingOpPromise = (async () => {
          const timingStart = Date.now();
          let storeTiming: StoreTiming;

          if (createStoreDto.timing) {
            storeTiming = queryRunner.manager.create(StoreTiming, {
              ...createStoreDto.timing,
              store,
            });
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
            storeTiming = queryRunner.manager.create(StoreTiming, {
              ...timings,
              store,
            });
          }

          await queryRunner.manager.save(storeTiming);
          this.logger.log(`[PERF] Store ${index + 1}: StoreTiming saved in ${Date.now() - timingStart}ms`);
          store.timing = storeTiming;

          // Handle available days - OPTIMIZED: Use bulk insert for better performance
          const availableDaysToInsert = createStoreDto.timing?.available_days || [1, 2, 3, 4, 5, 6, 7];
          if (availableDaysToInsert && availableDaysToInsert.length > 0) {
            const availableDaysStart = Date.now();
            await BulkInsertUtil.bulkInsertAvailableDays(
              queryRunner.manager,
              store.id,
              availableDaysToInsert.map(day => Number(day)),
            );
            this.logger.log(`[PERF] Store ${index + 1}: AvailableDays bulk inserted in ${Date.now() - availableDaysStart}ms (${availableDaysToInsert.length} days)`);
          }

          // Handle holidays
          if (
            createStoreDto.timing?.holidays &&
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

          this.logger.log(`[PERF] Store ${index + 1}: Total timing creation completed in ${Date.now() - timingStart}ms`);
        })();

        // Wait for all independent operations to complete in parallel
        await Promise.all([addressOpPromise, bankDetailOpPromise, timingOpPromise]);
        this.logger.log(`[PERF] Store ${index + 1}: All parallel operations completed in ${Date.now() - parallelOpsStart}ms`);

        // OPTIMIZED Phase 2: Parallelize payment method + delivery type operations
        // Payment method is collected for batch save (deferred), delivery type can be prepared in parallel
        const paymentDeliveryStart = Date.now();

        // Prepare payment method (collect for batch save)
        const paymentMethod = queryRunner.manager.create(StorePaymentMethod, {
          cod: false,
          online: true,
          store: store,
        });
        paymentMethodsToBatch.push(paymentMethod);

        // Prepare delivery type operation in parallel
        const deliveryTypeOpPromise = (async () => {
          if (!createStoreDto.deliveryType) return;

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
        })();

        // Wait for delivery type operation
        await deliveryTypeOpPromise;
        this.logger.log(`[PERF] Store ${index + 1}: Payment + delivery type operations completed in ${Date.now() - paymentDeliveryStart}ms`);

        // OPTIMIZED Phase 3: Defer config creation and return early from loop
        // Config creation (especially zone processing) can trigger webhooks and external API calls
        // By collecting configs and deferring their processing to post-transaction,
        // we reduce transaction lock time significantly

        const configStart = Date.now();
        let storeConfigForDeferred: StoreConfig | null = null;
        let configDeferralDataForStore: any = null;

        if (createStoreDto.config && typeof createStoreDto.config === 'object') {
          this.logger.log(`[PERF] Store ${index + 1}: Creating config object (webhook processing deferred)`);
          const {
            pincodes = [],
            zones = [],
            ...configFields
          } = createStoreDto.config || {};

          // F&B overwrites commission from org defaults; other categories must match Rules & Defaults.
          if (!isFoodStore) {
            await this.validateStoreCommissionAgainstPolicy(
              createStoreDto.config.order_commission_percentage,
            );
          }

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

          // Store config for deferred webhook processing
          storeConfigForDeferred = storeConfig;

          // Handle pincodes with batch save (if provided) - keep in transaction
          // Webhooks will be deferred with zones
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

          // OPTIMIZED Phase 3: Defer zone processing to post-transaction
          // Zone processing is deferred outside the transaction lock to reduce blocking time
          // This is the biggest Phase 3 optimization - zones trigger webhooks and take time
          if (zones && zones.length > 0) {
            this.logger.log(`[PERF] Store ${index + 1}: Zone processing DEFERRED (will be processed post-transaction)`);
            // Store zones in deferred configs array - will be processed after transaction commit
            deferredConfigs.push({
              configId: storeConfig.id,
              storeId: store.id,
              zones,
              isFoodStore,
              orgCode: orgCode || 'valar',
            });
          }

          // Link config to store
          store.config = storeConfigForDeferred;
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

      // OPTIMIZED: Batch save all payment methods at once
      if (paymentMethodsToBatch.length > 0) {
        const paymentBatchStart = Date.now();
        await queryRunner.manager.save(StorePaymentMethod, paymentMethodsToBatch);
        this.logger.log(`[PERF] Payment methods batch saved in ${Date.now() - paymentBatchStart}ms (${paymentMethodsToBatch.length} methods)`);
      }

      const commitStart = Date.now();
      await queryRunner.commitTransaction();
      this.logger.log(`[PERF] Transaction committed in ${Date.now() - commitStart}ms`);
      this.logger.log(`[PERF] Total transaction time: ${Date.now() - storeLoopStart}ms`);

      // OPTIMIZED Phase 4: Create branch stores in parallel after main store commit
      // Branch stores don't depend on each other, so we can parallelize them
      if (branchAddresses.length > 0) {
        const parallelBranchStart = Date.now();
        this.logger.log(`[PERF] Starting parallel branch store creation for ${branchAddresses.length} branch(es)`);

        try {
          // OPTIMIZED: Collect branch UserStore mappings to save in batch after Promise.all completes
          // This avoids concurrent database operations that might exhaust connection pool
          const branchUserStoreMappings: UserStore[] = [];

          const branchCreationPromises = branchAddresses.map(async (branchAddress, branchIndex) => {
            const branchCreateStart = Date.now();
            this.logger.log(`[PERF] Branch ${branchIndex + 1}: Starting async branch creation function`);
            try {
              const branchStore = await this.createBranchStoreOutsideTransaction(
                branchAddress,
                branchIndex + 1, // branch index (starting from 1 since 0 is main)
                createStoreDto,
                mainStoreId!,
                category,
                isFoodStore,
                isGroceryStore,
                existingUser,
                user,
                orgCode,
                storeBankDetail,
                adminStoreUser,
                files,
              );

              this.logger.log(`[PERF] Branch ${branchIndex + 1} creation completed in ${Date.now() - branchCreateStart}ms`);
              createdStores.push(branchStore);

              // OPTIMIZED: Don't save UserStore here - collect for batch save after Promise.all
              // This prevents concurrent database operations and connection pool exhaustion
              this.logger.log(`[PERF] Branch ${branchIndex + 1}: Collected for UserStore batch mapping (existingUser: ${!!existingUser}, adminStoreUser: ${!!adminStoreUser})`);

              if (!existingUser && adminStoreUser) {
                this.logger.log(`[PERF] Branch ${branchIndex + 1}: Will map to newly created admin user (ID: ${adminStoreUser.id}) with store ID ${branchStore.id}`);
                const userStore = this.userStoreRepository.create({
                  user: adminStoreUser,
                  store: { id: branchStore.id } as any, // Use store ID only to avoid session issues
                });
                branchUserStoreMappings.push(userStore);
              } else if (existingUser) {
                this.logger.log(`[PERF] Branch ${branchIndex + 1}: Will map to existing user (ID: ${existingUser.id}) with store ID ${branchStore.id}`);
                const userStore = this.userStoreRepository.create({
                  user: existingUser,
                  store: { id: branchStore.id } as any, // Use store ID only to avoid session issues
                });
                branchUserStoreMappings.push(userStore);
              } else {
                this.logger.warn(`[PERF] Branch ${branchIndex + 1}: No user mapping - neither existingUser nor adminStoreUser is set`);
              }

              this.logger.log(`[PERF] Branch ${branchIndex + 1}: All async operations completed`);
              return branchStore;
            } catch (error) {
              this.logger.error(
                `[PERF] Error creating branch ${branchIndex + 1}: ${error.message}`,
                error
              );
              // Don't throw - allow other branches to continue
              // Return a marker indicating failure
              return null;
            }
          });

          this.logger.log(`[PERF] About to await Promise.all() for ${branchAddresses.length} branch(es)`);

          // Wrap Promise.all with a timeout to catch hanging operations
          const promiseAllPromise = Promise.all(branchCreationPromises);
          const timeoutPromise = new Promise<never>((_, reject) =>
            setTimeout(() => reject(new Error(`Promise.all() timeout after 30000ms`)), 30000)
          );

          const branchResults = await Promise.race([promiseAllPromise, timeoutPromise]);
          this.logger.log(`[PERF] Promise.all() completed, processing results...`);

          const successfulBranches = branchResults.filter((b) => b !== null);
          const failedBranches = branchResults.filter((b) => b === null).length;

          // OPTIMIZED: Batch save all collected branch UserStore mappings at once
          if (branchUserStoreMappings.length > 0) {
            const branchUserStoreSaveStart = Date.now();
            try {
              this.logger.log(`[PERF] About to batch save ${branchUserStoreMappings.length} branch UserStore mappings with store IDs: ${branchUserStoreMappings.map(m => `user_id=${m.user?.id || m.user},store_id=${m.store?.id || m.store}`).join(', ')}`);
              await this.userStoreRepository.save(branchUserStoreMappings);
              this.logger.log(`[PERF] Batch saved ${branchUserStoreMappings.length} branch UserStore mappings in ${Date.now() - branchUserStoreSaveStart}ms`);
            } catch (mappingError) {
              this.logger.error(`[PERF] Failed to batch save branch UserStore mappings after ${Date.now() - branchUserStoreSaveStart}ms: ${mappingError.message}`, mappingError);
              // Don't throw - mappings can be created later if needed
            }
          }

          this.logger.log(`[PERF] Parallel branch creation completed in ${Date.now() - parallelBranchStart}ms (${successfulBranches.length} succeeded, ${failedBranches} failed)`);

          if (failedBranches > 0) {
            this.logger.warn(`[PERF] ${failedBranches} branch(es) failed during parallel creation`);
          }
        } catch (error) {
          this.logger.error('[PERF] Error in parallel branch creation:', error.message);
          // Continue despite branch creation errors - main store is already created
        }
      }

      // OPTIMIZED Phase 3: Process deferred configs (zones) in parallel after transaction
      // Zones are now processed outside the transaction lock, reducing blocking significantly
      if (deferredConfigs.length > 0) {
        const deferralProcessStart = Date.now();
        setImmediate(async () => {
          this.logger.log(`[PERF] Starting deferred zone processing for ${deferredConfigs.length} config(s)`);

          try {
            await Promise.all(
              deferredConfigs.map(async (deferredConfig) => {
                const zoneProcessStart = Date.now();
                try {
                  await this.processZonesForConfig(
                    deferredConfig.configId,
                    deferredConfig.storeId,
                    deferredConfig.zones
                  );
                  this.logger.log(`[PERF] Deferred zones for config ${deferredConfig.configId} completed in ${Date.now() - zoneProcessStart}ms`);
                } catch (err) {
                  this.logger.error(
                    `[PERF] Error processing deferred zones for config ${deferredConfig.configId}:`,
                    err.message
                  );
                }
              })
            );
            this.logger.log(`[PERF] All deferred zone processing completed in ${Date.now() - deferralProcessStart}ms`);
          } catch (err) {
            this.logger.error('[PERF] Error in deferred config processing:', err.message);
          }
        });
      }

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

      // OPTIMIZED: Selective reload - only fetch essential relations
      // Removed: deliveryType (not used in response), limited to core relations only
      // This reduces query complexity and join operations
      const reloadStart = Date.now();
      this.logger.log(`[PERF] Starting store reload/validation for ${createdStores.length} store(s)`);

      // Use optimized query builder with minimal joins
      const validStores = await Promise.all(
        createdStores.map(async (store, idx) => {
          const singleReloadStart = Date.now();
          // OPTIMIZED: Removed deliveryType join (not needed for response) to reduce query complexity
          // This eliminates 1 unnecessary join operation per reload
          const reloadedStore = await this.storeRepository
            .createQueryBuilder('store')
            .leftJoinAndSelect('store.category', 'category')
            .leftJoinAndSelect('store.address', 'address')
            .leftJoinAndSelect('store.bankDetail', 'bankDetail')
            .leftJoinAndSelect('store.timing', 'timing')
            .leftJoinAndSelect('store.config', 'config')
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

  /**
   * OPTIMIZED Phase 4: Create a single branch store outside transaction
   * This method is called in parallel for each branch store after main store creation
   * Each branch creation runs independently with its own database operations
   */
  private async createBranchStoreOutsideTransaction(
    address: any,
    branchIndex: number,
    createStoreDto: CreateStoreDto,
    mainStoreId: number,
    category: Category | null,
    isFoodStore: boolean,
    isGroceryStore: boolean,
    existingUser: User | null,
    user: any,
    orgCode: string | undefined,
    storeBankDetail: StoreBankDetail | null,
    adminStoreUser: User | null,
    files: Express.Multer.File[] | undefined,
  ): Promise<Store> {
    const branchStoreStart = Date.now();
    const restDto = { ...createStoreDto };
    const { addresses: _, ...filteredDto } = restDto as any;

    // Prepare store object
    const storeData: any = {
      ...filteredDto,
      organization_code: orgCode || 'valar',
      store_role: 'branch',
      parent_store_id: mainStoreId,
      store_tags: createStoreDto.store_tags || [],
      created_by: user.id,
      category: category || undefined,
      owner_name: createStoreDto.owner_name,
      owner_email: createStoreDto.owner_email,
      owner_phone_number: createStoreDto.owner_phone_number,
    };

    // Create store using individual property assignment to avoid TypeScript inference issues
    const store = new Store();
    Object.assign(store, storeData);

    if (address.display_name) {
      store.display_name = address.display_name;
    } else {
      store.display_name = createStoreDto.name;
    }

    if (address.fssai_no) {
      store.fssai_no = address.fssai_no;
    }

    // Save store initially
    await this.storeRepository.save(store);
    this.logger.log(`[PERF] Branch ${branchIndex}: Store initial save completed`);

    // Create address in parallel with other operations
    const addressPromise = (async () => {
      if (!address) return null;
      const storeAddress = new StoreAddress();
      Object.assign(storeAddress, {
        ...address,
        store,
      });

      // Generate formatted address
      if (!storeAddress.formatted_address && address.address1) {
        storeAddress.formatted_address = `${address.address1}${address.address2 ? ', ' + address.address2 : ''}${address.city ? ', ' + address.city : ''}${address.state ? ', ' + address.state : ''}${address.pincode ? ', ' + address.pincode : ''}`;
      }

      await this.storeAddressRepository.save(storeAddress);
      this.logger.log(`[PERF] Branch ${branchIndex}: Address saved`);
      return storeAddress;
    })();

    // Create timing in parallel
    const timingPromise = (async () => {
      let storeTiming: StoreTiming;

      if (createStoreDto.timing) {
        storeTiming = new StoreTiming();
        Object.assign(storeTiming, {
          ...createStoreDto.timing,
          store,
        });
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
        storeTiming = new StoreTiming();
        Object.assign(storeTiming, {
          ...timings,
          store,
        });
      }

      await this.storeTimingRepository.save(storeTiming);
      this.logger.log(`[PERF] Branch ${branchIndex}: Timing saved`);

      // Handle available days
      const availableDaysToInsert = createStoreDto.timing?.available_days || [1, 2, 3, 4, 5, 6, 7];
      if (availableDaysToInsert && availableDaysToInsert.length > 0) {
        await BulkInsertUtil.bulkInsertAvailableDays(
          this.storeAvailableDayRepository.manager,
          store.id,
          availableDaysToInsert.map(day => Number(day)),
        );
        this.logger.log(`[PERF] Branch ${branchIndex}: Available days inserted`);
      }

      // Handle holidays
      if (createStoreDto.timing?.holidays && createStoreDto.timing.holidays.length > 0) {
        const storeHolidays = createStoreDto.timing.holidays.map((holiday) =>
          this.storeHolidayRepository.create({
            date: new Date(holiday),
            store,
          }),
        );
        await this.storeHolidayRepository.save(storeHolidays);
        this.logger.log(`[PERF] Branch ${branchIndex}: Holidays saved`);
      }

      return storeTiming;
    })();

    // Create bank detail if first store and not already created
    const bankPromise = (async () => {
      if (storeBankDetail) {
        store.bankDetail = storeBankDetail;
      }
    })();

    // Wait for all operations
    await Promise.all([addressPromise, timingPromise, bankPromise]);

    // Create config
    let storeConfig: StoreConfig;
    const config: any = {};

    if (isFoodStore || isGroceryStore) {
      config.is_ondc_enabled = false;
      config.is_auto_invoice = false;
      config.is_gst_inclusive = isFoodStore ? false : true;
      config.is_stock_check = isFoodStore ? false : true;
      config.is_pickup_available = false;
      config.minimum_purchase_amount = 100;
      config.order_preparation_time = isFoodStore ? 'PT10M' : 'PT1H';
      config.order_commission_percentage = orgCode === 'tazty' ? 8 : 5;
      config.delivery_type = 1;
      config.delivery_charge_type = orgCode === 'tazty' ? 2 : 1;
      config.delivery_charges_acquired_by = orgCode === 'tazty' ? 2 : 1;
      config.delivery_tat = isFoodStore ? 'PT30M' : 'PT24H';
      config.delivery_radius = 5;
    } else {
      config.is_ondc_enabled = false;
      config.is_auto_invoice = false;
      config.is_gst_inclusive = true;
      config.is_stock_check = true;
      config.is_pickup_available = false;
      config.minimum_purchase_amount = 100;
      config.order_preparation_time = 'PT24H';
      config.order_commission_percentage = orgCode === 'tazty' ? 8 : 5;
      config.delivery_type = 1;
      config.delivery_charge_type = orgCode === 'tazty' ? 2 : 1;
      config.delivery_charges_acquired_by = orgCode === 'tazty' ? 2 : 1;
      config.delivery_tat = 'PT24H';
      config.delivery_radius = 5;
    }

    storeConfig = new StoreConfig();
    Object.assign(storeConfig, {
      ...config,
      store,
    });

    await this.storeConfigRepository.save(storeConfig);
    this.logger.log(`[PERF] Branch ${branchIndex}: Config saved`);

    store.config = storeConfig;

    // Create product timings if food store
    if (isFoodStore) {
      const defaultProductTimings = [
        { name: 'Breakfast', start_time: '07:00', end_time: '10:00' },
        { name: 'Lunch', start_time: '12:00', end_time: '14:00' },
        { name: 'Snacks', start_time: '16:00', end_time: '18:00' },
        { name: 'Dinner', start_time: '18:00', end_time: '22:00' },
      ];

      await BulkInsertUtil.bulkInsertProductTimings(
        this.storeConfigProductTimingsRepository.manager,
        storeConfig.id,
        defaultProductTimings,
      );
      this.logger.log(`[PERF] Branch ${branchIndex}: Product timings created`);
    }

    // Create payment method
    const paymentMethod = new StorePaymentMethod();
    Object.assign(paymentMethod, {
      cod: false,
      online: true,
      store: store,
    });
    await this.storePaymentMethodRepository.save(paymentMethod);
    this.logger.log(`[PERF] Branch ${branchIndex}: Payment method created`);

    // Create delivery type if provided
    if (createStoreDto.deliveryType) {
      const deliveryType = new StoreDeliveryChargeType();
      Object.assign(deliveryType, {
        delivery_charge_type_id: createStoreDto.deliveryType.delivery_charge_type_id,
        is_threshold: createStoreDto.deliveryType.is_threshold || false,
        threshold_amount: createStoreDto.deliveryType.threshold_amount || 0,
        store: store,
      });

      await this.storeDeliveryChargeTypeRepository.save(deliveryType);

      if (createStoreDto.deliveryType.deliveryCharges && createStoreDto.deliveryType.deliveryCharges.length > 0) {
        const deliveryCharges = createStoreDto.deliveryType.deliveryCharges.map((chargeDto) =>
          this.storeDeliveryChargeRepository.create({
            ...chargeDto,
            deliveryChargeType: deliveryType,
          }),
        );
        await this.storeDeliveryChargeRepository.save(deliveryCharges);
      }

      store.deliveryType = deliveryType;
      this.logger.log(`[PERF] Branch ${branchIndex}: Delivery type created`);
    }

    // Final save
    const savedStore = await this.storeRepository.save(store);
    this.logger.log(`[PERF] Branch ${branchIndex}: Final save completed in ${Date.now() - branchStoreStart}ms`);

    return savedStore;
  }

  /**
   * SHARED HELPER 1: Create store entity with common properties
   * Used by both create() and registration() methods
   */
  private async createStoreEntity(
    storeData: any,
    manager: EntityManager,
    category: Category | null,
  ): Promise<Store> {
    const store = manager.create(Store, storeData);

    // Use pre-fetched category
    if (category) {
      store.category = category;
    }

    // Set display_name from address or fallback to name
    if (storeData.display_name) {
      store.display_name = storeData.display_name;
    } else if (!store.display_name) {
      store.display_name = storeData.name;
    }

    // Set fssai_no if provided
    if (storeData.fssai_no) {
      store.fssai_no = storeData.fssai_no;
    }

    // Save store initially to get valid ID (needed for foreign keys)
    await manager.save(store);
    return store;
  }

  /**
   * SHARED HELPER 2: Setup store address and timing with available days and holidays
   * Used by both create() and registration() methods
   */
  private async setupStoreAddressAndTiming(
    store: Store,
    address: any,
    timing: any,
    isFoodStore: boolean,
    manager: EntityManager,
  ): Promise<{ storeAddress: StoreAddress | null; storeTiming: StoreTiming }> {
    // Collect all entities to save
    const entitiesToSave: any[] = [];
    const stepStart = Date.now();

    // Create address if provided
    let storeAddress: StoreAddress | null = null;
    if (address) {
      storeAddress = manager.create(StoreAddress, {
        ...address,
        store,
      });

      // Generate formatted_address if not provided
      if (!storeAddress.formatted_address && address.address1) {
        storeAddress.formatted_address = `${address.address1}${address.address2 ? ', ' + address.address2 : ''
          }${address.city ? ', ' + address.city : ''}${address.state ? ', ' + address.state : ''
          }${address.pincode ? ', ' + address.pincode : ''}`;
      }

      entitiesToSave.push(storeAddress);
    }
    this.logger.debug(`[PERF-DETAIL] Address entity created in ${Date.now() - stepStart}ms`);

    // Create timing
    let storeTiming: StoreTiming;
    if (timing) {
      storeTiming = manager.create(StoreTiming, {
        ...timing,
        store,
      });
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
      storeTiming = manager.create(StoreTiming, {
        ...timings,
        store,
      });
    }

    entitiesToSave.push(storeTiming);
    this.logger.debug(`[PERF-DETAIL] Timing entity created in ${Date.now() - stepStart}ms`);

    // Handle available days - OPTIMIZED: Use raw SQL bulk insert instead of manager.create()
    const availableDaysToInsert = timing?.available_days || [1, 2, 3, 4, 5, 6, 7];
    if (availableDaysToInsert && availableDaysToInsert.length > 0) {
      const availableDaysStart = Date.now();
      // Use raw SQL for ~100x faster bulk insert (1.9s per item → <1ms per batch)
      await BulkInsertUtil.bulkInsertAvailableDays(
        manager,
        store.id,
        availableDaysToInsert.map(day => Number(day)),
      );
      this.logger.debug(`[PERF-DETAIL] All ${availableDaysToInsert.length} available days bulk inserted in ${Date.now() - availableDaysStart}ms`);
    }

    // Handle holidays
    if (timing?.holidays && timing.holidays.length > 0) {
      const storeHolidays = timing.holidays.map((holiday) =>
        manager.create(StoreHoliday, {
          date: new Date(holiday),
          store,
        }),
      );
      entitiesToSave.push(...storeHolidays);
      this.logger.debug(`[PERF-DETAIL] Created ${storeHolidays.length} holidays in ${Date.now() - stepStart}ms`);
    }

    // BATCH SAVE: Save all entities at once (avoid multiple database round trips)
    if (entitiesToSave.length > 0) {
      const batchSaveStart = Date.now();
      await manager.save(entitiesToSave);
      this.logger.debug(`[PERF-DETAIL] Batch saved ${entitiesToSave.length} entities (address, timing, available_days, holidays) in ${Date.now() - batchSaveStart}ms`);
    }

    return { storeAddress, storeTiming };
  }

  /**
   * SHARED HELPER 3: Setup payment method and delivery charge type
   * Used by both create() and registration() methods
   */
  private async setupPaymentAndDelivery(
    store: Store,
    deliveryTypeDto: any,
    manager: EntityManager,
  ): Promise<{ paymentMethod: StorePaymentMethod; deliveryType?: StoreDeliveryChargeType }> {
    const entitiesToSave: any[] = [];

    // Create payment method (default COD disabled, Online enabled)
    const paymentMethod = manager.create(StorePaymentMethod, {
      cod: false,
      online: true,
      store,
    });
    entitiesToSave.push(paymentMethod);

    // Create delivery type if provided
    let deliveryType: StoreDeliveryChargeType | undefined;
    if (deliveryTypeDto) {
      deliveryType = manager.create(StoreDeliveryChargeType, {
        delivery_charge_type_id: deliveryTypeDto.delivery_charge_type_id,
        is_threshold: deliveryTypeDto.is_threshold || false,
        threshold_amount: deliveryTypeDto.threshold_amount || 0,
        store,
      });
      entitiesToSave.push(deliveryType);

      // Handle delivery charges
      if (
        deliveryTypeDto.deliveryCharges &&
        deliveryTypeDto.deliveryCharges.length > 0
      ) {
        const deliveryCharges = deliveryTypeDto.deliveryCharges.map((chargeDto) =>
          manager.create(StoreDeliveryCharge, {
            amount: chargeDto.amount,
            state: chargeDto.state,
            city: chargeDto.city,
            minimum: chargeDto.minimum,
            maximum: chargeDto.maximum,
            deliveryChargeType: deliveryType,
          }),
        );
        entitiesToSave.push(...deliveryCharges);
      }
    }

    // BATCH SAVE: Save all entities at once (avoid multiple database round trips)
    if (entitiesToSave.length > 0) {
      await manager.save(entitiesToSave);
    }

    return { paymentMethod, deliveryType };
  }

  /**
   * SHARED HELPER 4: Setup store config with defaults
   * Used by both create() and registration() methods
   * Returns { storeConfig, deferredZones } for deferred processing
   */
  private async setupStoreConfig(
    store: Store,
    configDto: any,
    isFoodStore: boolean,
    isGroceryStore: boolean,
    orgCode: string,
    manager: EntityManager,
  ): Promise<{ storeConfig: StoreConfig; deferredZones: any[] }> {
    let deferredZones: any[] = [];
    const stepStart = Date.now();

    if (configDto && typeof configDto === 'object') {
      const { pincodes = [], zones = [], ...configFields } = configDto || {};

      // Apply defaults for food/grocery stores
      if (isFoodStore || isGroceryStore) {
        configFields.is_ondc_enabled = configFields.is_ondc_enabled ?? false;
        configFields.is_auto_invoice = configFields.is_auto_invoice ?? false;
        configFields.is_gst_inclusive = isFoodStore ? false : true;
        configFields.is_stock_check = isFoodStore ? false : true;
        configFields.is_pickup_available = configFields.is_pickup_available ?? false;
        configFields.minimum_purchase_amount = configFields.minimum_purchase_amount ?? 100;
        configFields.order_preparation_time = isFoodStore ? 'PT10M' : 'PT1H';
        configFields.order_commission_percentage = orgCode === 'tazty' ? 8 : 5;
        configFields.delivery_type = configFields.delivery_type ?? 1;
        configFields.delivery_charge_type = orgCode === 'tazty' ? 2 : 1;
        configFields.delivery_charges_acquired_by = orgCode === 'tazty' ? 2 : 1;
        configFields.delivery_tat = isFoodStore ? 'PT30M' : 'PT24H';
        configFields.delivery_radius = configFields.delivery_radius ?? 5;
      }

      const storeConfig = manager.create(StoreConfig, {
        ...configFields,
        store,
      });
      // SAVE FIRST: StoreConfig must be saved before child entities can reference it
      const savedConfig = await manager.save(storeConfig);
      this.logger.debug(`[PERF-DETAIL] Store config created in ${Date.now() - stepStart}ms`);
      const entitiesToSaveAfterConfig: any[] = [];

      // Handle pincodes
      if (pincodes && pincodes.length > 0) {
        const pincodeEntities = pincodes.map((pincode) =>
          manager.create(StoreConfigPincode, {
            config: savedConfig,
            pincode,
          }),
        );
        entitiesToSaveAfterConfig.push(...pincodeEntities);
        this.logger.debug(`[PERF-DETAIL] Created ${pincodeEntities.length} pincodes in ${Date.now() - stepStart}ms`);
      }

      // Store zones for deferred processing (outside transaction)
      if (zones && zones.length > 0) {
        deferredZones = zones;
        this.logger.debug(`[PERF-DETAIL] Deferred ${zones.length} zones for post-transaction processing`);
      }

      // Handle product timings for food stores - OPTIMIZED: Use raw SQL bulk insert
      if (isFoodStore) {
        const defaultProductTimings = [
          { name: 'Breakfast', start_time: '07:00:00', end_time: '10:00:00' },
          { name: 'Lunch', start_time: '12:00:00', end_time: '14:00:00' },
          { name: 'Snacks', start_time: '16:00:00', end_time: '18:00:00' },
          { name: 'Dinner', start_time: '18:00:00', end_time: '20:00:00' },
        ];
        const timingsCreateStart = Date.now();
        // Use raw SQL for ~100x faster bulk insert (2.2s per item → <1ms per batch)
        await BulkInsertUtil.bulkInsertProductTimings(
          manager,
          savedConfig.id,
          defaultProductTimings,
        );
        this.logger.debug(`[PERF-DETAIL] All ${defaultProductTimings.length} product timings bulk inserted in ${Date.now() - timingsCreateStart}ms`);
      }

      // BATCH SAVE child entities (pincodes only - timings now use raw SQL)
      if (entitiesToSaveAfterConfig.length > 0) {
        const batchSaveStart = Date.now();
        await manager.save(entitiesToSaveAfterConfig);
        this.logger.debug(`[PERF-DETAIL] Batch saved ${entitiesToSaveAfterConfig.length} config child entities in ${Date.now() - batchSaveStart}ms`);
      }

      return { storeConfig: savedConfig, deferredZones };
    } else {
      // Create default config
      const config: any = {};
      if (isFoodStore || isGroceryStore) {
        config.is_ondc_enabled = false;
        config.is_auto_invoice = false;
        config.is_gst_inclusive = isFoodStore ? false : true;
        config.is_stock_check = isFoodStore ? false : true;
        config.is_pickup_available = false;
        config.minimum_purchase_amount = 100;
        config.order_preparation_time = isFoodStore ? 'PT10M' : 'PT1H';
        config.order_commission_percentage = orgCode === 'tazty' ? 8 : 5;
        config.delivery_type = 1;
        config.delivery_charge_type = orgCode === 'tazty' ? 2 : 1;
        config.delivery_charges_acquired_by = orgCode === 'tazty' ? 2 : 1;
        config.delivery_tat = isFoodStore ? 'PT30M' : 'PT24H';
        config.delivery_radius = 5;
      } else {
        config.is_ondc_enabled = false;
        config.is_auto_invoice = false;
        config.is_gst_inclusive = true;
        config.is_stock_check = true;
        config.is_pickup_available = false;
        config.minimum_purchase_amount = 100;
        config.order_preparation_time = 'PT24H';
        config.order_commission_percentage = orgCode === 'tazty' ? 8 : 5;
        config.delivery_type = 1;
        config.delivery_charge_type = orgCode === 'tazty' ? 2 : 1;
        config.delivery_charges_acquired_by = orgCode === 'tazty' ? 2 : 1;
        config.delivery_tat = 'PT24H';
        config.delivery_radius = 5;
      }

      const storeConfig = manager.create(StoreConfig, {
        ...config,
        store,
      });
      // SAVE FIRST: StoreConfig must be saved before child entities can reference it
      const savedConfig = await manager.save(storeConfig);
      this.logger.debug(`[PERF-DETAIL] Default store config created in ${Date.now() - stepStart}ms`);
      const entitiesToSaveAfterConfig: any[] = [];

      // Handle product timings for food stores - OPTIMIZED: Use raw SQL bulk insert
      if (isFoodStore) {
        const defaultProductTimings = [
          { name: 'Breakfast', start_time: '07:00:00', end_time: '10:00:00' },
          { name: 'Lunch', start_time: '12:00:00', end_time: '14:00:00' },
          { name: 'Snacks', start_time: '16:00:00', end_time: '18:00:00' },
          { name: 'Dinner', start_time: '18:00:00', end_time: '20:00:00' },
        ];
        const timingsCreateStart = Date.now();
        // Use raw SQL for ~100x faster bulk insert (2.2s per item → <1ms per batch)
        await BulkInsertUtil.bulkInsertProductTimings(
          manager,
          savedConfig.id,
          defaultProductTimings,
        );
        this.logger.debug(`[PERF-DETAIL] All ${defaultProductTimings.length} default product timings bulk inserted in ${Date.now() - timingsCreateStart}ms`);
      }

      // BATCH SAVE child entities (non-timing items like pincodes)
      if (entitiesToSaveAfterConfig.length > 0) {
        const batchSaveStart = Date.now();
        await manager.save(entitiesToSaveAfterConfig);
        this.logger.debug(`[PERF-DETAIL] Batch saved ${entitiesToSaveAfterConfig.length} default config child entities in ${Date.now() - batchSaveStart}ms`);
      }

      return { storeConfig: savedConfig, deferredZones };
    }
  }

  async registration(
    createStoreDto: RegisterStoreDto,
    files: Express.Multer.File[],
    orgCode?: string,
  ) {
    const startTime = Date.now();
    this.logger.log(`[PERF] Registration started at ${new Date().toISOString()}`);

    const queryRunner = this.dataSource.createQueryRunner();
    const connectStart = Date.now();
    await queryRunner.connect();
    this.logger.log(`[PERF] Query runner connected in ${Date.now() - connectStart}ms`);

    const transactionStart = Date.now();
    await queryRunner.startTransaction();
    this.logger.log(`[PERF] Transaction started in ${Date.now() - transactionStart}ms`);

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
      const categoryStart = Date.now();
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
      this.logger.log(`[PERF] Category fetched in ${Date.now() - categoryStart}ms`);

      // Validate user_id exists in database before using as created_by
      const userValidationStart = Date.now();
      if (user_id) {
        const userExists = await queryRunner.manager.findOne(User, { where: { id: user_id } });
        if (!userExists) {
          throw new BadRequestException(
            new ResponseDto(
              false,
              `User ID ${user_id} does not exist`,
              400,
            ),
          );
        }
      }
      this.logger.log(`[PERF] User validation completed in ${Date.now() - userValidationStart}ms`);

      const createdStores: Store[] = [];
      let storeBankDetail: StoreBankDetail | null = null;
      let storeKYCDocument: StoreKYCDocument | null = null;
      let mainStoreId: number | null = null;
      const userStoreMappings: UserStore[] = []; // Batch save UserStore mappings

      const storeLoopStart = Date.now();

      for (const [index, storeAddress] of storeAddresses.entries()) {
        const storeIterationStart = Date.now();
        this.logger.log(`[PERF] Starting store ${index + 1}/${storeAddresses.length}`);

        restDto.store_role = storeAddress.address_type || (index === 0 ? 'main' : 'branch');
        restDto.store_tags = createStoreDto.store_tags || [];
        // Set required fields BEFORE calling helper (helper saves immediately)
        (restDto as any).organization_code = orgCode || 'valar';
        (restDto as any).created_by = user_id;

        // Use SHARED HELPER 1: createStoreEntity
        const createEntityStart = Date.now();
        const store = await this.createStoreEntity(
          restDto,
          queryRunner.manager,
          category
        );
        this.logger.log(`[PERF] Store ${index + 1}: Entity created in ${Date.now() - createEntityStart}ms`);

        // Set parent_store_id for branch stores and track main store ID
        const address_type = storeAddress.address_type || (index === 0 ? 'main' : 'branch');
        if (address_type === 'main' && index === 0) {
          mainStoreId = store.id;
        } else if (address_type === 'branch' && index > 0 && mainStoreId) {
          store.parent_store_id = mainStoreId;
          await queryRunner.manager.save(store);
        }

        // Step 1: Address and Timing setup
        const addressTimingStart = Date.now();
        await this.setupStoreAddressAndTiming(
          store,
          storeAddress,
          createStoreDto.timing,
          isFoodStore,
          queryRunner.manager
        );
        this.logger.log(`[PERF] Store ${index + 1}: Address & Timing setup in ${Date.now() - addressTimingStart}ms`);

        // Step 2: Bank detail setup (only save once per store)
        const bankStart = Date.now();
        if (createStoreDto.bankDetail && index === 0) {
          storeBankDetail = queryRunner.manager.create(StoreBankDetail, {
            ...createStoreDto.bankDetail,
          });
          await queryRunner.manager.save(storeBankDetail);
        }

        if (storeBankDetail) {
          store.bankDetail = storeBankDetail;
        }
        this.logger.log(`[PERF] Store ${index + 1}: Bank detail setup in ${Date.now() - bankStart}ms`);

        // Step 3: Payment and Delivery setup
        const paymentStart = Date.now();
        const { paymentMethod, deliveryType } = await this.setupPaymentAndDelivery(
          store,
          createStoreDto.deliveryType,
          queryRunner.manager
        );

        if (deliveryType) {
          store.deliveryType = deliveryType;
        }
        this.logger.log(`[PERF] Store ${index + 1}: Payment & Delivery setup in ${Date.now() - paymentStart}ms`);

        // Step 4: Config setup
        const configStart = Date.now();
        const { storeConfig } = await this.setupStoreConfig(
          store,
          createStoreDto.config,
          isFoodStore,
          isGroceryStore,
          orgCode || 'valar',
          queryRunner.manager
        );

        if (storeConfig) {
          store.config = storeConfig;
        }
        this.logger.log(`[PERF] Store ${index + 1}: Config setup in ${Date.now() - configStart}ms`);

        // Step 5: File uploads (if any)
        const fileStart = Date.now();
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
        } else if (storeKYCDocument && index > 0) {
          // Assign existing KYC document to other stores when no files uploaded
          store.kycDocument = storeKYCDocument;
        }
        if (files?.length) {
          this.logger.log(`[PERF] Store ${index + 1}: File uploads in ${Date.now() - fileStart}ms`);
        }

        // SINGLE SAVE: Save store with all relations at once (avoid multiple saves)
        const finalSaveStart = Date.now();
        const savedStore = await queryRunner.manager.save(store);
        this.logger.log(`[PERF] Store ${index + 1}: Final save completed in ${Date.now() - finalSaveStart}ms`);
        this.logger.log(`[PERF] Store ${index + 1}: TOTAL time for this store: ${Date.now() - storeIterationStart}ms`);
        createdStores.push(savedStore);

        // Collect UserStore mappings for batch save (don't save individually to avoid lock contention)
        const userStore = queryRunner.manager.create(UserStore, {
          user: { id: user_id },
          store: savedStore,
        });
        userStoreMappings.push(userStore);
      }

      this.logger.log(`[PERF] Store loop completed in ${Date.now() - storeLoopStart}ms`);

      // BATCH SAVE: All UserStore mappings at once (better performance than individual saves)
      const userStoreBatchStart = Date.now();
      if (userStoreMappings.length > 0) {
        await queryRunner.manager.save(UserStore, userStoreMappings);
      }
      this.logger.log(`[PERF] UserStore batch saved in ${Date.now() - userStoreBatchStart}ms`);

      const commitStart = Date.now();
      await queryRunner.commitTransaction();
      this.logger.log(`[PERF] Transaction committed in ${Date.now() - commitStart}ms`);
      this.logger.log(`[PERF] Total transaction time: ${Date.now() - storeLoopStart}ms`);

      // Update user after transaction
      // const plainPassword = Math.random().toString(36).slice(-8);
      const userUpdateStart = Date.now();
      const plainPassword = this.userService.generateSecurePassword(6);
      const hashedPassword = await bcrypt.hash(plainPassword, 10);

      const userData = {
        password: hashedPassword,
        stores: createdStores.map(s => s.id),
        status: 'active'
      };

      await this.userService.update(createStoreDto.user_id, userData);
      this.logger.log(`[PERF] User update completed in ${Date.now() - userUpdateStart}ms`);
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

      const totalTime = Date.now() - startTime;
      this.logger.log(`[PERF] ========== Registration COMPLETED in ${totalTime}ms (${(totalTime / 1000).toFixed(2)}s) ==========`);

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
        show_unpaid_orders: this.configService.get<boolean>('SHOW_UNPAID_ORDERS', false),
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
      const addressUpdatePromise = (async () => {
        if (!updateStoreDto.address) return;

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
      })();

      // Update Store Timing in parallel
      const timingUpdatePromise = (async () => {
        if (!updateStoreDto.timing) return;

        const timingDto = updateStoreDto.timing;
        const storeTiming =
          store.timing || this.storeTimingRepository.create({ store });
        Object.assign(storeTiming, timingDto);
        await this.storeTimingRepository.save(storeTiming);

        // OPTIMIZED Phase 2: Parallelize available days and holidays updates
        const dayHolidayOpsStart = Date.now();

        const availableDaysPromise = (async () => {
          if (!timingDto.available_days) return;
          await this.storeAvailableDayRepository.delete({
            store: { id: store.id },
          });
          const availableDays = timingDto.available_days.map(
            (day) =>
              this.storeAvailableDayRepository.create({
                day: Number(day),
                store,
              }),
          );
          await this.storeAvailableDayRepository.save(availableDays);
        })();

        const holidaysPromise = (async () => {
          if (!timingDto.holidays) return;
          await this.storeHolidayRepository.delete({ store: { id: store.id } });
          const storeHolidays = timingDto.holidays.map((holiday) =>
            this.storeHolidayRepository.create({
              date: new Date(holiday),
              store,
            }),
          );
          await this.storeHolidayRepository.save(storeHolidays);
        })();

        // Wait for both available days and holidays operations to complete
        await Promise.all([availableDaysPromise, holidaysPromise]);
      })();

      // Update Delivery Type in parallel
      const deliveryTypeUpdatePromise = (async () => {
        if (!updateStoreDto.deliveryType) return;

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
      })();

      // Update Bank Details in parallel
      const bankDetailUpdatePromise = (async () => {
        if (!updateStoreDto.bankDetail) return;

        const bankDetail =
          store.bankDetail || this.storeBankDetailRepository.create({});
        Object.assign(bankDetail, updateStoreDto.bankDetail);
        await this.storeBankDetailRepository.save(bankDetail);

        // Update store to reference the bank detail
        store.bankDetail = bankDetail;
        await this.storeRepository.save(store);
      })();

      // Update fssai_no if provided
      if (updateStoreDto.fssai_no) {
        store.fssai_no = updateStoreDto.fssai_no;
      }

      // Update Config (keep sequential due to product timings dependency)
      if (updateStoreDto.config) {
        await this.validateStoreCommissionAgainstPolicy(
          updateStoreDto.config.order_commission_percentage,
        );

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

          // OPTIMIZED: Pre-fetch ALL location data for ALL zones/cities upfront
          // This avoids N queries in the zone update loop
          const allZoneCityPairs: Array<{ state: string; city: string }> = [];
          updateStoreDto.config.zones.forEach(zone => {
            if (zone.cities && zone.cities.length > 0) {
              zone.cities.forEach(city => {
                if (!city.pincodes || city.pincodes.length === 0) {
                  allZoneCityPairs.push({
                    state: zone.state.toUpperCase(),
                    city: city.name.toUpperCase(),
                  });
                }
              });
            }
          });

          // Single batch query for ALL location data needed
          let allLocationData = new Map<string, string[]>();
          if (allZoneCityPairs.length > 0) {
            const locations = await this.locationRepository.find({
              where: allZoneCityPairs.map(pair => ({
                state: pair.state,
                city: pair.city,
              })),
              select: ['state', 'city', 'pincode'],
            });

            // Organize by state:city key
            locations.forEach(loc => {
              const key = `${loc.state}:${loc.city}`;
              if (!allLocationData.has(key)) {
                allLocationData.set(key, []);
              }
              allLocationData.get(key)!.push(loc.pincode);
            });
          }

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
                      // Use pre-fetched location data instead of querying again
                      const key = `${zone.state.toUpperCase()}:${city.name.toUpperCase()}`;
                      pincodes = allLocationData.get(key) || [];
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

  /**
   * OPTIMIZED Phase 3: Process zones for config after transaction commit
   * This method handles zone creation and webhook processing outside the transaction lock
   * Zones are processed in parallel using Promise.all() for maximum efficiency
   */
  private async processZonesForConfig(
    configId: number,
    storeId: number,
    zones: any[]
  ): Promise<void> {
    const zoneProcessingStart = Date.now();
    this.logger.log(`[PERF-DEFERRED] Starting zone processing for config ${configId} (${zones.length} zones)`);

    try {
      // Pre-fetch ALL location data for ALL zones/cities upfront
      // This avoids N queries in the zone loop
      const allZoneCityPairs: Array<{ state: string; city: string }> = [];
      zones.forEach(zone => {
        if (zone.cities && zone.cities.length > 0) {
          zone.cities.forEach(city => {
            if (!city.pincodes || city.pincodes.length === 0) {
              allZoneCityPairs.push({
                state: zone.state.toUpperCase(),
                city: city.name.toUpperCase(),
              });
            }
          });
        }
      });

      // Single batch query for ALL location data needed
      let allLocationData = new Map<string, string[]>();
      if (allZoneCityPairs.length > 0) {
        const locationQueryStart = Date.now();
        this.logger.log(`[PERF-DEFERRED] Batch-fetching pincodes for ${allZoneCityPairs.length} state/city combinations`);

        const locations = await this.locationRepository.find({
          where: allZoneCityPairs.map(pair => ({
            state: pair.state,
            city: pair.city,
          })),
          select: ['state', 'city', 'pincode'],
        });

        // Organize by state:city key
        locations.forEach(loc => {
          const key = `${loc.state}:${loc.city}`;
          if (!allLocationData.has(key)) {
            allLocationData.set(key, []);
          }
          allLocationData.get(key)!.push(loc.pincode);
        });
        this.logger.log(`[PERF-DEFERRED] Batch location query completed in ${Date.now() - locationQueryStart}ms`);
      }

      // Get the config reference
      const storeConfig = await this.storeConfigRepository.findOne({
        where: { id: configId },
      });

      if (!storeConfig) {
        this.logger.warn(`[PERF-DEFERRED] Config ${configId} not found, skipping zone processing`);
        return;
      }

      // Create zone entities in parallel
      const zoneEntities = await Promise.all(
        zones.map(async (zone, zoneIdx) => {
          const singleZoneStart = Date.now();
          const zoneEntity = this.storeConfigZoneRepository.create({
            config: storeConfig,
            state: zone.state,
          });

          // Handle zone cities with batch save
          if (zone.cities && zone.cities.length > 0) {
            let citiesPincodes: { [cityName: string]: string[] } = {};

            // Use pre-fetched location data instead of querying again
            const citiesWithoutPincodes = zone.cities.filter(
              (city) => !city.pincodes || city.pincodes.length === 0,
            );

            // Map pre-fetched pincodes to cities (no additional queries needed)
            citiesWithoutPincodes.forEach(city => {
              const key = `${zone.state.toUpperCase()}:${city.name.toUpperCase()}`;
              const pincodes = allLocationData.get(key) || [];
              citiesPincodes[city.name] = [...new Set(pincodes)];
            });

            const cityEntities = zone.cities.map((city) =>
              this.storeConfigZoneCityRepository.create({
                name: city.name,
                pincodes: city.pincodes || citiesPincodes[city.name] || [],
                charge_mode: city.charge_mode || 'FREE',
                fixed_charge: city.fixed_charge || 0,
                zone: zoneEntity,
              }),
            );
            zoneEntity.cities = cityEntities;
          }

          this.logger.log(`[PERF-DEFERRED] Zone ${zoneIdx + 1} entity created in ${Date.now() - singleZoneStart}ms`);
          return zoneEntity;
        }),
      );

      // Save zones in batch (cities will be cascade saved)
      const zoneSaveStart = Date.now();
      await this.storeConfigZoneRepository.save(zoneEntities);
      this.logger.log(`[PERF-DEFERRED] All zones saved in ${Date.now() - zoneSaveStart}ms`);
      this.logger.log(`[PERF-DEFERRED] Total deferred zone processing completed in ${Date.now() - zoneProcessingStart}ms`);
    } catch (err) {
      this.logger.error(
        `[PERF-DEFERRED] Error processing zones for config ${configId}:`,
        err.message
      );
      throw err;
    }
  }

}
