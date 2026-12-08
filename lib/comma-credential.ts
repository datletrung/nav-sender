import { createDecipheriv } from "node:crypto";

function decodeBase64(value: string, expectedLength?: number) {
  const decoded = Buffer.from(value, "base64");
  if (
    decoded.toString("base64") !== value ||
    (expectedLength !== undefined && decoded.length !== expectedLength)
  ) {
    throw new Error("Invalid encrypted Comma credential.");
  }
  return decoded;
}

export function decryptCommaJwt(
  encryptedJwt: string,
  iv: string,
  key: string
) {
  const keyBytes = decodeBase64(key, 32);
  const ivBytes = decodeBase64(iv, 12);
  const encryptedBytes = decodeBase64(encryptedJwt);
  if (encryptedBytes.length <= 16) {
    throw new Error("Invalid encrypted Comma credential.");
  }

  try {
    const decipher = createDecipheriv("aes-256-gcm", keyBytes, ivBytes);
    decipher.setAuthTag(encryptedBytes.subarray(-16));
    const plaintext = Buffer.concat([
      decipher.update(encryptedBytes.subarray(0, -16)),
      decipher.final(),
    ]).toString("utf8");
    if (!plaintext.trim()) throw new Error();
    return plaintext.trim();
  } catch {
    throw new Error("Could not unlock the Comma credential on this browser.");
  }
}
