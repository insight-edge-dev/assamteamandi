import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsEmail,
  IsIn,
  IsOptional,
  IsString,
  Length,
  Matches,
  MaxLength,
} from 'class-validator';
import { normalizePhoneInput, phoneInputPattern } from './identity-policy';

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;
const phone = ({ value }: { value: unknown }) => normalizePhoneInput(value);
const phoneDescription =
  'E.164 phone. Indian mobiles may omit +91 (spaces, dashes and a leading 0 are accepted); +91 numbers must be mobiles.';
export const purposes = [
  'SOURCING',
  'TRADING',
  'EXPORTING',
  'RESEARCH',
  'OTHER',
] as const;
export class LoginDto {
  @ApiProperty({ type: String, format: 'email' })
  @Transform(trim)
  @IsEmail()
  @MaxLength(254)
  email!: string;
  @ApiProperty({ type: String, minLength: 1, maxLength: 128, writeOnly: true })
  @IsString()
  @Length(1, 128)
  password!: string;
}
export class RegisterDto extends LoginDto {
  @ApiProperty({ type: String, minLength: 2, maxLength: 120 })
  @Transform(trim)
  @IsString()
  @Length(2, 120)
  fullName!: string;
  @ApiProperty({ type: String, minLength: 12, maxLength: 128, writeOnly: true })
  @IsString()
  @Length(12, 128)
  declare password: string;
  @ApiProperty({ type: String, description: phoneDescription })
  @Transform(phone)
  @IsString()
  @Matches(phoneInputPattern)
  phone!: string;
}
export class EmailDto {
  @ApiProperty({ type: String, format: 'email' })
  @Transform(trim)
  @IsEmail()
  @MaxLength(254)
  email!: string;
}
export class CodeDto {
  @ApiProperty({ type: String, writeOnly: true, pattern: '^[0-9]{6}$' })
  @IsString()
  @Matches(/^\d{6}$/)
  code!: string;
}
export class EmailLinkDto {
  @ApiProperty({ type: String, writeOnly: true, maxLength: 2048 })
  @IsString()
  @Matches(/^[A-Za-z0-9_.-]{20,2048}$/)
  token!: string;
}
export class ResetPasswordLinkDto extends EmailLinkDto {
  @ApiProperty({ type: String, minLength: 12, maxLength: 128, writeOnly: true })
  @IsString()
  @Length(12, 128)
  password!: string;
}
export class PhoneDto {
  @ApiProperty({ type: String, description: phoneDescription })
  @Transform(phone)
  @IsString()
  @Matches(phoneInputPattern)
  phone!: string;
}
export class PhoneCodeDto extends PhoneDto {
  @ApiProperty({ type: String, writeOnly: true })
  @IsString()
  @Matches(/^\d{6}$/)
  code!: string;
}
export class NameDto {
  @ApiProperty({ type: String })
  @Transform(trim)
  @IsString()
  @Length(2, 120)
  fullName!: string;
}
export class ProfessionalProfileDto {
  @ApiProperty({ type: String, enum: purposes })
  @IsIn(purposes)
  purpose!: (typeof purposes)[number];
  @ApiPropertyOptional({ type: String, maxLength: 160 })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(160)
  companyName?: string;
  @ApiPropertyOptional({ type: String, maxLength: 120 })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(120)
  city?: string;
}
export class AuthStatusDto {
  @ApiProperty({ type: Boolean }) authenticationAvailable!: boolean;
  @ApiProperty({ type: Boolean }) sessionAvailable!: boolean;
  @ApiProperty({ type: Boolean }) phoneVerificationAvailable!: boolean;
  @ApiProperty({
    type: Boolean,
    description: 'False while new accounts are closed (REGISTRATION_MODE).',
  })
  registrationAvailable!: boolean;
  @ApiPropertyOptional({ type: Boolean }) emailLinks?: boolean;
}
export class CsrfDto extends AuthStatusDto {
  @ApiProperty({ type: String }) csrfToken!: string;
}
export class NativeTokenDto {
  @ApiProperty({
    type: String,
    description:
      'Better Auth session token for the Authorization: Bearer header. Store it in the platform secure store; it is never refreshed and expires at expiresAt.',
  })
  accessToken!: string;
  @ApiProperty({ type: String, enum: ['Bearer'] }) tokenType!: 'Bearer';
  @ApiProperty({ type: String, format: 'date-time' }) expiresAt!: string;
}
export class ActionResultDto {
  @ApiProperty({ type: Boolean }) ok!: boolean;
  @ApiProperty({ type: String }) message!: string;
  @ApiProperty({
    type: String,
    enum: ['reset-password'],
    required: false,
    description:
      'Set when the client must route the user elsewhere, for example after an email link confirmed outside the registering browser.',
  })
  nextStep?: 'reset-password';
}
export class MeDto {
  @ApiProperty({ type: String, nullable: true }) id!: string | null;
  @ApiProperty({ type: String }) fullName!: string;
  @ApiProperty({ type: String }) email!: string;
  @ApiProperty({ type: String }) phone!: string;
  @ApiProperty({ type: Boolean }) emailVerified!: boolean;
  @ApiProperty({ type: Boolean }) phoneVerified!: boolean;
  @ApiProperty({
    type: String,
    enum: [
      'verify-email',
      'verify-phone',
      'complete-profile',
      'professional-profile',
      'ready',
    ],
  })
  nextStep!:
    | 'verify-email'
    | 'verify-phone'
    | 'complete-profile'
    | 'professional-profile'
    | 'ready';
  @ApiProperty({ type: ProfessionalProfileDto, nullable: true })
  professionalProfile!: ProfessionalProfileDto | null;
}
