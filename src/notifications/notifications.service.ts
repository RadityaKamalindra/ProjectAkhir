import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, Repository } from 'typeorm';
import { Notification } from './notification.entity';
import { PaginationDto, paginated } from '../common/pagination';

@Injectable()
export class NotificationsService {
  constructor(@InjectRepository(Notification) private repo: Repository<Notification>) {}

  async create(userId: string, title: string, message: string, type = 'GENERAL', manager?: EntityManager) {
    const repo = manager ? manager.getRepository(Notification) : this.repo;
    await repo.insert({ userId, title, message, type });
  }

  async list(userId: string, q: PaginationDto, unreadOnly?: boolean) {
    const qb = this.repo.createQueryBuilder('n').where('n.userId = :userId', { userId })
      .orderBy('n.createdAt', 'DESC').skip((q.page - 1) * q.limit).take(q.limit);
    if (unreadOnly) qb.andWhere('n.isRead = false');
    const [items, total] = await qb.getManyAndCount();
    return paginated(items, total, q);
  }

  async markRead(userId: string, id: string) {
    // Filter userId di query: notifikasi milik orang lain = 404 (tidak membocorkan keberadaan).
    const res = await this.repo.update({ id, userId }, { isRead: true });
    if (!res.affected) throw new NotFoundException('Notifikasi tidak ditemukan');
    return { id, isRead: true };
  }

  async readAll(userId: string) {
    const res = await this.repo.update({ userId, isRead: false }, { isRead: true });
    return { updated: res.affected ?? 0 };
  }
}
