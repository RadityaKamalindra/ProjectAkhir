import { Body, Controller, Get, HttpCode, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { CurrentUser, Public } from '../common/decorators';
import { ResponseMessage } from '../common/interceptors/response.interceptor';
import { AuthUser } from '../common/types';
import { AuthService } from './auth.service';
import { ConfirmActivationDto, LoginDto, RefreshDto, RequestActivationDto } from './dto/auth.dto';

@ApiTags('Auth')
@Controller('auth')
export class AuthController {
  constructor(private auth: AuthService) {}

  @Public() @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post('activate/request') @HttpCode(200)
  @ApiOperation({ summary: 'Minta kode aktivasi (NIS + email sekolah, dicocokkan dengan allowlist)' })
  requestActivation(@Body() dto: RequestActivationDto) { return this.auth.requestActivation(dto); }

  @Public() @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('activate/confirm')
  @ResponseMessage('Akun berhasil diaktifkan')
  @ApiOperation({ summary: 'Konfirmasi kode dan buat password CompeteHub' })
  confirmActivation(@Body() dto: ConfirmActivationDto) { return this.auth.confirmActivation(dto); }

  @Public() @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('login') @HttpCode(200)
  @ResponseMessage('Login berhasil')
  @ApiOperation({ summary: 'Login' })
  login(@Body() dto: LoginDto) { return this.auth.login(dto); }

  @Public() @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @Post('refresh') @HttpCode(200)
  @ApiOperation({ summary: 'Tukar refresh token (rotasi: token lama langsung tidak berlaku)' })
  refresh(@Body() dto: RefreshDto) { return this.auth.refresh(dto.refreshToken); }

  @Public()
  @Post('logout') @HttpCode(200)
  @ApiOperation({ summary: 'Logout: mencabut sesi refresh token' })
  logout(@Body() dto: RefreshDto) { return this.auth.logout(dto.refreshToken); }

  @ApiBearerAuth()
  @Get('me')
  @ApiOperation({ summary: 'Informasi akun aktif' })
  me(@CurrentUser() user: AuthUser) { return user; }
}
