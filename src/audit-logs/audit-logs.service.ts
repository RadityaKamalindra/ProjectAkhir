import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, Repository } from 'typeorm';
import { AuditLog } from './audit-log.entity';
import { PaginationDto, paginated } from '../common/pagination';

const FORBIDDEN_KEYS = ['password', 'passwordhash', 'token', 'refreshtoken', 'accesstoken', 'code', 'activationcode'];

function sanitize(meta?: Record<string, any>) {
  if (!meta) return null;
  const out: Record<string, any> = {};
  for (const [k, v] of Object.entries(meta)) {
    if (FORBIDDEN_KEYS.includes(k.toLowerCase())) continue;
    out[k] = v;
  }
  return out;
}

@Injectable()
export class AuditLogsService {
  private readonly logger = new Logger(AuditLogsService.name);
  constructor(@InjectRepository(AuditLog) private repo: Repository<AuditLog>) {}

  /** Append-only. Boleh dipanggil dengan EntityManager agar ikut transaksi pemanggil. */
  async log(
    actorUserId: string | null,
    action: string,
    entityType?: string,
    entityId?: string,
    metadata?: Record<string, any>,
    manager?: EntityManager,
  ) {
    const repo = manager ? manager.getRepository(AuditLog) : this.repo;
    try {
      await repo.insert({ actorUserId, action, entityType: entityType ?? null, entityId: entityId ?? null, metadata: sanitize(metadata) });
    } catch (e) {
      if (manager) throw e; // dalam transaksi: gagal audit = rollback
      this.logger.error(`Gagal menulis audit log: ${action}`);
    }
  }

  async list(q: PaginationDto & { action?: string }) {
    const qb = this.repo.createQueryBuilder('a').orderBy('a.createdAt', 'DESC').skip((q.page - 1) * q.limit).take(q.limit);
    if (q.action) qb.andWhere('a.action = :action', { action: q.action });
    const [items, total] = await qb.getManyAndCount();
    return paginated(items, total, q);
  }
}
