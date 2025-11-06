import { IsEnum, IsInt, IsNotEmpty, IsString } from 'class-validator';

export class CreateReplyDto {
  @IsEnum(['store', 'item'])
  review_type: 'store' | 'item';

  @IsInt()
  review_id: number;

  @IsString()
  @IsNotEmpty()
  reply_text: string;

  @IsString()
  @IsNotEmpty()
  reply_user_phone: string;
}

export class UpdateReplyDto {
  @IsString()
  @IsNotEmpty()
  reply_text: string;
}

