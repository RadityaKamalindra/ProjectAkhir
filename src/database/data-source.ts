import { ConfigService } from '@nestjs/config';
import { DataSourceOptions } from 'typeorm';
import { ALL_ENTITIES } from './entities';

export function buildDataSourceOptions(cfg: Pick<ConfigService, 'get'>): DataSourceOptions {
  const ssl = String(cfg.get('DB_SSL') ?? 'true') === 'true';
  return {
    type: 'postgres',
    url: cfg.get<string>('DATABASE_URL'),
    ssl: ssl ? { rejectUnauthorized: false } : false, // Supabase pooler memakai sertifikat yang tidak selalu ada di trust store lokal
    entities: ALL_ENTITIES,
    synchronize: String(cfg.get('DB_SYNCHRONIZE') ?? 'false') === 'true',
    logging: cfg.get('NODE_ENV') === 'development' ? ['error', 'warn'] : ['error'],
  };
}
