import { IsString, Length, Matches } from 'class-validator';

export class CreateLocationDto {
  @IsString()
  @Length(6, 6)
  @Matches(/^\d{6}$/, { message: 'Pincode must be a 6-digit number' })
  pincode: string;

  @IsString()
  @Length(1, 100)
  city: string;

  @IsString()
  @Length(1, 100)
  state: string;

  @IsString()
  @Length(1, 10)
  stdCode: string;
}
