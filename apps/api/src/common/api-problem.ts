import { HttpException } from '@nestjs/common';

/** Only server-authored, public-safe messages belong here; never provider error text. */
export class ApiProblem extends HttpException {
  constructor(
    public readonly code: string,
    public readonly publicMessage: string,
    status: number,
  ) {
    super(publicMessage, status);
  }
}
