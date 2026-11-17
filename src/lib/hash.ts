import { hash, verify } from "@node-rs/argon2";

// @node-rs/argon2 defaults to Argon2id. Parameters follow OWASP's minimum (19 MiB, 2 passes).
const OPTIONS = { memoryCost: 19_456, timeCost: 2, parallelism: 1 } as const;

/** Hash a password or one-time code with Argon2id. */
export function hashSecret(secret: string): Promise<string> {
  return hash(secret, OPTIONS);
}

/** Constant-time check of a secret against an Argon2 hash. Malformed hashes return false. */
export async function verifySecret(storedHash: string, secret: string): Promise<boolean> {
  try {
    return await verify(storedHash, secret);
  } catch {
    return false;
  }
}
