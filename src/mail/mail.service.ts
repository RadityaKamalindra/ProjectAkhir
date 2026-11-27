import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as nodemailer from 'nodemailer';

@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);
  private transporter: nodemailer.Transporter | null = null;
  private from: string;
  private isProd: boolean;

  constructor(cfg: ConfigService) {
    this.from = cfg.get('SMTP_FROM') || 'CompeteHub <no-reply@competehub.local>';
    this.isProd = cfg.get('NODE_ENV') === 'production';
    const host = cfg.get<string>('SMTP_HOST');
    if (host) {
      this.transporter = nodemailer.createTransport({
        host,
        port: Number(cfg.get('SMTP_PORT') || 587),
        auth: cfg.get('SMTP_USER') ? { user: cfg.get('SMTP_USER'), pass: cfg.get('SMTP_PASS') } : undefined,
      });
    }
  }

  async sendActivationCode(to: string, code: string, minutes: number) {
    if (!this.transporter) {
      // Mode uji backend: tanpa SMTP. Kode HANYA dicetak di luar production.
      if (!this.isProd) this.logger.warn(`[DEV] Kode aktivasi untuk ${to}: ${code} (berlaku ${minutes} menit)`);
      else this.logger.error('SMTP belum dikonfigurasi di production; email aktivasi tidak terkirim.');
      return;
    }
    await this.transporter.sendMail({
      from: this.from, to,
      subject: 'Kode aktivasi akun CompeteHub',
      text: `Kode aktivasi akun CompeteHub kamu: ${code}\nBerlaku ${minutes} menit. Jangan bagikan kode ini kepada siapa pun.`,
    });
  }
}
