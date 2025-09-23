import { IsEmail, IsNotEmpty, IsOptional, IsString, Matches, ValidateIf } from 'class-validator';

export class ForgotPasswordDto {
  @IsNotEmpty({ message: 'Email or phone number is required' })
  @IsString({ message: 'Value must be a string' })
  @ValidateIf((o) => {
    // Check if it's a valid email format
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    // Check if it's a 10-digit phone number
    const phoneRegex = /^[0-9]{10}$/;
    
    return emailRegex.test(o.value) || phoneRegex.test(o.value);
  })
  @Matches(/^([^\s@]+@[^\s@]+\.[^\s@]+|[0-9]{10})$/, {
    message: 'Value must be a valid email address or 10-digit phone number'
  })
  value: string; // Accepts either email or phone number
}


