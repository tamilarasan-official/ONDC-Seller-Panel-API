import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, IsNull, Repository } from 'typeorm';
import { FieldAttribute } from './entities/field-attribute.entity';
import { CreateFieldAttributeDto } from './dto/create-field-attribute.dto';
import { UpdateFieldAttributeDto } from './dto/update-field-attribute.dto';
import { Category } from '../category/entities/category.entity';
import { ResponseDto } from 'src/shared/response.dto';
import { ProductCategory } from 'src/product-categories/entities/product-category.entity';

@Injectable()
export class FieldAttributeService {
  constructor(
    @InjectRepository(FieldAttribute)
    private readonly fieldAttributeRepository: Repository<FieldAttribute>,

    @InjectRepository(ProductCategory)
    private readonly productCategoryRepository: Repository<ProductCategory>,

    @InjectRepository(Category)
    private readonly categoryRepository: Repository<Category>,
  ) {}

  async findOne(category_id: number, flag: string) {
    let category: Category | ProductCategory | null = null;
    let fields: FieldAttribute[] = [];

    if (flag === 'category') {
      category = await this.categoryRepository.findOne({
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
      fields = await this.fieldAttributeRepository.find({
        where: { category: { id: category_id }, productCategory: IsNull() },
      });
    } else if (flag === 'sub_category') {
      category = await this.productCategoryRepository.findOne({
        where: { id: category_id },
      });
      if (!category) {
        throw new NotFoundException(
          new ResponseDto(
            false,
            `Sub Category with ID ${category_id} not found`,
            404,
          ),
        );
      }
      fields = await this.fieldAttributeRepository.find({
        where: { productCategory: { id: category_id } },
      });
    } else {
      category = await this.categoryRepository.findOne({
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
      fields = await this.fieldAttributeRepository.find({
        where: { category: { id: category_id }, productCategory: IsNull() },
      });
    }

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
    const category = await this.categoryRepository.findOne({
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

    const productCategory = dto.sub_category_id
      ? await this.productCategoryRepository.findOne({
          where: { id: dto.sub_category_id },
        })
      : null;

    if (dto.sub_category_id && !productCategory) {
      throw new NotFoundException(
        new ResponseDto(
          false,
          `Sub Category with ID ${dto.sub_category_id} not found`,
          404,
        ),
      );
    }

    let existingFields: FieldAttribute[] = [];
    if (dto.sub_category_id) {
      existingFields = await this.fieldAttributeRepository.findBy({
        productCategory: { id: dto.sub_category_id },
      });
    } else {
      existingFields = await this.fieldAttributeRepository.findBy({
        category: { id: dto.category_id },
      });
    }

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
          Object.assign(existingField, field);
          return existingField;
        } else {
          return this.fieldAttributeRepository.create({
            ...field,
            category: category,
            productCategory: productCategory ?? undefined,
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
}
