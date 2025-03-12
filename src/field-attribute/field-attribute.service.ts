import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { FieldAttribute } from './entities/field-attribute.entity';
import { CreateFieldAttributeDto } from './dto/create-field-attribute.dto';
import { UpdateFieldAttributeDto } from './dto/update-field-attribute.dto';
import { Category } from '../category/entities/category.entity';
import { ResponseDto } from 'src/shared/response.dto';

@Injectable()
export class FieldAttributeService {
    constructor(
        @InjectRepository(FieldAttribute)
        private readonly fieldAttributeRepository: Repository<FieldAttribute>,

        @InjectRepository(Category)
        private readonly categoryRepository: Repository<Category>,
    ) { }

    async create(dto: CreateFieldAttributeDto): Promise<ResponseDto<FieldAttribute>> {
        const category = await this.categoryRepository.findOne({
            where: { id: dto.categoryId },
        });

        if (!category) {
            throw new NotFoundException(new ResponseDto(false, `Category with ID ${dto.categoryId} not found`, 404));
        }

        const fieldAttribute = this.fieldAttributeRepository.create({
            name: dto.name,
            type: dto.type,
            options: dto.options,
            required: dto.required ?? true,
            category,
        });

        const fieldAttributeData = await this.fieldAttributeRepository.save(fieldAttribute);

        return new ResponseDto<FieldAttribute>(
            true,
            'Field Attribute created successfully',
            201,
            fieldAttributeData,
        );
    }

    async findAll(): Promise<ResponseDto<FieldAttribute[]>> {
        const FieldAttributes = await this.fieldAttributeRepository.find({ relations: ['category'] });
        return new ResponseDto(
            true,
            'Field Attributes retrieved successfully',
            200,
            FieldAttributes,
        );
    }

    async findOne(id: number): Promise<ResponseDto<typeof FieldAttribute>> {
        const fieldAttribute = await this.fieldAttributeRepository.findOne({
            where: { id },
            relations: ['category'],
        });

        if (!fieldAttribute) {
            throw new NotFoundException(new ResponseDto(false, `Field Attribute with ID ${id} not found`, 404));
        }

        return new ResponseDto<typeof FieldAttribute>(
            true,
            'Category retrieved successfully',
            200,
            FieldAttribute,
        );
    }

    async update(id: number, dto: UpdateFieldAttributeDto): Promise<ResponseDto<void>> {
        const result = await this.fieldAttributeRepository.update(id, dto);

        if (result.affected === 0) {
            throw new NotFoundException(
                new ResponseDto(false, 'Field Attribute not found', 404),
            );
        }

        return new ResponseDto<void>(
            true,
            'Field Attribute updated successfully',
            200,
        );
    }
    
    async remove(id: number): Promise<ResponseDto<void>> {
        const fieldAttribute = await this.findOne(id); 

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
