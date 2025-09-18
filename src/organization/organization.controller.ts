import { Controller, Get, Param } from '@nestjs/common';
import { OrganizationService } from './organization.service';

@Controller('organization')
export class OrganizationController {
  constructor(private readonly organizationService: OrganizationService) {}

  @Get()
  async findAll() {
    return this.organizationService.findAll();
  }

  @Get(':code')
  async findByCode(@Param('code') orgCode: string) {
    return this.organizationService.findByCode(orgCode);
  }

}
