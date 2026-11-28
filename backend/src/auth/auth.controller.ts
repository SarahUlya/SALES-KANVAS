
import {
  Controller,
  Post,
  Get,
  Body,
  UseGuards,
  HttpCode,
  HttpStatus,
} from "@nestjs/common";
import {
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from "@nestjs/swagger";
import { AuthService } from "./auth.service";
import { LoginDto } from "./dto/login.dto";
import { RefreshDto } from "./dto/refresh.dto";
import { JwtAuthGuard } from "./guards/jwt-auth.guard";
import { CurrentUser } from "./decorators/current-user.decorator";
import { ResponseMessage } from "../common/decorators/response-message.decorator";
import { Authenticated } from "../common/decorators/authenticated.decorator";
import { PermissionsGuard } from "../common/guards/permission.guard";
import { AuthenticatedUser } from "../common/interfaces/authenticated-user.interface";
import { AUTH } from "./auth.constants";

@ApiTags("Auth")
@Controller("auth")
export class AuthController {
  constructor(private readonly authService: AuthService) { }

  @Post("login")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Login pengguna" })
  @ApiResponse({ status: 200, description: "Login berhasil" })
  @ApiResponse({ status: 401, description: "Username atau password tidak valid" })
  @ResponseMessage(AUTH.LOGIN_SUCCESSFUL)
  async login(@Body() dto: LoginDto) {
    const { user, accessToken, refreshToken } =
      await this.authService.login(dto);

    return {
      access_token: accessToken,
      refresh_token: refreshToken,
      user: toSafeUser(user),
    };
  }

  @Post("refresh")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Memperbarui access token" })
  @ApiResponse({ status: 200, description: "Token berhasil diperbarui" })
  @ApiResponse({ status: 401, description: "Refresh token tidak valid" })
  @ResponseMessage(AUTH.TOKEN_REFRESHED)
  async refresh(@Body() dto: RefreshDto) {
    const { accessToken, refreshToken } =
      await this.authService.refreshToken(dto.refresh_token);

    return {
      access_token: accessToken,
      refresh_token: refreshToken,
    };
  }

  @Post("logout")
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @Authenticated()
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @ApiOperation({ summary: "Logout pengguna" })
  @ApiResponse({ status: 200, description: "Logout berhasil" })
  @ApiResponse({ status: 401, description: "Token tidak valid atau tidak tersedia" })
  @ResponseMessage(AUTH.LOGOUT_SUCCESSFUL)
  async logout(@CurrentUser() user: AuthenticatedUser) {
    await this.authService.logout(user.id_user);
    return null;
  }

  @Get("me")
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @Authenticated()
  @ApiBearerAuth()
  @ApiOperation({ summary: "Mendapatkan profil pengguna yang sedang login" })
  @ApiResponse({ status: 200, description: "Profil pengguna berhasil ditemukan" })
  @ApiResponse({ status: 401, description: "Token tidak valid atau tidak tersedia" })
  me(@CurrentUser() user: AuthenticatedUser) {
    return toSafeUser(user);
  }
}

function toSafeUser(user: AuthenticatedUser) {
  const { ...safeUser } = user;
  return safeUser;
}
