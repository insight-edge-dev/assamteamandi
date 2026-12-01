import {
  Injectable,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';
import type { Request } from 'express';
import { requireAdminBridge } from './admin-auth.service';

@Injectable()
export class AdminBridgeGuard implements CanActivate {
  canActivate(context: ExecutionContext) {
    requireAdminBridge(context.switchToHttp().getRequest<Request>());
    return true;
  }
}
