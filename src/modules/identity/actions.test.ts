import { beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "@/lib/db";
import { memorySms } from "@/lib/sms";
import { resetDatabase } from "../../../test/db";
import { createUser } from "../../../test/factories";
import { cookieJar, form, redirectOf, resetNext } from "../../../test/next-mock";
import { lastSmsCode, wrongCode } from "../../../test/otp";

vi.mock("server-only", () => ({}));
vi.mock("next/headers", async () => (await import("../../../test/next-mock")).headersModule);
vi.mock("next/navigation", async () => (await import("../../../test/next-mock")).navigationModule);

const actions = await import("./actions");
const { SESSION_COOKIE } = await import("./session-cookie");
const { createSession } = await import("./session");
const { setSessionCookie } = await import("./session-cookie");

let ipCounter = 0;
beforeEach(async () => {
  await resetDatabase();
  memorySms.clear();
  ipCounter += 1;
  resetNext({ "x-forwarded-for": `198.51.100.${ipCounter % 250}` });
});

async function signInAs(userId: string) {
  const { token, expiresAt } = await createSession(userId);
  await setSessionCookie(token, expiresAt);
  return token;
}

describe("registerAction", () => {
  const details = { intent: "details", name: "Болд", phone: "8811 2233", password: "password123", email: "" };

  it("goes details → code → signed in and redirected", async () => {
    const step1 = await actions.registerAction({ step: "details" }, form(details));
    expect(step1).toMatchObject({ step: "code", phone: "+97688112233" });

    const wrong = await actions.registerAction(step1, form({ intent: "verify", phone: step1.phone!, code: wrongCode(lastSmsCode()) }));
    expect(wrong).toMatchObject({ step: "code", error: expect.stringContaining("Код буруу") });

    const url = await redirectOf(() =>
      actions.registerAction(step1, form({ intent: "verify", phone: step1.phone!, code: lastSmsCode(), next: "/dashboard" })),
    );
    expect(url).toBe("/dashboard");
    expect(cookieJar.has(SESSION_COOKIE)).toBe(true);
    expect(await db.user.count()).toBe(1);
  });

  it("keeps typed values (not the password) on a details error", async () => {
    const r = await actions.registerAction({ step: "details" }, form({ ...details, phone: "12" }));
    expect(r).toEqual({
      step: "details",
      values: { name: "Болд", phone: "12", email: "" },
      error: expect.stringContaining("Утасны дугаар буруу"),
    });
  });

  it("resends, refuses too-quick resends, and restarts when nothing is pending", async () => {
    const step1 = await actions.registerAction({ step: "details" }, form(details));
    const tooSoon = await actions.registerAction(step1, form({ intent: "resend", phone: step1.phone! }));
    expect(tooSoon.error).toContain("1 минутын дараа");

    await db.cooldown.deleteMany();
    const resent = await actions.registerAction(step1, form({ intent: "resend", phone: step1.phone! }));
    expect(resent).toMatchObject({ step: "code", notice: "Шинэ код илгээлээ." });

    await db.otpChallenge.deleteMany();
    const gone = await actions.registerAction(step1, form({ intent: "resend", phone: step1.phone! }));
    expect(gone).toMatchObject({ step: "details", error: expect.stringContaining("дахин оруулна") });
  });

  it("sends the user back to details when the phone was taken meanwhile", async () => {
    const step1 = await actions.registerAction({ step: "details" }, form(details));
    const code = lastSmsCode();
    await createUser({ phone: "+97688112233" });
    const r = await actions.registerAction(step1, form({ intent: "verify", phone: step1.phone!, code }));
    expect(r).toMatchObject({ step: "details", error: expect.stringContaining("аль хэдийн") });
  });
});

describe("loginAction and logoutAction", () => {
  it("logs in, replaces an existing session, and honours a safe next path", async () => {
    const { user, password } = await createUser({ phone: "+97688112233" });
    const old = await signInAs(user.id);
    const url = await redirectOf(() =>
      actions.loginAction({}, form({ identifier: "88112233", password, next: "/dashboard" })),
    );
    expect(url).toBe("/dashboard");
    expect(cookieJar.get(SESSION_COOKIE)!.value).not.toBe(old);
    expect(await db.session.count()).toBe(1); // the previous session was ended
  });

  it("takes an admin to the admin dashboard, unless an admin page asked for the sign-in", async () => {
    const { user, password } = await createUser({ phone: "+97688112233" });
    await db.user.update({ where: { id: user.id }, data: { isAdmin: true } });
    expect(await redirectOf(() => actions.loginAction({}, form({ identifier: "88112233", password })))).toBe("/admin");
    expect(await redirectOf(() => actions.loginAction({}, form({ identifier: "88112233", password, next: "/profile" })))).toBe("/admin");
    expect(await redirectOf(() => actions.loginAction({}, form({ identifier: "88112233", password, next: "/admin/featured" })))).toBe("/admin/featured");
  });

  it("ignores an external next path", async () => {
    const { password } = await createUser({ phone: "+97688112233" });
    expect(await redirectOf(() => actions.loginAction({}, form({ identifier: "88112233", password, next: "//evil" })))).toBe("/");
  });

  it("returns a uniform error and keeps the identifier", async () => {
    await createUser({ phone: "+97688112233" });
    expect(await actions.loginAction({}, form({ identifier: "88112233", password: "nope-nope" }))).toEqual({
      identifier: "88112233",
      error: "Утас/имэйл эсвэл нууц үг буруу байна.",
    });
    expect((await actions.loginAction({}, form({ identifier: "", password: "" }))).error).toContain("буруу");
  });

  it("logout ends the session and clears the cookie", async () => {
    const { user } = await createUser();
    await signInAs(user.id);
    expect(await redirectOf(() => actions.logoutAction())).toBe("/");
    expect(cookieJar.has(SESSION_COOKIE)).toBe(false);
    expect(await db.session.count()).toBe(0);
  });
});

describe("forgotPasswordAction", () => {
  it("sends a code, then resets and clears the session cookie", async () => {
    const { user } = await createUser({ phone: "+97688112233" });
    await signInAs(user.id);
    const sent = await actions.forgotPasswordAction({ step: "phone" }, form({ intent: "send", phone: "88112233" }));
    expect(sent).toMatchObject({ step: "code", phone: "+97688112233" });

    const weak = await actions.forgotPasswordAction(sent, form({ intent: "reset", phone: sent.phone!, code: lastSmsCode(), password: "x" }));
    expect(weak.error).toContain("8-128");

    const url = await redirectOf(() =>
      actions.forgotPasswordAction(sent, form({ intent: "reset", phone: sent.phone!, code: lastSmsCode(), password: "new-password-1" })),
    );
    expect(url).toBe("/login?reset=1");
    expect(cookieJar.has(SESSION_COOKIE)).toBe(false);
  });

  it("shows errors in place", async () => {
    const bad = await actions.forgotPasswordAction({ step: "phone" }, form({ intent: "send", phone: "1" }));
    expect(bad).toMatchObject({ step: "phone", error: expect.stringContaining("Утасны дугаар буруу") });
    const wrong = await actions.forgotPasswordAction(
      { step: "code", phone: "+97688112233" },
      form({ intent: "reset", phone: "+97688112233", code: "123456", password: "new-password-1" }),
    );
    expect(wrong).toMatchObject({ step: "code", error: expect.stringContaining("Код буруу") });
  });
});

describe("bakery actions", () => {
  const profile = {
    address: "БЗД, 26-р хороо",
    legalType: "individual",
    registerNo: "УБ12345678",
    bank: "khan",
    accountNumber: "5012345678",
    accountHolder: "Бат Болд",
  };

  it("opens a bakery, refuses a second one, then saves the profile", async () => {
    const { user } = await createUser();
    await signInAs(user.id);

    const bad = await actions.openBakeryAction({}, form({ name: "Сайхан", slug: "admin", phone: "99112233", delivers: "no", customCakes: "no" }));
    for (const delivers of ["", "maybe"]) {
      const unanswered = await actions.openBakeryAction({}, form({ name: "Сайхан", slug: "my-shop", phone: "99112233", delivers }));
      expect(unanswered).toMatchObject({ values: { slug: "my-shop" }, error: "Хүргэлттэй эсэхээ сонгоно уу." });
    }
    expect(await actions.openBakeryAction({}, form({ name: "Сайхан", slug: "my-shop", phone: "99112233", delivers: "no" }))).toMatchObject({
      error: "Захиалгат торт хийдэг эсэхээ сонгоно уу.",
    });
    expect(bad).toMatchObject({ values: { slug: "admin" }, error: expect.stringContaining("ашиглах боломжгүй") });

    expect(await redirectOf(() => actions.openBakeryAction({}, form({ name: "Сайхан", slug: "my-shop", phone: "99112233", delivers: "yes", customCakes: "yes" })))).toBe(
      "/dashboard",
    );
    expect(await redirectOf(() => actions.openBakeryAction({}, form({ name: "Дахин", slug: "other", phone: "99112233", delivers: "no", customCakes: "no" })))).toBe(
      "/dashboard",
    );
    expect(await db.bakery.count()).toBe(1);
    // "Delivers" is only remembered: nothing is offered until a fee and districts are set.
    expect(await db.storefrontProfile.findFirstOrThrow()).toMatchObject({ deliveryWanted: true, deliveryEnabled: false, deliveryDistricts: [], customCakes: true });

    const invalid = await actions.saveProfileAction({}, form({ ...profile, registerNo: "1234567" }));
    expect(invalid).toMatchObject({ error: expect.stringContaining("Регистрийн дугаар"), values: { bank: "khan" } });
    expect(JSON.stringify(invalid)).not.toContain("5012345678");

    expect(await redirectOf(() => actions.saveProfileAction({}, form(profile)))).toBe("/dashboard?saved=1");
    expect((await db.bakery.findFirstOrThrow()).status).toBe("pending");
  });

  it("requires sign-in", async () => {
    expect(await redirectOf(() => actions.openBakeryAction({}, form({ name: "x", slug: "abc", phone: "99112233" })))).toMatch(
      /^\/login/,
    );
  });
});
