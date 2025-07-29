import { Injectable } from '@nestjs/common';
import { CreateAttributeDto } from './dto/create-attribute.dto';
import { UpdateAttributeDto } from './dto/update-attribute.dto';
import { InjectRepository } from '@nestjs/typeorm';
import { Attribute } from './entities/attribute.entity';
import { In, Repository } from 'typeorm';
import { Variant } from './entities/variant.entity';
import { plainToClass } from 'class-transformer';
import { ResponseDto } from 'src/shared/response.dto';
import { Store } from 'src/stores/entities/store.entity';

@Injectable()
export class AttributesService {
  constructor(
    @InjectRepository(Attribute)
    private readonly attributeRepository: Repository<Attribute>,

    @InjectRepository(Variant)
    private readonly variantRepository: Repository<Variant>,

    @InjectRepository(Store)
    private readonly storeRepository: Repository<Store>,

  ) { }
  // async create(createAttributeDto: CreateAttributeDto, user?: any) {
  //   const { variants, store_id, ...restDto } = createAttributeDto;

  //   let store: any
  //   if (store_id) {
  //     store = await this.storeRepository.findOne({ where: { id: store_id } });

  //     if (!store) {
  //       return new ResponseDto(false, 'Store not found', 404);
  //     }
  //   }

  //   const attribute: any = this.attributeRepository.create({
  //     ...restDto, ...(store && { store }),
  //   });
  //   await this.attributeRepository.save(attribute);

  //   if (variants && variants.length > 0) {
  //     const variantEntities = variants.map((variant) => {
  //       return this.variantRepository.create({
  //         ...variant,
  //         attribute: attribute,
  //       });
  //     });
  //     await this.variantRepository.save(variantEntities);
  //   }

  //   const result = this.attributeRepository.findOne({
  //     where: { id: attribute.id },
  //     relations: ['variants'],
  //   });

  //   if (!result) {
  //     return new ResponseDto(false, 'Attribute creation failed', 500);
  //   }

  //   return new ResponseDto(true, 'Attribute created successfully', 201, result);
  // }

  async create(createAttributeDto: CreateAttributeDto, user?: any) {
    const { variants, store_id, ...restDto } = createAttributeDto;

    // Role checks
    const roles = user?.roles || [];
    const isSuperAdmin = roles.includes(1) || roles.includes(2);
    const isStoreAdmin = roles.includes(3) || roles.includes(4);

    let store: any;

    if (store_id) {
      store = await this.storeRepository.findOne({ where: { id: store_id } });

      if (!store) {
        return new ResponseDto(false, 'Store not found', 404);
      }

      // Store Admin must be associated with the store
      if (isStoreAdmin && Array.isArray(user.stores)) {
        const userStoreIds = user.stores.map((s) => String(s)); // ensure string comparison
        if (!userStoreIds.includes(String(store_id))) {
          return new ResponseDto(false, 'Unauthorized: Store access denied', 403);
        }
      }

      // Users who are not super/store admin are denied
      if (!isSuperAdmin && !isStoreAdmin) {
        return new ResponseDto(false, 'Unauthorized', 403);
      }
    } else {
      // If no store_id is passed
      if (!isSuperAdmin) {
        return new ResponseDto(false, 'Store is required for non-super admin users', 400);
      }
    }

    // Create attribute with optional store
    const attribute: any = this.attributeRepository.create({
      ...restDto,
      ...(store && { store }),
    });

    await this.attributeRepository.save(attribute);

    // Save variants if any
    if (variants?.length) {
      const variantEntities = variants.map((variant) =>
        this.variantRepository.create({
          ...variant,
          attribute,
        })
      );
      await this.variantRepository.save(variantEntities);
    }

    const result = await this.attributeRepository.findOne({
      where: { id: attribute.id },
      relations: ['variants'],
    });

    if (!result) {
      return new ResponseDto(false, 'Attribute creation failed', 500);
    }

    return new ResponseDto(true, 'Attribute created successfully', 201, result);
  }


  async findAll(user?: any) {
    let attributes;

    if (user.stores.length > 0) {
      attributes = await this.attributeRepository.find({
        where: {
          store: {
            id: In(user.stores)
          },
        },
        relations: ['variants'],
      });
    } else {
      attributes = await this.attributeRepository.find({
        relations: ['variants'],
      });
    }

    return new ResponseDto(
      true,
      'Attributes retrieved successfully',
      200,
      attributes,
    );
  }

  async findOne(id: number) {
    const attribute = await this.attributeRepository.findOne({
      where: { id },
      relations: ['variants'],
    });

    return new ResponseDto(
      true,
      'Attribute retrieved successfully',
      200,
      attribute,
    );
  }

  async update(id: number, updateAttributeDto: UpdateAttributeDto) {
    const attribute = await this.attributeRepository.findOne({
      where: { id },
      relations: ['variants'],
    });

    if (!attribute) {
      return new ResponseDto(false, 'Attribute not found', 404, null);
    }

    Object.assign(attribute, updateAttributeDto);
    await this.attributeRepository.save(attribute);

    if (updateAttributeDto.variants) {
      await this.variantRepository.delete({ attribute: { id } });

      const variants = updateAttributeDto.variants.map((value) => {
        return this.variantRepository.create({
          ...value,
          attribute: attribute,
        });
      });
      await this.variantRepository.save(variants);
    }

    return new ResponseDto(
      true,
      'Attribute updated successfully',
      200,
      attribute,
    );
  }

  async remove(id: number) {
    const attribute = await this.attributeRepository.findOne({
      where: { id },
      relations: ['variants'],
    });

    if (!attribute) {
      return new ResponseDto(false, 'Attribute not found', 404, null);
    }

    this.attributeRepository.remove(attribute);

    return new ResponseDto(true, 'Attribute deleted successfully', 200, []);
  }
}
