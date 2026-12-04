import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

const VERSION = "v1";

function keyFrom(base64: string): Buffer {
  const key = Buffer.from(base64, "base64");
  if (key.length !== 32) throw new Error("Kunci sidik wajah harus 32 byte.");
  return key;
}

export function sealTemplate(embedding: Float32Array, keyBase64: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", keyFrom(keyBase64), iv);
  const plain = Buffer.from(embedding.buffer, embedding.byteOffset, embedding.byteLength);
  const sealed = Buffer.concat([cipher.update(plain), cipher.final()]);
  return [VERSION, iv, cipher.getAuthTag(), sealed]
    .map((part) => (typeof part === "string" ? part : part.toString("base64")))
    .join(".");
}

export function openTemplate(sealed: string, keyBase64: string): Float32Array {
  const [version, iv, tag, data] = sealed.split(".");
  if (version !== VERSION || !iv || !tag || !data)
    throw new Error("Format sidik wajah tidak dikenal.");
  const decipher = createDecipheriv("aes-256-gcm", keyFrom(keyBase64), Buffer.from(iv, "base64"));
  decipher.setAuthTag(Buffer.from(tag, "base64"));
  const plain = Buffer.concat([decipher.update(Buffer.from(data, "base64")), decipher.final()]);
  const copy = new ArrayBuffer(plain.byteLength);
  new Uint8Array(copy).set(plain);
  return new Float32Array(copy);
}
