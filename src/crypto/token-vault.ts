import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { config, validateCryptoConfig } from '../config/index.js';

export interface TokenVault { encrypt(plaintext: string): string; decrypt(ciphertext: string): string; }
export class LocalAesGcmTokenVault implements TokenVault {
  private key(): Buffer { validateCryptoConfig(); return Buffer.from(config.tokenEncryptionKey, 'base64'); }
  encrypt(plaintext: string): string {
    const iv = randomBytes(12); const cipher = createCipheriv('aes-256-gcm', this.key(), iv);
    const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
    return ['v1', iv.toString('base64url'), cipher.getAuthTag().toString('base64url'), encrypted.toString('base64url')].join('.');
  }
  decrypt(ciphertext: string): string {
    const [version, iv, tag, body] = ciphertext.split('.');
    if (version !== 'v1' || !iv || !tag || !body) throw new Error('Invalid encrypted token format');
    const decipher = createDecipheriv('aes-256-gcm', this.key(), Buffer.from(iv, 'base64url'));
    decipher.setAuthTag(Buffer.from(tag, 'base64url'));
    return Buffer.concat([decipher.update(Buffer.from(body, 'base64url')), decipher.final()]).toString('utf8');
  }
}
