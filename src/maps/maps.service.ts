import { Injectable } from '@nestjs/common';
import axios from 'axios';
import { ConfigService } from '@nestjs/config';
import { ResponseDto } from 'src/shared/response.dto';


@Injectable()
export class MapsService {

    constructor(private configService: ConfigService) {}

    async getMapplsToken() {
        const apiKey = this.configService.get<string>('MAPPLS_API_KEY');
        const clientId = this.configService.get<string>('MAPPLS_CLIENT_ID');
        const clientSecret = this.configService.get<string>('MAPPLS_CLIENT_SECRET');
        const tokenBaseUrl = this.configService.get<string>('MAPPLS_TOKEN_BASE_URL');

        if (!apiKey || !clientId || !clientSecret) {
            throw new Error('Mappls API credentials are not configured properly.');
        }

        try {
            const headers = {
                'Content-Type': 'application/x-www-form-urlencoded',
                'Accept': 'application/json'
            };

            console.log('Fetching Mappls token with clientId:', clientId);
            console.log('clientSecret:', clientSecret);
            console.log('Token Base URL:', tokenBaseUrl);
            console.log('apiKey:', apiKey);

            const params = new URLSearchParams();
            params.append('grant_type', 'client_credentials');
            params.append('client_id', clientId);
            params.append('client_secret', clientSecret);

            const response = await axios.post(`${tokenBaseUrl}/api/security/oauth/token`, params, { headers });

            if (response.status !== 200) {
                return ResponseDto.errorResponse(
                    'Failed to fetch token',
                    500,
                    { error: response.statusText }
                );
            }

            if (!response.data || !response.data.access_token) {
                return ResponseDto.errorResponse(
                    'Access token not found in response',
                    500,
                    { error: 'Access token not found' }
                );
            }

            return ResponseDto.successResponse(
                'Token fetched successfully',
                { data: response.data },
                200
            );
        } catch (error) {
            console.error('Axios Error:', error?.response?.data || error.message);
            return  ResponseDto.errorResponse(
                'Failed to fetch token',
                500,
                { error: error?.response?.data || error.message }
            );
        }
    }


}
