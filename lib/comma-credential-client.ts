"use client";

const STORAGE_KEY = "nav-sender.comma-credential-key.v1";

export type EncryptedCommaCredential = {
  encryptedJwt: string;
  iv: string;
};

function bytesToBase64(bytes: Uint8Array) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

function base64ToBytes(value: string) {
  let binary: string;
  try {
    binary = atob(value);
  } catch {
    throw new Error("Your local Comma encryption key is invalid. Re-enter your JWT in Settings.");
  }
  const bytes = Uint8Array.from(binary, (character) => character.charCodeAt(0));
  if (bytes.length !== 32 || bytesToBase64(bytes) !== value) {
    throw new Error("Your local Comma encryption key is invalid. Re-enter your JWT in Settings.");
  }
  return bytes;
}

export function validateCommaCredentialKey(key: string) {
  base64ToBytes(key);
}

export function getStoredCommaCredentialKey() {
  const key = window.localStorage.getItem(STORAGE_KEY);
  if (!key) return null;
  base64ToBytes(key);
  return key;
}

export function storeCommaCredentialKey(key: string) {
  validateCommaCredentialKey(key);
  window.localStorage.setItem(STORAGE_KEY, key);
}

export function clearStoredCommaCredentialKey() {
  window.localStorage.removeItem(STORAGE_KEY);
}

export function getOrCreateCommaCredentialKey() {
  const existingKey = getStoredCommaCredentialKey();
  if (existingKey) return existingKey;

  const key = bytesToBase64(crypto.getRandomValues(new Uint8Array(32)));
  window.localStorage.setItem(STORAGE_KEY, key);
  return key;
}

export async function encryptCommaJwt(
  jwt: string,
  key: string
): Promise<EncryptedCommaCredential> {
  const importedKey = await crypto.subtle.importKey(
    "raw",
    base64ToBytes(key),
    "AES-GCM",
    false,
    ["encrypt"]
  );
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encrypted = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv, tagLength: 128 },
    importedKey,
    new TextEncoder().encode(jwt)
  );

  return {
    encryptedJwt: bytesToBase64(new Uint8Array(encrypted)),
    iv: bytesToBase64(iv),
  };
}
