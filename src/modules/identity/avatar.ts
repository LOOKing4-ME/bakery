import { db } from "@/lib/db";
import { type UploadError, processUpload } from "@/lib/images/process";
import { imageStore } from "@/lib/images/store";
import { type Result, ok } from "@/lib/result";

// The profile photo: processed like every upload (re-encoded, size-capped, metadata stripped), kept in the public image
// store, and the photo it replaces is deleted.

export async function getAvatarKey(userId: string): Promise<string | null> {
  return (await db.user.findUnique({ where: { id: userId }, select: { avatarKey: true } }))?.avatarKey ?? null;
}

export async function setAvatar(userId: string, bytes: Uint8Array): Promise<Result<{ key: string }, UploadError>> {
  const processed = await processUpload(bytes);
  if (!processed.ok) return processed;
  const store = imageStore();
  const key = await store.put(processed.value.bytes);
  const previous = await getAvatarKey(userId);
  try {
    await db.user.update({ where: { id: userId }, data: { avatarKey: key } });
  } catch (e) {
    await store.delete(key); // no orphan file
    throw e;
  }
  if (previous) await store.delete(previous);
  return ok({ key });
}

export async function removeAvatar(userId: string): Promise<void> {
  const previous = await getAvatarKey(userId);
  if (!previous) return;
  await db.user.update({ where: { id: userId }, data: { avatarKey: null } });
  await imageStore().delete(previous);
}
