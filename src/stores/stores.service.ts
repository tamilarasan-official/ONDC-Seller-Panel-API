import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { CreateStoreDto } from './dto/create-store.dto';
import { UpdateStoreDto } from './dto/update-store.dto';
import { InjectRepository } from '@nestjs/typeorm';
import { Category } from 'src/category/entities/category.entity';
import { Repository } from 'typeorm';
import { Store } from './entities/store.entity';
import { ResponseDto } from 'src/shared/response.dto';
import { plainToInstance } from 'class-transformer';
import { StoreAddress } from './entities/store-address.entity';
import { StoreBankDetail } from './entities/store-bank-detail.entity';

@Injectable()
export class StoresService {
  constructor(
    @InjectRepository(Category)
    private readonly categoryRepository: Repository<Category>,

    @InjectRepository(Store)
    private readonly storeRepository: Repository<Store>,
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

    const storeAddress = address ? plainToInstance(StoreAddress, address) : undefined;
    const storeBankDetail = bankDetail ? plainToInstance(StoreBankDetail, bankDetail) : undefined;

    const store = this.storeRepository.create({
      ...createStoreDto,
      category: checkCategory,
      address: storeAddress,
      bankDetail: storeBankDetail,
    });

    if(file) {
      store.logo = `store/logo/${file.filename}`;
    }

    const savedStore = await this.storeRepository.save(store);

    return new ResponseDto(true, 'Store created successfully', 201, savedStore);

  }

  async findAll() {
    const stores = await this.storeRepository.find({
      relations: ['category', 'address', 'bankDetail'], 
    });
    return new ResponseDto(
      true,
      'Stores retrieved successfully',
      200,
      stores,
    );
  }

  async findOne(id: number) {
    const store = await this.storeRepository.findOne({
      where: { id },
      relations: ['category', 'address', 'bankDetail'], 
    });
  
    if (!store) {
      throw new NotFoundException(
        new ResponseDto(false, `Store with ID ${id} not found`, 404),
      );
    }

    return new ResponseDto(
      true,
      'Store retrieved successfully',
      200,
      store,
    );
  }

  update(id: number, updateStoreDto: UpdateStoreDto) {
    return `This action updates a #${id} store`;
  }

  remove(id: number) {
    return `This action removes a #${id} store`;
  }
}
