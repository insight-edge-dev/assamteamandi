import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString, IsUUID, Matches } from 'class-validator';
export const contactKinds = ['WHATSAPP', 'PHONE', 'EMAIL', 'WEBSITE'] as const;
export class CreateIntentDto {
  @ApiProperty({ type: String })
  @IsString()
  @Matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
  companySlug!: string;
  @ApiPropertyOptional({ type: String, format: 'uuid' })
  @IsOptional()
  @IsUUID()
  productId?: string;
  @ApiPropertyOptional({ type: String, format: 'uuid' })
  @IsOptional()
  @IsUUID()
  rateId?: string;
  @ApiProperty({ type: String, enum: contactKinds })
  @IsIn(contactKinds)
  channel!: (typeof contactKinds)[number];
}
export class ContactOptionsDto {
  @ApiProperty({ type: [String], enum: contactKinds })
  channels!: (typeof contactKinds)[number][];
}
export class ContactIntentDto {
  @ApiProperty({ type: String, format: 'uuid' }) id!: string;
  @ApiProperty({ type: String }) companyName!: string;
  @ApiProperty({ type: String }) companySlug!: string;
  @ApiPropertyOptional({ type: String }) productTitle?: string;
  @ApiPropertyOptional({ type: String }) productSlug?: string;
  @ApiPropertyOptional({ type: String, format: 'uuid' }) rateId?: string;
  @ApiProperty({ type: String, enum: contactKinds })
  channel!: (typeof contactKinds)[number];
  @ApiProperty({ type: String, format: 'date-time' }) expiresAt!: string;
}
export class ContactResolutionDto {
  @ApiProperty({ type: String }) destination!: string;
  @ApiProperty({ type: String, format: 'uuid' }) eventId!: string;
}
export class AccountContextDto {
  @ApiPropertyOptional({ type: String }) email?: string;
  @ApiPropertyOptional({ type: String }) phone?: string;
  @ApiPropertyOptional({ type: String, format: 'uuid' }) intentId?: string;
  @ApiPropertyOptional({
    type: [String],
    description:
      'Contact selections made in this browser session, oldest first (at most 10). A tab resumes its own selection only if it is listed here.',
  })
  intentIds?: string[];
}
