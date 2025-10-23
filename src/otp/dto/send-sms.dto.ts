import { ApiProperty } from "@nestjs/swagger";
import { IsArray, IsEnum, IsNotEmpty, IsOptional, IsPhoneNumber, IsString } from "class-validator";
import { MessageType } from "../providers/airtel-sms.provider";


export class SendSmsDto {
    @ApiProperty({
      description: 'SMS Message type',
      enum: MessageType,
      example: MessageType.SERVICE_EXPLICIT,
    })
    @IsEnum(MessageType)
    @IsNotEmpty()
    @IsString()
    message_type: MessageType;

    @ApiProperty({
      description: 'Template ID',
      example: '1234567890',
    })
    @IsString()
    @IsNotEmpty()
    templateId: string;

    @ApiProperty({
      description: 'Header Source Address',
      example: 'VALRCO',
    })
    @IsString()
    @IsNotEmpty()
    header: string;

    @ApiProperty({
      description: 'SMS Message',
      example: 'Hello, how are you?',
    })
    @IsString()
    @IsNotEmpty()
    message: string;

    @ApiProperty({
        description: 'Phone number without country code',
        example: '9876543210',
      })
      @IsArray()
      @IsString({ each: true })
      @IsNotEmpty()
      phone_numbers?: string[];
  }
  