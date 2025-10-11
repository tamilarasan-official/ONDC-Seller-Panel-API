import { IsString, IsOptional, IsEmail, IsEnum, IsNumber } from 'class-validator';
import { DeletionRequestStatus, DeletionRequestSource } from '../entities/account-deletion-request.entity';


export class WebDeletionRequestDto {
  @IsEmail({}, { message: 'Please provide a valid email address' })
  email: string;

  @IsString({ message: 'Please provide a valid phone number' })
  phone_number: string;

  @IsString({ message: 'Please provide a reason for account deletion' })
  reason: string;
}

export class ReviewDeletionRequestDto {
  @IsEnum(DeletionRequestStatus)
  status: DeletionRequestStatus;

  @IsOptional()
  @IsString()
  admin_notes?: string;
}

export class DeletionRequestResponseDto {
  id: number;
  user: {
    id: number;
    name: string;
    email: string;
    phone_number?: string;
  };
  reason?: string;
  status: DeletionRequestStatus;
  source: DeletionRequestSource;
  ip_address?: string;
  reviewed_by?: {
    id: number;
    name: string;
    email: string;
  };
  admin_notes?: string;
  reviewed_at?: Date;
  completed_at?: Date;
  created_at: Date;
  updated_at: Date;
}
