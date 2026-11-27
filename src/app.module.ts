import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AchievementsModule } from './achievements/achievements.module';
import { AuditLogsModule } from './audit-logs/audit-logs.module';
import { AuthModule } from './auth/auth.module';
import { CategoriesModule } from './categories/categories.module';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter';
import { JwtAuthGuard } from './common/guards/jwt-auth.guard';
import { RolesGuard } from './common/guards/roles.guard';
import { ResponseInterceptor } from './common/interceptors/response.interceptor';
import { CompetitionsModule } from './competitions/competitions.module';
import { buildDataSourceOptions } from './database/data-source';
import { GamificationModule } from './gamification/gamification.module';
import { MailModule } from './mail/mail.module';
import { NotificationsModule } from './notifications/notifications.module';
import { PublicModule } from './public/public.module';
import { RegistrationsModule } from './registrations/registrations.module';
import { StorageModule } from './storage/storage.module';
import { StudentsModule } from './students/students.module';
import { TeamsModule } from './teams/teams.module';
import { UsersModule } from './users/users.module';
import { VerificationModule } from './verification/verification.module';

function validateEnv(env: Record<string, any>) {
  const missing = ['DATABASE_URL', 'JWT_ACCESS_SECRET'].filter((k) => !env[k]);
  if (missing.length) throw new Error(`Environment variable wajib belum diisi: ${missing.join(', ')}`);
  if (String(env.JWT_ACCESS_SECRET).length < 32) throw new Error('JWT_ACCESS_SECRET minimal 32 karakter');
  if (env.NODE_ENV === 'production' && String(env.DB_SYNCHRONIZE) === 'true') {
    throw new Error('DB_SYNCHRONIZE=true tidak boleh dipakai di production. Gunakan migration.');
  }
  return env;
}

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, validate: validateEnv }),
    ThrottlerModule.forRoot({
      throttlers: [{ ttl: 60_000, limit: 120 }],
      // Hanya untuk pengujian otomatis lokal; diabaikan di production.
      skipIf: () => process.env.THROTTLE_DISABLED === 'true' && process.env.NODE_ENV !== 'production',
    }),
    TypeOrmModule.forRootAsync({ inject: [ConfigService], useFactory: (cfg: ConfigService) => buildDataSourceOptions(cfg) }),
    AuditLogsModule, NotificationsModule, StorageModule, MailModule, UsersModule, StudentsModule,
    AuthModule, CategoriesModule, CompetitionsModule, TeamsModule, RegistrationsModule,
    AchievementsModule, GamificationModule, VerificationModule, PublicModule,
  ],
  providers: [
    // Urutan: rate limit → autentikasi → role.
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
    { provide: APP_INTERCEPTOR, useClass: ResponseInterceptor },
    { provide: APP_FILTER, useClass: AllExceptionsFilter },
  ],
})
export class AppModule {}
