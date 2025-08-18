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

  async create(createAttributeDto: CreateAttributeDto) {
    const { variants, store_id, ...restDto } = createAttributeDto;

    let store: any;

    if (store_id) {
      store = await this.storeRepository.findOne({ where: { id: store_id } });

      if (!store) {
        return new ResponseDto(false, 'Store not found', 404);
      }
    } 

    const attribute: any = this.attributeRepository.create({
      ...restDto,
      ...(store && { store }),
    });

    await this.attributeRepository.save(attribute);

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

    const { variants, ...attributeData } = updateAttributeDto;
    Object.assign(attribute, attributeData);
    await this.attributeRepository.save(attribute);

    const variantsDto = updateAttributeDto.variants || [];

    const existingVariantIds = attribute.variants?.map((v) => v.id) || [];
    const incomingVariantIds = variantsDto
      .filter((v) => v.id !== undefined)
      .map((v) => v.id);

    const variantsToDelete = existingVariantIds.filter(
      (id) => !incomingVariantIds.includes(id),
    );

    if (variantsToDelete.length > 0) {
      await this.variantRepository.delete(variantsToDelete);
    }

    await Promise.all(
      variantsDto.map(async (variantDto) => {
        let variant;

        if (variantDto.id) {
          variant = await this.variantRepository.findOne({
            where: { id: variantDto.id },
          });

          if (!variant) {
            throw new ResponseDto(
              false,
              `Variant with ID ${variantDto.id} not found`,
              404,
            );
          }

          Object.assign(variant, variantDto);
        } else {
          variant = this.variantRepository.create({
            ...variantDto,
            attribute,
          });
        }
        variant.attribute = attribute; // ensure relation stays intact
        return await this.variantRepository.save(variant);
      }),
    );

    const updatedAttribute = await this.attributeRepository.findOne({
      where: { id },
      relations: ['variants'],
    });

    return new ResponseDto(
      true,
      'Attribute updated successfully',
      200,
      updatedAttribute,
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
