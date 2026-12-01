import { ApiProperty } from '@nestjs/swagger';

export class ErrorDto {
  @ApiProperty({
    type: String,
    example: 'NOT_FOUND',
    description: 'Stable machine-readable error code.',
  })
  error_code!: string;

  @ApiProperty({ type: String, example: 'The request could not be completed.' })
  message!: string;

  @ApiProperty({
    type: String,
    format: 'uuid',
    description:
      'Server-generated correlation ID, also returned in x-request-id.',
  })
  request_id!: string;
}
