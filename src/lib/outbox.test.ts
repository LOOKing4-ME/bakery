import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { FileEmailSender } from "./email";
import { FileSmsSender } from "./sms";

describe("file outbox senders", () => {
  it("append JSON lines per kind", async () => {
    const dir = await mkdtemp(path.join(tmpdir(), "outbox-"));
    try {
      await new FileSmsSender(dir).send("+97688112233", "code 123456");
      await new FileEmailSender(dir).send({ to: "a@b.mn", subject: "s", text: "t" });
      await new FileEmailSender(dir).send({ to: "c@d.mn", subject: "s2", text: "t2" });
      const sms = (await readFile(path.join(dir, "sms.jsonl"), "utf8")).trim().split("\n").map((l) => JSON.parse(l));
      const email = (await readFile(path.join(dir, "email.jsonl"), "utf8")).trim().split("\n").map((l) => JSON.parse(l));
      expect(sms).toEqual([expect.objectContaining({ to: "+97688112233", text: "code 123456" })]);
      expect(email.map((e) => e.to)).toEqual(["a@b.mn", "c@d.mn"]);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});
