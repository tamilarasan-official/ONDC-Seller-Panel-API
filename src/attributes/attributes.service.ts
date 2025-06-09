import { Injectable } from '@nestjs/common';
import { CreateAttributeDto } from './dto/create-attribute.dto';
import { UpdateAttributeDto } from './dto/update-attribute.dto';
import { InjectRepository } from '@nestjs/typeorm';
import { Attribute } from './entities/attribute.entity';
import { Repository } from 'typeorm';
import { Variant } from './entities/variant.entity';
import { plainToClass } from 'class-transformer';
import { ResponseDto } from 'src/shared/response.dto';

@Injectable()
export class AttributesService {
  constructor(
    @InjectRepository(Attribute)
    private readonly attributeRepository: Repository<Attribute>,

    @InjectRepository(Variant)
    private readonly variantRepository: Repository<Variant>,
  ) {}
  async create(createAttributeDto: CreateAttributeDto) {
    const attribute = plainToClass(Attribute, createAttributeDto);
    await this.attributeRepository.save(attribute);

    if (createAttributeDto.variants) {
      const variants = createAttributeDto.variants.map((value) => {
        const variant = this.variantRepository.create({
          name: value.label,
          label: value.label,
          value: value.value,
          attribute: attribute,
        });
        return variant;
      });
      await this.variantRepository.save(variants);
    }

    const attributeData = this.attributeRepository.findOne({ where: {id: attribute.id}})

    return new ResponseDto(
      true,
      'Attribute created successfully',
      201,
      attributeData,
    );
  }

  async findAll() {
    const attributes = await this.attributeRepository.find({
      relations: ['variants'],
    });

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
        const variant = this.variantRepository.create({
          name: value.label,
          label: value.label,
          value: value.value,
          attribute: attribute,
        });
        return variant;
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
