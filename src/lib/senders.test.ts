import { describe, expect, it } from "vitest";
import { emailSender, memoryEmail } from "./email";
import { memorySms, smsSender } from "./sms";

describe("senders", () => {
  it("use in-memory drivers under test", async () => {
    await smsSender().send("+97688112233", "code 123456");
    await emailSender().send({ to: "a@b.mn", subject: "s", text: "t" });
    expect(memorySms.sent).toEqual([{ to: "+97688112233", text: "code 123456" }]);
    expect(memoryEmail.sent[0].to).toBe("a@b.mn");
    memorySms.clear();
    memoryEmail.clear();
    expect(memorySms.sent).toHaveLength(0);
  });
});
