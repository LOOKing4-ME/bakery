import { db } from "@/lib/db";
import { smsSender } from "@/lib/sms";

// Text messages to a bakery owner about admin decisions. Called after the decision is committed;
// a failed SMS is logged and never undoes the decision.

async function ownerContact(bakeryId: string) {
  const b = await db.bakery.findUnique({
    where: { id: bakeryId },
    select: { name: true, owner: { select: { phone: true } } },
  });
  return b?.owner.phone ? { phone: b.owner.phone, name: b.name } : null;
}

async function send(bakeryId: string, text: (name: string) => string): Promise<boolean> {
  const contact = await ownerContact(bakeryId);
  if (!contact) return false; // e.g. an owner without a phone (seeded accounts)
  try {
    await smsSender().send(contact.phone, text(contact.name));
    return true;
  } catch (e) {
    console.error("[notices] SMS failed", { bakeryId, error: e instanceof Error ? e.message : String(e) });
    return false;
  }
}

export const notifyBakeryOpened = (bakeryId: string) =>
  send(bakeryId, (name) => `Таны "${name}" дэлгүүр нээгдлээ. Үйлчлүүлэгчид одоо таны хуудсыг харах боломжтой.`);

export const notifyBakerySuspended = (bakeryId: string, reason: string) =>
  send(bakeryId, (name) => `Таны "${name}" дэлгүүр түр хаагдлаа. Шалтгаан: ${reason}`);
