import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { FieldAttribute } from './entities/field-attribute.entity';
import { CreateFieldAttributeDto } from './dto/create-field-attribute.dto';
import { UpdateFieldAttributeDto } from './dto/update-field-attribute.dto';
import { Category } from '../category/entities/category.entity';
import { ResponseDto } from 'src/shared/response.dto';
import { ProductCategory } from 'src/product-categories/entities/product-category.entity';
import { plainToClass } from 'class-transformer';

@Injectable()
export class FieldAttributeService {
  constructor(
    @InjectRepository(FieldAttribute)
    private readonly fieldAttributeRepository: Repository<FieldAttribute>,

    @InjectRepository(ProductCategory)
    private readonly productCategoryRepository: Repository<ProductCategory>,
  ) {}

  async create(
    dto: CreateFieldAttributeDto,
  ): Promise<ResponseDto<FieldAttribute[]>> {
    const category = await this.productCategoryRepository.findOne({
      where: { id: dto.category_id },
    });

    if (!category) {
      throw new NotFoundException(
        new ResponseDto(
          false,
          `Category with ID ${dto.category_id} not found`,
          404,
        ),
      );
    }

    const fieldAttributes = dto.fields.map((field) => {
      const fieldAttribute = new FieldAttribute();
      Object.assign(fieldAttribute, field);
      fieldAttribute.productCategory = category;
      return fieldAttribute;
    });

    const fieldAttributeData =
      await this.fieldAttributeRepository.save(fieldAttributes);

    return new ResponseDto<FieldAttribute[]>(
      true,
      'Field Attribute created successfully',
      201,
      fieldAttributeData,
    );
  }

  async findAll(): Promise<
    ResponseDto<
      { category_id: number; category_name: string; fields: FieldAttribute[] }[]
    >
  > {
    const fieldAttributes = await this.fieldAttributeRepository.find({
      relations: ['productCategory'],
    });

    const groupedByCategory = fieldAttributes.reduce(
      (acc, field) => {
        const category = field.productCategory;
        if (!category) return acc;

        let categoryGroup = acc.find(
          (item) => item.category_id === category.id,
        );
        if (!categoryGroup) {
          categoryGroup = {
            category_id: category.id,
            category_name: category.name,
            fields: [],
          };
          acc.push(categoryGroup);
        }

        categoryGroup.fields.push({
          id: field.id,
          field_name: field.field_name,
          field_key: field.field_key,
          type: field.type,
          options: field.options,
          is_mandatory: field.is_mandatory,
          status: field.status,
          productCategory: field.productCategory,
        });

        return acc;
      },
      [] as {
        category_id: number;
        category_name: string;
        fields: FieldAttribute[];
      }[],
    );

    return new ResponseDto(
      true,
      'Field Attributes retrieved successfully by category',
      200,
      groupedByCategory,
    );
  }

  async findOne(category_id: number) {
    const category = await this.productCategoryRepository.findOne({
      where: { id: category_id },
    });

    if (!category) {
      throw new NotFoundException(
        new ResponseDto(
          false,
          `Category with ID ${category_id} not found`,
          404,
        ),
      );
    }

    const fields = await this.fieldAttributeRepository.find({
      where: { productCategory: { id: category_id } },
    });

    const result = {
      category_id: category.id,
      category_name: category.name,
      fields: fields.map((field) => ({
        id: field.id,
        field_name: field.field_name,
        field_key: field.field_key,
        type: field.type,
        options: field.options,
        is_mandatory: field.is_mandatory,
        status: field.status,
      })),
    };

    return new ResponseDto(
      true,
      'Attribute retrieved successfully',
      200,
      result,
    );
  }

  async update(dto: UpdateFieldAttributeDto): Promise<ResponseDto<void>> {
    const category = await this.productCategoryRepository.findOne({
      where: { id: dto.category_id },
    });
    if (!category) {
      throw new NotFoundException(
        new ResponseDto(
          false,
          `Category with ID ${dto.category_id} not found`,
          404,
        ),
      );
    }

    const existingFields = await this.fieldAttributeRepository.findBy({
      productCategory: { id: dto.category_id },
    });

    const incomingIds = dto.fields
      .map((field) => field.id)
      .filter((id) => id !== undefined);

    const fieldsToDelete = existingFields.filter(
      (field) => !incomingIds.includes(field.id),
    );

    const fieldsToUpdateOrCreate =
      dto.fields.map((field) => {
        const existingField = existingFields.find((f) => f.id === field.id);
        if (existingField) {
          // update existing field
          Object.assign(existingField, field);
          return existingField;
        } else {
          // create new field
          return this.fieldAttributeRepository.create({
            ...field,
            productCategory: category,
            options: field.options || undefined,
          });
        }
      }) || [];

    if (fieldsToUpdateOrCreate.length > 0) {
      await this.fieldAttributeRepository.save(fieldsToUpdateOrCreate);
    }

    if (fieldsToDelete.length) {
      await this.fieldAttributeRepository.delete({
        id: In(fieldsToDelete.map((f) => f.id)),
      });
    }

    return new ResponseDto<void>(
      true,
      'Field Attribute updated successfully',
      200,
    );
  }

  async remove(id: number): Promise<ResponseDto<void>> {
    const fieldAttribute = await this.fieldAttributeRepository.findOne({
      where: { id },
    });

    if (!fieldAttribute)
      throw new NotFoundException(
        new ResponseDto(false, 'Field Attribute not found', 404),
      );

    const result = await this.fieldAttributeRepository.delete(id);

    if (result.affected === 0) {
      throw new NotFoundException(
        new ResponseDto(false, 'Field Attribute not found', 404),
      );
    }

    return new ResponseDto<void>(
      true,
      'Field Attribute deleted successfully',
      200,
    );
  }
}
