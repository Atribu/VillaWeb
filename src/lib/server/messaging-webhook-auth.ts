import "server-only";
import { createHash, timingSafeEqual } from "node:crypto";

const MIN_SECRET_LENGTH = 32;
const MAX_SECRET_LENGTH = 256;

export function hashMessagingWebhookSecret(secret: string) {
  if (secret.length < MIN_SECRET_LENGTH || secret.length > MAX_SECRET_LENGTH) {
    throw new Error("Webhook secret must be between 32 and 256 characters.");
  }
  return createHash("sha256").update(secret).digest("hex");
}

export function verifyMessagingWebhookSecret(supplied: string, expectedHash: string | null) {
  if (
    supplied.length < MIN_SECRET_LENGTH ||
    supplied.length > MAX_SECRET_LENGTH ||
    !expectedHash ||
    !/^[a-f0-9]{64}$/i.test(expectedHash)
  ) {
    return false;
  }
  const suppliedHash = Buffer.from(createHash("sha256").update(supplied).digest("hex"), "hex");
  const expected = Buffer.from(expectedHash, "hex");
  return suppliedHash.length === expected.length && timingSafeEqual(suppliedHash, expected);
}
