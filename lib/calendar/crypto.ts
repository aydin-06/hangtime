import "server-only";
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

// Calendar links are bearer secrets (anyone holding one can read the whole
// calendar), so they're encrypted with AES-256-GCM before they reach the
// database. The key lives only in the server environment.

const b64 = (b: Buffer) => b.toString("base64url");

function key(): Buffer {
  const k = Buffer.from(process.env.CALENDAR_ENCRYPTION_KEY ?? "", "base64");
  if (k.length !== 32) throw new Error("CALENDAR_ENCRYPTION_KEY must be 32 bytes, base64 encoded.");
  return k;
}

export function encryptSecret(plain: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(), iv);
  const ct = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return ["v1", b64(iv), b64(cipher.getAuthTag()), b64(ct)].join(".");
}

export function decryptSecret(token: string): string {
  const [v, iv, tag, ct] = token.split(".");
  if (v !== "v1" || !iv || !tag || !ct) throw new Error("Unrecognised secret format.");
  const decipher = createDecipheriv("aes-256-gcm", key(), Buffer.from(iv, "base64url"));
  decipher.setAuthTag(Buffer.from(tag, "base64url"));
  return Buffer.concat([decipher.update(Buffer.from(ct, "base64url")), decipher.final()]).toString("utf8");
}
