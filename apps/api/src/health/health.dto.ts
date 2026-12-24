import { ApiProperty } from '@nestjs/swagger';

export class HealthDto {
  @ApiProperty({ type: String, enum: ['ok'], example: 'ok' })
  status!: 'ok';

  @ApiProperty({ type: String, enum: ['assam-tea-mandi-api'] })
  service!: 'assam-tea-mandi-api';
}

export class ReadinessChecksDto {
  @ApiProperty({ type: String, enum: ['ok', 'fail'] })
  database!: 'ok' | 'fail';

  @ApiProperty({ type: String, enum: ['ok', 'fail', 'not_configured'] })
  email!: 'ok' | 'fail' | 'not_configured';
}

export class ReadinessDto {
  @ApiProperty({ type: String, enum: ['ready', 'not_ready'] })
  status!: 'ready' | 'not_ready';

  @ApiProperty({ type: ReadinessChecksDto })
  checks!: ReadinessChecksDto;
}
