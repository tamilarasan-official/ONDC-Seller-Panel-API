import { Injectable } from '@nestjs/common';
import { CreateLocationDto } from './dto/create-location.dto';
import { UpdateLocationDto } from './dto/update-location.dto';
import { InjectRepository } from '@nestjs/typeorm';
import { Location } from './entities/location.entity';
import { Repository } from 'typeorm';

@Injectable()
export class LocationsService {

  constructor(
    @InjectRepository(Location)
    private readonly locationsRepository: Repository<Location>,
  ) {}

  create(createLocationDto: CreateLocationDto) {
    return 'This action adds a new location';
  }

  findAll() {
    return `This action returns all locations`;
  }

  findOne(id: number) {
    return `This action returns a #${id} location`;
  }

  update(id: number, updateLocationDto: UpdateLocationDto) {
    return `This action updates a #${id} location`;
  }

  remove(id: number) {
    return `This action removes a #${id} location`;
  }

  async listStates(): Promise<string[]> {
    const locations = await this.locationsRepository.find({
      select: ['state'],
      order: { state: 'ASC' },
    });

    const uniqueStates = [...new Set(locations.map((loc) => loc.state))];
    return uniqueStates;
  }

  async listCitiesByState(state: string): Promise<string[]> {
    const locations = await this.locationsRepository.find({
      where: { state },
      select: ['city'],
      order: { city: 'ASC' },
    });

    const uniqueCities = [...new Set(locations.map((loc) => loc.city))];
    return uniqueCities;
  }

  async listPincodesByCity(city: string): Promise<string[]> {
    const locations = await this.locationsRepository.find({
      where: { city: city },
      select: ['pincode'],
      order: { pincode: 'ASC' },
    });

    const uniquePincodes = [...new Set(locations.map((loc) => loc.pincode))];
    return uniquePincodes;

  }
}
