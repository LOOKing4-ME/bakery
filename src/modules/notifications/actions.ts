"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/modules/identity";
import { markAllRead } from "./inbox";

/** "Бүгдийг уншсан" on /notifications. */
export async function markAllReadAction(): Promise<void> {
  const user = await requireUser();
  await markAllRead(user.id);
  revalidatePath("/", "layout"); // the bell's count is in the root layout
}
