import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AUTH_ONLY_KEY } from '../decorators/authenticated.decorator';
import {
  ALL_PERMISSIONS_KEY,
  PERMISSIONS_KEY,
} from '../decorators/require-permission.decorator';
import { AuthenticatedUser } from '../interfaces/authenticated-user.interface';

/**
 * Fail-closed: handler TANPA @RequirePermission DAN TANPA @Authenticated
 * ditolak — pasang salah satunya di setiap endpoint yang berada di belakang
 * JwtAuthGuard. Super Admin (role bernama "Super Admin"/"superadmin", atau
 * role_id 1) bypass semua pengecekan permission.
 */
@Injectable()
export class PermissionsGuard implements CanActivate {
  constructor(private reflector: Reflector) { }

  canActivate(context: ExecutionContext): boolean {
    const requiredPermissions = this.reflector.getAllAndOverride<string[]>(
      PERMISSIONS_KEY,
      [context.getHandler(), context.getClass()],
    );
    const allRequiredPermissions = this.reflector.getAllAndOverride<string[]>(
      ALL_PERMISSIONS_KEY,
      [context.getHandler(), context.getClass()],
    );
    const authOnly = this.reflector.getAllAndOverride<boolean>(
      AUTH_ONLY_KEY,
      [context.getHandler(), context.getClass()],
    );

    if (
      !requiredPermissions?.length &&
      !allRequiredPermissions?.length &&
      !authOnly
    ) {
      throw new ForbiddenException(
        'Endpoint ini belum diberi @RequirePermission atau @Authenticated',
      );
    }

    const user = context.switchToHttp().getRequest().user as
      | AuthenticatedUser
      | undefined;
    if (!user) {
      throw new ForbiddenException('User not authenticated');
    }

    if (!requiredPermissions?.length && !allRequiredPermissions?.length) {
      return true; // @Authenticated() saja — cukup login
    }

    if (this.isSuperAdmin(user)) {
      return true;
    }

    const userPermissions = this.extractUserPermissions(user);
    const hasAllPermissions = (allRequiredPermissions ?? []).every((required) =>
      this.matchesPermission(required, userPermissions),
    );
    const hasAnyPermission = (requiredPermissions ?? []).some((required) =>
      this.matchesPermission(required, userPermissions),
    );

    if (
      !hasAllPermissions ||
      ((requiredPermissions?.length ?? 0) > 0 && !hasAnyPermission)
    ) {
      const required = [
        ...(allRequiredPermissions ?? []),
        ...(requiredPermissions ?? []),
      ];
      throw new ForbiddenException(
        `Required permissions: ${required.join(', ')}`,
      );
    }

    return true;
  }

  private isSuperAdmin(user: AuthenticatedUser): boolean {
    const roleName = user.role?.name.trim().toLowerCase();

    return roleName === "super admin" || roleName === "superadmin";
  }

  private extractUserPermissions(user: AuthenticatedUser): string[] {
    return user.permissions ?? [];
  }

  private matchesPermission(required: string, userPerms: string[]): boolean {
    if (userPerms.includes('*')) return true;
    if (userPerms.includes(required)) return true;

    const [resource, action] = required.split(':');
    if (userPerms.includes(`${resource}:*`)) return true;
    if (action && userPerms.includes(`${resource}:${action}:*`)) return true;

    return false;
  }
}
