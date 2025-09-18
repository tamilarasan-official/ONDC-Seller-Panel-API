import { Injectable } from '@nestjs/common';
import { ResponseDto } from 'src/shared/response.dto';
import { Organization } from './entities/organization.entity';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';

@Injectable()
export class OrganizationService {
  constructor(
    @InjectRepository(Organization)
    private readonly organizationRepository: Repository<Organization>,
  ) {}

  async findAll() {
    const organization = await this.organizationRepository.findOne({
      where: { id: 1 },
    });

    if (!organization) {
      return new ResponseDto(false, 'Organization detail not found', 404);
    }

    return new ResponseDto(
      true,
      'Organization details fetched successfully',
      200,
      organization,
    );
  }

  async findByCode(orgCode: string) {
    const organization = await this.organizationRepository.findOne({
      where: { organization_code: orgCode },
    });

    if (!organization) {
      return new ResponseDto(false, 'Organization detail not found', 404);
    }

    return new ResponseDto(
      true,
      'Organization details fetched successfully',
      200,
      organization,
    );
  }
}
