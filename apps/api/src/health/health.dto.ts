import { ApiProperty } from '@nestjs/swagger';

export class HealthDto {
  @ApiProperty({ type: String, enum: ['ok'], example: 'ok' })
  status!: 'ok';

  @ApiProperty({ type: String, enum: ['assam-tea-mandi-api'] })
  service!: 'assam-tea-mandi-api';
}
