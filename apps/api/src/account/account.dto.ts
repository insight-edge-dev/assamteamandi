import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsEmail,
  IsInt,
  IsOptional,
  IsString,
  Length,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import {
  normalizePhoneInput,
  phoneInputPattern,
} from '../auth/identity-policy';

const phone = ({ value }: { value: unknown }) => normalizePhoneInput(value);
const slug = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export class PageQueryDto {
  @ApiPropertyOptional({ type: Number, minimum: 1, maximum: 500 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(500)
  page?: number;
}

export class CurrentPasswordDto {
  @ApiProperty({ type: String, minLength: 1, maxLength: 128, writeOnly: true })
  @IsString()
  @Length(1, 128)
  currentPassword!: string;
}

export class ChangePasswordDto extends CurrentPasswordDto {
  @ApiProperty({ type: String, minLength: 12, maxLength: 128, writeOnly: true })
  @IsString()
  @Length(12, 128)
  newPassword!: string;
  @ApiProperty({
    type: Boolean,
    description: 'Sign out every other browser and app session.',
  })
  @IsBoolean()
  signOutOtherSessions!: boolean;
}

export class PhoneChangeRequestDto extends CurrentPasswordDto {
  @ApiProperty({
    type: String,
    description:
      'New phone. Indian mobiles may omit +91; other countries need + and the country code.',
  })
  @Transform(phone)
  @IsString()
  @Matches(phoneInputPattern)
  phone!: string;
}

export class EmailChangeRequestDto extends CurrentPasswordDto {
  @ApiProperty({ type: String, format: 'email', maxLength: 254 })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsEmail()
  @MaxLength(254)
  newEmail!: string;
}

export class PhoneChangeVerifyDto {
  @ApiProperty({ type: String })
  @Transform(phone)
  @IsString()
  @Matches(phoneInputPattern)
  phone!: string;
  @ApiProperty({ type: String, writeOnly: true, pattern: '^[0-9]{6}$' })
  @IsString()
  @Matches(/^\d{6}$/)
  code!: string;
}

export class DeletionRequestDto extends CurrentPasswordDto {
  @ApiProperty({ type: String, example: 'DELETE MY ACCOUNT' })
  @IsString()
  @Length(1, 40)
  confirmation!: string;
}

export class NotificationPreferencesInputDto {
  @ApiProperty({ type: Boolean })
  @IsBoolean()
  productUpdates!: boolean;
  @ApiProperty({ type: Boolean })
  @IsBoolean()
  educationalUpdates!: boolean;
}

export class SupplierSlugParam {
  @IsString()
  @Matches(slug)
  @Length(1, 100)
  company!: string;
}

export class TeaSlugParams extends SupplierSlugParam {
  @IsString()
  @Matches(slug)
  @Length(1, 100)
  tea!: string;
}

export class SavedStateQueryDto {
  @ApiPropertyOptional({
    type: String,
    description: 'Comma-separated supplier slugs (max 50).',
  })
  @IsOptional()
  @IsString()
  @Matches(/^[a-z0-9-]+(?:,[a-z0-9-]+){0,49}$/)
  suppliers?: string;
  @ApiPropertyOptional({
    type: String,
    description: 'Comma-separated company/tea slug pairs (max 50).',
  })
  @IsOptional()
  @IsString()
  @Matches(/^[a-z0-9-]+\/[a-z0-9-]+(?:,[a-z0-9-]+\/[a-z0-9-]+){0,49}$/)
  teas?: string;
}

/* Responses */

export class SavedFlagDto {
  @ApiProperty() saved!: boolean;
}

export class SavedStateTeaDto {
  @ApiProperty() company!: string;
  @ApiProperty() tea!: string;
}

export class SavedStateDto {
  @ApiProperty({ type: [String] }) suppliers!: string[];
  @ApiProperty({ type: [SavedStateTeaDto] }) teas!: SavedStateTeaDto[];
}

class PageDto {
  @ApiProperty() page!: number;
  @ApiProperty() limit!: number;
  @ApiProperty() total!: number;
  @ApiProperty() pages!: number;
}

export class SavedSupplierDto {
  @ApiProperty() slug!: string;
  @ApiProperty() name!: string;
  @ApiProperty() demo!: boolean;
  @ApiProperty({ type: String, nullable: true }) location!: string | null;
  @ApiProperty() verified!: boolean;
  @ApiProperty({ format: 'date-time' }) savedAt!: string;
}

export class SavedSupplierPageDto extends PageDto {
  @ApiProperty({
    description: 'Saved suppliers that are no longer public (count only).',
  })
  unavailable!: number;
  @ApiProperty({ type: [SavedSupplierDto] }) items!: SavedSupplierDto[];
}

export class SavedTeaDto {
  @ApiProperty() slug!: string;
  @ApiProperty() title!: string;
  @ApiProperty() teaType!: string;
  @ApiProperty({ type: String, nullable: true }) grade!: string | null;
  @ApiProperty() companySlug!: string;
  @ApiProperty() companyName!: string;
  @ApiProperty({ format: 'date-time' }) savedAt!: string;
}

export class SavedTeaPageDto extends PageDto {
  @ApiProperty() unavailable!: number;
  @ApiProperty({ type: [SavedTeaDto] }) items!: SavedTeaDto[];
}

class ActivitySupplierDto {
  @ApiProperty() slug!: string;
  @ApiProperty() name!: string;
}

class ActivityTeaDto {
  @ApiProperty() slug!: string;
  @ApiProperty() title!: string;
}

export class ContactActivityDto {
  @ApiProperty() id!: string;
  @ApiProperty({ format: 'date-time' }) createdAt!: string;
  @ApiProperty({ enum: ['WHATSAPP', 'PHONE', 'EMAIL', 'WEBSITE'] })
  channel!: string;
  @ApiProperty({ description: 'Opened from a wholesale quote.' })
  fromRate!: boolean;
  @ApiProperty({
    type: ActivitySupplierDto,
    nullable: true,
    description: 'Null when the supplier is no longer public.',
  })
  supplier!: ActivitySupplierDto | null;
  @ApiProperty({ type: ActivityTeaDto, nullable: true })
  tea!: ActivityTeaDto | null;
  @ApiProperty() teaUnavailable!: boolean;
}

export class ContactActivityPageDto extends PageDto {
  @ApiProperty({
    type: String,
    nullable: true,
    enum: ['SOURCING', 'TRADING', 'EXPORTING', 'RESEARCH', 'OTHER'],
    description:
      'Purpose stated on the account before the first contact (not per click).',
  })
  purpose!: string | null;
  @ApiProperty({ type: [ContactActivityDto] }) items!: ContactActivityDto[];
}

export class NotificationDto {
  @ApiProperty() id!: string;
  @ApiProperty() type!: string;
  @ApiProperty({
    enum: ['SECURITY', 'ACCOUNT', 'PRODUCT_UPDATES', 'EDUCATIONAL'],
  })
  category!: string;
  @ApiProperty() title!: string;
  @ApiProperty() message!: string;
  @ApiProperty({
    type: String,
    nullable: true,
    description: 'Internal path within the platform, never an external URL.',
  })
  destination!: string | null;
  @ApiProperty({ format: 'date-time' }) createdAt!: string;
  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  readAt!: string | null;
}

export class NotificationPageDto extends PageDto {
  @ApiProperty() unread!: number;
  @ApiProperty({ type: [NotificationDto] }) items!: NotificationDto[];
}

export class UnreadCountDto {
  @ApiProperty() unread!: number;
}

export class NotificationPreferencesDto {
  @ApiProperty({
    enum: [true],
    description: 'Security notices cannot be turned off.',
  })
  security!: true;
  @ApiProperty({ enum: [true] }) account!: true;
  @ApiProperty() productUpdates!: boolean;
  @ApiProperty() educationalUpdates!: boolean;
}

export class SessionDto {
  @ApiProperty() id!: string;
  @ApiProperty({ enum: ['browser', 'app'] }) kind!: 'browser' | 'app';
  @ApiProperty() current!: boolean;
  @ApiProperty({ format: 'date-time' }) createdAt!: string;
  @ApiProperty({
    type: String,
    format: 'date-time',
    nullable: true,
    description: 'Last request in this browser; not recorded for apps.',
  })
  lastActiveAt!: string | null;
  @ApiProperty({ format: 'date-time' }) expiresAt!: string;
}

export class SecurityEventDto {
  @ApiProperty() type!: string;
  @ApiProperty({ format: 'date-time' }) createdAt!: string;
}

export class PendingEmailChangeDto {
  @ApiProperty({ format: 'email' }) email!: string;
  @ApiProperty({ format: 'date-time' }) expiresAt!: string;
}

export class SecurityOverviewDto {
  @ApiProperty() emailVerified!: boolean;
  @ApiProperty() phoneVerified!: boolean;
  @ApiProperty() passwordSet!: boolean;
  @ApiProperty({
    enum: ['available'],
    description: 'Email address changes are confirmed from the new inbox.',
  })
  emailChange!: 'available';
  @ApiProperty({
    type: () => PendingEmailChangeDto,
    nullable: true,
    description:
      'An unconfirmed change; the current address stays in use until then.',
  })
  pendingEmailChange!: PendingEmailChangeDto | null;
  @ApiProperty({ type: [SessionDto] }) sessions!: SessionDto[];
  @ApiProperty({ type: [SecurityEventDto] }) events!: SecurityEventDto[];
}

export class DeletionStatusDto {
  @ApiProperty() eligible!: boolean;
  @ApiProperty({
    type: [String],
    enum: ['ORGANIZATION_MEMBERSHIP', 'ADMIN_ACCESS'],
  })
  blockers!: string[];
  @ApiProperty() confirmation!: string;
}

class OverviewListDto {
  @ApiProperty() total!: number;
}

export class OverviewSuppliersDto extends OverviewListDto {
  @ApiProperty({ type: [SavedSupplierDto] }) items!: SavedSupplierDto[];
}
export class OverviewTeasDto extends OverviewListDto {
  @ApiProperty({ type: [SavedTeaDto] }) items!: SavedTeaDto[];
}
export class OverviewActivityDto extends OverviewListDto {
  @ApiProperty({ type: [ContactActivityDto] }) items!: ContactActivityDto[];
}
class OverviewNotificationDto {
  @ApiProperty() id!: string;
  @ApiProperty() type!: string;
  @ApiProperty() title!: string;
  @ApiProperty({ format: 'date-time' }) createdAt!: string;
  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  readAt!: string | null;
}
export class OverviewNotificationsDto {
  @ApiProperty() unread!: number;
  @ApiProperty({ type: [OverviewNotificationDto] })
  items!: OverviewNotificationDto[];
}

export class AccountOverviewDto {
  @ApiProperty({ type: OverviewSuppliersDto })
  savedSuppliers!: OverviewSuppliersDto;
  @ApiProperty({ type: OverviewTeasDto }) savedTeas!: OverviewTeasDto;
  @ApiProperty({ type: OverviewActivityDto })
  contactActivity!: OverviewActivityDto;
  @ApiProperty({ type: OverviewNotificationsDto })
  notifications!: OverviewNotificationsDto;
}
