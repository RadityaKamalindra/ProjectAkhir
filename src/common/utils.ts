import { createHash, createHmac, randomBytes } from 'crypto';

export const sha256 = (v: string | Buffer) => createHash('sha256').update(v).digest('hex');
export const hmac = (secret: string, v: string) => createHmac('sha256', secret).update(v).digest('hex');
export const randomToken = (bytes = 48) => randomBytes(bytes).toString('base64url');
/** Escape karakter wildcard LIKE agar input pencarian tidak berubah makna. */
export const escapeLike = (s: string) => s.replace(/[\\%_]/g, (c) => '\\' + c);
