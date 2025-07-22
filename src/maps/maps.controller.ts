import { Controller, Get, Param, Query } from '@nestjs/common';
import { MapsService } from './maps.service';

@Controller('maps')
export class MapsController {

    constructor(
        private readonly mapsService: MapsService,
    ) {}

    @Get('token')
    async getToken() {
        return this.mapsService.getMapplsToken();
    }

    @Get('search')
    async getAddressSearch(@Query('token') token: string, @Query('address') address: string) {
        if (!token || !address) {
            return {
                error: 'Token and searchText are required parameters.'
            };
        }
        else{
            return this.mapsService.getSearchAddress(token, address);
        }
    }

    
}
