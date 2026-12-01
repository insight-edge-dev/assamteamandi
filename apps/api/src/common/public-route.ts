import { SetMetadata } from '@nestjs/common';
export const PUBLIC_ROUTE = 'atm.public';
export const PublicRoute = () => SetMetadata(PUBLIC_ROUTE, true);
