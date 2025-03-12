import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { CreateStoreDto } from './dto/create-store.dto';
import { UpdateStoreDto } from './dto/update-store.dto';
import { InjectRepository } from '@nestjs/typeorm';
import { Category } from 'src/category/entities/category.entity';
import { DataSource, QueryFailedError, Repository } from 'typeorm';
import { Store } from './entities/store.entity';
import { ResponseDto } from 'src/shared/response.dto';
import { StoreAddress } from './entities/store-address.entity';
import { StoreBankDetail } from './entities/store-bank-detail.entity';
import { StoreKYCDocument } from './entities/store-kyc-document.entity';
import { StoreTiming } from './entities/store-timing.entity';
import { StoreAvailableDay } from './entities/store-available-day.entity';
import { StoreHoliday } from './entities/store-holiday.entity';
import { DAYS, DELIVERY_TYPES } from 'src/config/constants';
import { StoreConfig } from './entities/store-config.entity';
import { StoreConfigPincode } from './entities/store-config-pincode.entity';
import path from 'path';
import { mkdir, writeFile } from 'fs/promises';
import { MailService } from 'src/shared/mail.service';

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
    
  ) {}

  async create(createStoreDto: CreateStoreDto, files: Express.Multer.File[]) {
    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();
  
    try {
      const store = queryRunner.manager.create(Store, {
        ...createStoreDto,
        config: createStoreDto.config ? {
          ...createStoreDto.config,
          pincodes: createStoreDto.config.pincodes?.map(pincode => ({ pincode }))
        } : undefined
      });
  
      if (createStoreDto.address) {
        const existingAddress = await queryRunner.manager
          .createQueryBuilder(StoreAddress, 'storeAddress')
          .where('storeAddress.phone_number = :phone_number', {
            phone_number: createStoreDto.address.phone_number,
          })
          .setLock('pessimistic_read') 
          .getOne();
  
        if (existingAddress) {
          throw new BadRequestException(
            new ResponseDto(
              false,
              `Phone number ${createStoreDto.address.phone_number} is already in use`,
              400,
            ),
          );
        }
      }
  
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
      }
  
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
      
      await this.mailService.storeCreation(createStoreDto.address.email, createStoreDto.name);
      
      return this.findOne(store.id);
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
  ): Promise<ResponseDto<any>> {
    const [stores, total] = await this.storeRepository.findAndCount({
      relations: [
        'category',
        'address',
        'config',
        'config.pincodes',
        'bankDetail',
        'kycDocument',
        'availableDays',
        'timing',
        'holidays',
      ],
      skip: (page - 1) * limit,
      take: limit,
      order: { id: 'DESC' },
    });

    const updatedStores = stores.map((store) => ({
      ...store,
      availableDays: store.availableDays.map((availableDay) => ({
        id: availableDay.id,
        day: DAYS.find(day => day.id === availableDay.day)?.name,
      })),
    }));

    return new ResponseDto(true, 'Stores retrieved successfully', 200, {
      stores: updatedStores,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    });
  }

  async findOne(id: number) {
    const store = await this.storeRepository.findOne({
      where: { id },
      relations: [
        'category',
        'address',
        'bankDetail',
        'availableDays',
        'kycDocument',
        'holidays',
        'timing',
        'config',
        'config.pincodes',
      ],
    });

    if (!store) {
      throw new NotFoundException(
        new ResponseDto(false, `Store with ID ${id} not found`, 404),
      );
    }

    store.availableDays = store.availableDays.map((availableDay) => ({
      ...availableDay,
      dayName: DAYS.find(day => day.id === availableDay.day)?.name,
    }));

    if (store.config) {
      store.config.delivery_type = DELIVERY_TYPES.find(
      (type) => type.id === store.config.delivery_type
      )?.name as unknown as number;
    }
    return new ResponseDto(true, 'Store retrieved successfully', 200, store);
  }

 
  async updateStore(
    storeId: number,
    updateStoreDto: UpdateStoreDto,
    files: Express.Multer.File[],
  ) {
    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();
  
    try {
      const store = await this.storeRepository.findOne({
        where: { id: storeId },
        relations: [
          'category',
          'address',
          'config',
          'bankDetail',
          'timing',
          'kycDocument',
          'availableDays',
          'holidays',
          'config.pincodes',
        ],
      });
  
      if (!store) {
        throw new BadRequestException(
          new ResponseDto(false, `Store with ID ${storeId} not found`, 404),
        );
      }
  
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
  
      const { config, timing, ...filteredUpdateDto } = updateStoreDto;
      Object.assign(store, filteredUpdateDto);
      await queryRunner.manager.save(store);
  
      if (updateStoreDto.address) {
        if (!store.address) {
          store.address = this.storeAddressRepository.create({
            ...updateStoreDto.address,
            store,
          });
        } else {
          Object.assign(store.address, updateStoreDto.address);
        }
        await queryRunner.manager.save(store.address);
      }
  
      if (updateStoreDto.config) {
        let storeConfig = store.config;
  
        if (!storeConfig) {
          storeConfig = this.storeConfigRepository.create();
          storeConfig.store = store;
        }
  
        Object.assign(storeConfig, updateStoreDto.config);
        await queryRunner.manager.save(storeConfig);
  
        if (updateStoreDto.config.pincodes) {
          await this.storeConfigPincodeRepository.delete({ config: { id: storeConfig.id } });
  
          const pincodes = updateStoreDto.config.pincodes.map(pincode => {
            const pincodeEntity = this.storeConfigPincodeRepository.create();
            pincodeEntity.config = storeConfig;
            pincodeEntity.pincode = pincode;
            return pincodeEntity;
          });
  
          await this.storeConfigPincodeRepository.save(pincodes);
        }
      }
  
      if (updateStoreDto.timing) {
        let storeTiming = store.timing;
  
        if (!storeTiming) {
          storeTiming = this.storeTimingRepository.create();
          storeTiming.store = store;
        }
  
        storeTiming.opening_time = updateStoreDto.timing.opening_time ?? storeTiming.opening_time;
        storeTiming.closing_time = updateStoreDto.timing.closing_time ?? storeTiming.closing_time;
  
        await queryRunner.manager.save(storeTiming);

        if(updateStoreDto.timing.available_days) {
          await this.storeAvailableDayRepository.delete({ store: { id: store.id } });
          const availableDays = updateStoreDto.timing.available_days.map((day) =>
            this.storeAvailableDayRepository.create({ day: day as unknown as number, store }),
          );
          await this.storeAvailableDayRepository.save(availableDays);
        }

        if(updateStoreDto.timing.holidays) {
          await this.storeHolidayRepository.delete({ store: { id: store.id } });
          const storeHolidays = updateStoreDto.timing.holidays.map((holiday) =>
            this.storeHolidayRepository.create({ date: new Date(holiday as unknown as string | number), store }),
          );
          await this.storeHolidayRepository.save(storeHolidays);
        }
      }
  
      if (updateStoreDto.bankDetail) {
        if (!store.bankDetail) {
          store.bankDetail = this.storeBankDetailRepository.create({
            ...updateStoreDto.bankDetail,
            store,
          });
        } else {
          Object.assign(store.bankDetail, updateStoreDto.bankDetail);
        }
        await queryRunner.manager.save(store.bankDetail);
      }
  
      if (files?.length) {
        const fileFields = ['logo'];
  
        const kycDocumentFields = [
          'pan_card',
          'aadhar_card',
          'address_proof',
          'cancelled_cheque',
          'owner_pan_card',
        ];
  
        const allowedMimeTypes = ['image/jpeg', 'image/png', 'application/pdf'];
        const maxFileSize = 2 * 1024 * 1024;
  
        let kycDocument = await this.storeKYCDocumentRepository.findOne({
          where: { store },
        });
  
        if (!kycDocument) {
          kycDocument = this.storeKYCDocumentRepository.create({ store });
  
          kycDocumentFields.forEach((field) => {
            if (kycDocument) {
              kycDocument[field] = '';
            }
          });
  
          kycDocument = await queryRunner.manager.save(kycDocument);
          store.kycDocument = kycDocument;
        }
  
        for (const file of files) {
          if (fileFields.includes(file.fieldname)) {
            const filePath = await this.saveFile(file, store.id, 'logo');
            store.logo = filePath;
          } else if (file.fieldname.startsWith('kycDocument[')) {
            if (!allowedMimeTypes.includes(file.mimetype)) {
              throw new BadRequestException(
                new ResponseDto(false, 'Attached files must be a jpg, png, or pdf file.', 400),
              );
            }
  
            if (file.size > maxFileSize) {
              throw new BadRequestException(
                new ResponseDto(false, 'Attached files must be less than 2MB.', 400),
              );
            }
  
            const match = file.fieldname.match(/kycDocument\[(.+?)\]/);
            if (match && kycDocumentFields.includes(match[1])) {
              const documentType = match[1];
  
              const filePath = await this.saveFile(file, store.id, 'kyc-documents');
              kycDocument[documentType] = filePath;
            }
          }
        }
  
        await queryRunner.manager.save(kycDocument);
  
        if (store.logo) {
          await queryRunner.manager.save(store);
        }
      }
  
      await queryRunner.commitTransaction();
  
      return this.findOne(store.id);
    } catch (error) {
      await queryRunner.rollbackTransaction();
      console.error('Transaction failed:', error);
      throw new BadRequestException(error.message || 'Store update failed.');
    } finally {
      await queryRunner.release();
    }
  }
  
  

  private async saveFile(
    file: Express.Multer.File,
    storeId: number,
    subPath: string,
  ): Promise<string> {
    const uploadDir = path.join(
      process.cwd(),
      'uploads',
      'stores',
      storeId.toString(),
      subPath,
    );
    await mkdir(uploadDir, { recursive: true });
    const fileName = `${Date.now()}${path.extname(file.originalname)}`;
    const filePath = path.join(uploadDir, fileName);
    await writeFile(filePath, file.buffer);
    return `uploads/stores/${storeId}/${subPath}/${fileName}`;
  }
}
