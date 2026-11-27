import { Injectable, Logger, BadRequestException, InternalServerErrorException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { promises as fs } from 'fs';
import * as path from 'path';

export type DetectedFile = { mime: 'image/jpeg' | 'image/png' | 'application/pdf'; ext: 'jpg' | 'png' | 'pdf' };

/** Deteksi tipe file dari magic bytes, bukan dari ekstensi atau header kiriman klien. */
export function detectFileType(buf: Buffer): DetectedFile | null {
  if (buf.length > 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return { mime: 'image/jpeg', ext: 'jpg' };
  if (buf.length > 8 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return { mime: 'image/png', ext: 'png' };
  if (buf.length > 5 && buf.subarray(0, 5).toString('latin1') === '%PDF-') return { mime: 'application/pdf', ext: 'pdf' };
  return null;
}

@Injectable()
export class StorageService {
  private readonly logger = new Logger(StorageService.name);
  private supabase: SupabaseClient | null = null;
  private bucket: string;
  private localDir: string;
  private signedSeconds: number;

  constructor(cfg: ConfigService) {
    const url = cfg.get<string>('SUPABASE_URL');
    const key = cfg.get<string>('SUPABASE_SERVICE_ROLE_KEY');
    this.bucket = cfg.get<string>('SUPABASE_BUCKET') || 'certificates';
    this.signedSeconds = Number(cfg.get('SIGNED_URL_SECONDS') || 300);
    this.localDir = path.resolve(process.cwd(), '.private-uploads');
    if (url && key) {
      this.supabase = createClient(url, key, { auth: { persistSession: false } });
    } else {
      this.logger.warn('Supabase Storage belum dikonfigurasi: memakai penyimpanan lokal (.private-uploads) untuk uji coba.');
    }
  }

  get driver() { return this.supabase ? 'supabase' : 'local'; }

  async upload(storagePath: string, buf: Buffer, mime: string) {
    if (this.supabase) {
      const { error } = await this.supabase.storage.from(this.bucket).upload(storagePath, buf, { contentType: mime, upsert: false });
      if (error) { this.logger.error(`Upload gagal: ${error.message}`); throw new InternalServerErrorException('Gagal menyimpan file'); }
      return;
    }
    const full = this.safeLocalPath(storagePath);
    await fs.mkdir(path.dirname(full), { recursive: true });
    await fs.writeFile(full, buf, { flag: 'wx' });
  }

  /** Supabase: signed URL berumur pendek. Lokal: Buffer untuk di-stream oleh controller. */
  async access(storagePath: string): Promise<{ url: string; expiresIn: number } | { buffer: Buffer }> {
    if (this.supabase) {
      const { data, error } = await this.supabase.storage.from(this.bucket).createSignedUrl(storagePath, this.signedSeconds);
      if (error || !data) throw new InternalServerErrorException('Gagal membuat tautan unduhan');
      return { url: data.signedUrl, expiresIn: this.signedSeconds };
    }
    return { buffer: await fs.readFile(this.safeLocalPath(storagePath)) };
  }

  async remove(storagePath: string) {
    try {
      if (this.supabase) await this.supabase.storage.from(this.bucket).remove([storagePath]);
      else await fs.unlink(this.safeLocalPath(storagePath));
    } catch { /* best effort */ }
  }

  private safeLocalPath(p: string) {
    const full = path.resolve(this.localDir, p);
    if (!full.startsWith(this.localDir + path.sep)) throw new BadRequestException('Path tidak valid');
    return full;
  }
}
