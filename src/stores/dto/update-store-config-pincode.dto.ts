import { IsNotEmpty, IsString } from 'class-validator';

export class UpdateStoreConfigPincodeDto {
  @IsNotEmpty({ message: 'Pincode is required' })
  @IsString()
  pincode: string;
}
