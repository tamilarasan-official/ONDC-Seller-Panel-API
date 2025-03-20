import { BadRequestException, Injectable } from '@nestjs/common';
import { CreateLocationDto } from './dto/create-location.dto';
import { UpdateLocationDto } from './dto/update-location.dto';
import { InjectRepository } from '@nestjs/typeorm';
import { Location } from './entities/location.entity';
import { Repository } from 'typeorm';
import { ResponseDto } from 'src/shared/response.dto';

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

  async listStates() {
    const locations = await this.locationsRepository.find({
      select: ['state'],
      order: { state: 'ASC' },
    });

    if(locations.length === 0) {
      throw new BadRequestException(
        new ResponseDto(false, 'No states found.', 404),
      );
    }

    const uniqueStates = [...new Set(locations.map((loc) => loc.state))];

    return new ResponseDto(
      true,
      'States retrieved successfully',
      201,
      uniqueStates,
    );
  }

  async listCitiesByState(state: string) {
    if (!state || !/^[a-zA-Z\s&]+$/.test(state)) {
      throw new BadRequestException(
        new ResponseDto(false, `Given state invalid`, 404),
      );
    }

    const locations = await this.locationsRepository.find({
      where: { state },
      select: ['city'],
      order: { city: 'ASC' },
    });

    if(locations.length === 0) {
      throw new BadRequestException(
        new ResponseDto(false, 'No cities found.', 404),
      );
    }

    const uniqueCities = [...new Set(locations.map((loc) => loc.city))];
    return new ResponseDto(
      true,
      'Cities retrieved successfully',
      201,
      uniqueCities,
    );
  }

  async listPincodesByCity(city: string) {
    
    if (!city || !/^[a-zA-Z\s]+$/.test(city)) {
      throw new BadRequestException(
        new ResponseDto(false, 'Invalid city.', 404),
      );
    }
    const locations = await this.locationsRepository.find({
      where: { city: city },
      select: ['pincode'],
      order: { pincode: 'ASC' },
    });

    if(locations.length === 0) {
      throw new BadRequestException(
        new ResponseDto(false, 'No pincodes found.', 404),
      );
    }

    const uniquePincodes = [...new Set(locations.map((loc) => loc.pincode))];
    return new ResponseDto(
      true,
      'Pincodes retrieved successfully',
      201,
      uniquePincodes,
    );
  }
}
