import {
  applyDecorators,
  SetMetadata,
  UseGuards,
  type CanActivate,
  type Type,
} from '@nestjs/common';

export const ADMIN_ROUTE = 'atm.admin';
export const AdminRoute = (bridgeGuard: Type<CanActivate>) =>
  applyDecorators(SetMetadata(ADMIN_ROUTE, true), UseGuards(bridgeGuard));
