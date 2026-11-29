import sharp from "sharp";
import { beforeEach, describe, expect, it } from "vitest";
import { imageStore } from "@/lib/images/store";
import { resetDatabase } from "../../../test/db";
import { createUser } from "../../../test/factories";
import { getAvatarKey, removeAvatar, setAvatar } from "./avatar";

const png = (background: string) => sharp({ create: { width: 64, height: 64, channels: 3, background } }).png().toBuffer();

describe("profile photo", () => {
  beforeEach(resetDatabase);

  it("stores a photo, deletes the one it replaces, and can be removed", async () => {
    const { user } = await createUser();
    const first = await setAvatar(user.id, await png("#e9c46a"));
    if (!first.ok) throw new Error(first.error);
    expect(await getAvatarKey(user.id)).toBe(first.value.key);
    expect(await imageStore().read(first.value.key)).not.toBeNull();

    const second = await setAvatar(user.id, await png("#264653"));
    if (!second.ok) throw new Error(second.error);
    expect(await imageStore().read(first.value.key)).toBeNull();

    await removeAvatar(user.id);
    expect(await getAvatarKey(user.id)).toBeNull();
    expect(await imageStore().read(second.value.key)).toBeNull();
  });

  it("refuses what is not an image and keeps the old photo", async () => {
    const { user } = await createUser();
    const ok = await setAvatar(user.id, await png("#e9c46a"));
    expect(await setAvatar(user.id, new TextEncoder().encode("not an image"))).toEqual({ ok: false, error: "NOT_AN_IMAGE" });
    expect(await getAvatarKey(user.id)).toBe(ok.ok ? ok.value.key : "");
  });
});
