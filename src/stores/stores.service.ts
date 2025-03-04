import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { CreateStoreDto } from './dto/create-store.dto';
import { UpdateStoreDto } from './dto/update-store.dto';
import { InjectRepository } from '@nestjs/typeorm';
import { Category } from 'src/category/entities/category.entity';
import { QueryFailedError, Repository } from 'typeorm';
import { Store } from './entities/store.entity';
import { ResponseDto } from 'src/shared/response.dto';
import { plainToInstance } from 'class-transformer';
import { StoreAddress } from './entities/store-address.entity';
import { StoreBankDetail } from './entities/store-bank-detail.entity';
import { UpdateStoreKYCDocumentDto } from './dto/update-store-kyc-document.dto';
import { StoreKYCDocument } from './entities/store-kyc-document.entity';
import { UpdateStoreTimingDto } from './dto/update-store-timing.dto';
import { StoreTiming } from './entities/store-timing.entity';
import { StoreAvailableDay } from './entities/store-available-day.entity';
import { StoreHoliday } from './entities/store-holiday.entity';

import { DAYS, DELIVERY_TYPES } from 'src/config/constants';
import { UpdateStoreConfigDto } from './dto/update-store-config.dto';
import { StoreConfig } from './entities/store-config.entity';
import { StoreConfigPincode } from './entities/store-config-pincode.entity';

@Injectable()
export class StoresService {
  constructor(
    @InjectRepository(Category)
    private readonly categoryRepository: Repository<Category>,

    @InjectRepository(Store)
    private readonly storeRepository: Repository<Store>,

    @InjectRepository(StoreKYCDocument)
    private readonly storeKycDocumentRepository: Repository<StoreKYCDocument>,

    @InjectRepository(StoreTiming)
    private readonly storeTimingRepository: Repository<StoreTiming>,

    @InjectRepository(StoreAvailableDay)
    private readonly storeAvailableDayRepository: Repository<StoreAvailableDay>,

    @InjectRepository(StoreHoliday)
    private readonly storeHolidayRepository: Repository<StoreHoliday>,

    @InjectRepository(StoreConfig)
    private readonly storeConfigRepository: Repository<StoreConfig>,

    @InjectRepository(StoreConfigPincode)
    private readonly storeConfigPincodeRepository: Repository<StoreConfigPincode>
  ) {}

  async create(createStoreDto: CreateStoreDto, file?: Express.Multer.File) {
    const { category, address, bankDetail } = createStoreDto;

    const checkCategory = await this.categoryRepository.findOne({
      where: { id: category.id },
    });
    if (!checkCategory) {
      throw new BadRequestException(
        new ResponseDto(
          false,
          `Category ID ${category.id} does not exist`,
          400,
        ),
      );
    }

    const storeAddress = address
      ? plainToInstance(StoreAddress, address)
      : undefined;
    const storeBankDetail = bankDetail
      ? plainToInstance(StoreBankDetail, bankDetail)
      : undefined;

    const store = this.storeRepository.create({
      ...createStoreDto,
      category: checkCategory,
      address: storeAddress,
      bankDetail: storeBankDetail,
    });

    if (file) {
      store.logo = `store/logo/${file.filename}`;
    }

    try {
      const savedStore = await this.storeRepository.save(store);
      return new ResponseDto(true, 'Store created successfully', 201, savedStore);
    } catch (error) {
      if (error instanceof QueryFailedError && error.message.includes('duplicate key value')) {
        throw new BadRequestException(
          new ResponseDto(false, 'Phone number already exists', 400),
        );
      }
      throw error;
    }
  }

  async findAll(): Promise<ResponseDto<any>> {
    const stores = await this.storeRepository.find({
      relations: ['category', 'address', 'bankDetail', 'availableDay', 'holidays', 'timing', 'config', 'config.pincodes'],
    });

    const updatedStores = stores.map(store => ({
      ...store,
      availableDays: store.availableDays.map(availableDay => ({
        id: availableDay.id,
        day: DAYS[availableDay.id]['name'], 
      })),
    }));

    return new ResponseDto(true, 'Stores retrieved successfully', 200, updatedStores);
  }

  async findOne(id: number) {
    const store = await this.storeRepository.findOne({
      where: { id },
      relations: ['category', 'address', 'bankDetail', 'availableDays', 'holidays', 'timing', 'config', 'config.pincodes'],
    });

    if (!store) {
      throw new NotFoundException(
        new ResponseDto(false, `Store with ID ${id} not found`, 404),
      );
    }

    store.availableDays = store.availableDays.map(availableDay => ({
      ...availableDay,
      dayName: DAYS[availableDay.id]['name'],
    }));

    store.config.delivery_type = DELIVERY_TYPES[store.config.delivery_type]['name'] as unknown as number;

    return new ResponseDto(true, 'Store retrieved successfully', 200, store);
  }

  update(id: number, updateStoreDto: UpdateStoreDto) {
    return `This action updates a #${id} store`;
  }

  remove(id: number) {
    return `This action removes a #${id} store`;
  }

  async updateKycDocument(
    id: number,
    updateStoreKYCDocumentDto: UpdateStoreKYCDocumentDto,
    files?: Express.Multer.File[],
  ) {
    const store = await this.storeRepository.findOne({
      where: { id: id },
      relations: ['kycDocument'],
    });

    if (!store) {
      throw new NotFoundException(
        new ResponseDto(false, `Store with ID ${id} not found`, 404),
      );
    }

    if(store.is_kyc_verified === true) {
      throw new UnauthorizedException(
        new ResponseDto(false, `KYC document verification already been completed.`, 400)
      );
    }

    let kycDocument = store.kycDocument;

    if (!kycDocument) {
      kycDocument = this.storeKycDocumentRepository.create();
      kycDocument.store = store;
    }

    const updateDto = new UpdateStoreKYCDocumentDto();

    files?.forEach((file) => {
      const filePath = `uploads/kyc-documents/${file.filename}`;
      switch (file.fieldname) {
        case 'pan_card':
          updateDto.pan_card = filePath;
          break;
        case 'aadhar_card':
          updateDto.aadhar_card = filePath;
          break;
        case 'cancelled_cheque':
          updateDto.cancelled_cheque = filePath;
          break;
        case 'address_proof':
          updateDto.address_proof = filePath;
          break;
        case 'owner_pan_card':
          updateDto.owner_pan_card = filePath;
          break;
      }
    });

    Object.assign(kycDocument, updateDto);

    await this.storeKycDocumentRepository.save(kycDocument);

    return new ResponseDto(true, 'Store timings updated successfully', 200, store);
  }

  async updateTimings(id: number, updateStoreTimingDto: UpdateStoreTimingDto) {
    const { available_days, holidays } = updateStoreTimingDto;

    const store = await this.storeRepository.findOne({
      where: { id: id },
      relations: ['timing', 'availableDays', 'holidays'],
    });

    if (!store) {
      throw new NotFoundException(
        new ResponseDto(false, `Store with ID ${id} not found`, 404),
      );
    }

    let storeTiming = store.timing;

    if (!storeTiming) {
      storeTiming = this.storeTimingRepository.create();
      storeTiming.store = store;
      storeTiming.opening_time = updateStoreTimingDto.opening_time ?? '';
      storeTiming.closing_time = updateStoreTimingDto.closing_time ?? '';
    }

    await this.storeTimingRepository.save(storeTiming);

    if (available_days) {
      await this.storeAvailableDayRepository.delete({ store: { id } });
      const availableDays = available_days.map((day) =>
      this.storeAvailableDayRepository.create({ day: day as unknown as number, store }),
      );
      await this.storeAvailableDayRepository.save(availableDays);
    }

    if (holidays) {
      await this.storeHolidayRepository.delete({ store: { id } });
      const storeHolidays = holidays.map((holiday) =>
      this.storeHolidayRepository.create({ date: new Date(holiday as unknown as string | number), store }),
      );
      await this.storeHolidayRepository.save(storeHolidays);
    }

    return new ResponseDto(true, 'Store timings updated successfully', 200, store);
  }

  async updateConfig(id: number, updateStoreConfigDto: UpdateStoreConfigDto) {
    const store = await this.storeRepository.findOne({
      where: { id: id },
      relations: ['config', 'config.pincodes'],
    });

    if (!store) {
      throw new NotFoundException(
        new ResponseDto(false, `Store with ID ${id} not found`, 404),
      );
    }


    let storeConfig = store.config;

    if(!storeConfig) {
      storeConfig = this.storeConfigRepository.create();
      storeConfig.store = store;
    }

    Object.assign(storeConfig, updateStoreConfigDto);

    await this.storeConfigRepository.save(storeConfig);

    if (updateStoreConfigDto.pincodes) {
      await this.storeConfigPincodeRepository.delete({ config: { id: storeConfig.id } });
  
      const pincodes = updateStoreConfigDto.pincodes.map(pincode => {
        const pincodeEntity = this.storeConfigPincodeRepository.create();
        pincodeEntity.config = storeConfig; 
        pincodeEntity.pincode = pincode; 
        return pincodeEntity;
      });
  
      await this.storeConfigPincodeRepository.save(pincodes);
    }

    return new ResponseDto(true, 'Store config updated successfully', 200, store);
  }
}
