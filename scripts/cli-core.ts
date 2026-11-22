// Admin CLI (fallback next to the bakery-admin web UI). Imports identity internals directly:
// the module's index also exports server-only code that cannot load outside Next.
import { setAdmin } from "@/modules/identity/admin-seed";
import { approveBakery, type BakeryReview, reviewBakery } from "@/modules/identity/approve";
import { BANKS, type BankCode } from "@/modules/identity/legal";
import { notifyBakeryOpened } from "@/modules/notifications/notify";

export type CliIO = {
  print: (line: string) => void;
  confirm: (question: string) => Promise<boolean>;
};

const USAGE = [
  "Хэрэглээ:",
  "  pnpm cli bakery:review <slug>            Бэйкерийн мэдээллийг харах",
  "  pnpm cli bakery:approve <slug> [--yes]   Шалгаад батлах (данс баталгаажна)",
  "  pnpm cli admin:add <имэйл|утас>          Бүртгэлтэй хэрэглэгчийг админ болгох",
  "  pnpm cli admin:remove <имэйл|утас>       Админ эрхийг хасах (сүүлийн админыг хасахгүй)",
].join("\n");

const ADMIN_MESSAGES = {
  INVALID_INPUT: "Имэйл эсвэл Монгол утасны дугаар оруулна уу.",
  NOT_FOUND: "Ийм имэйл/утастай бүртгэл олдсонгүй. Эхлээд вэбээр бүртгүүлсэн байх ёстой.",
  LAST_ADMIN: "Энэ бол сүүлийн админ тул хасах боломжгүй. Эхлээд өөр админ нэмнэ үү.",
} as const;

async function runAdminCommand(command: "admin:add" | "admin:remove", identifier: string, io: CliIO) {
  const grant = command === "admin:add";
  const r = await setAdmin(identifier, grant);
  if (!r.ok) {
    io.print(ADMIN_MESSAGES[r.error]);
    return 1;
  }
  if (!r.value.changed) io.print(`${r.value.name}: ${grant ? "аль хэдийн админ байна" : "админ биш байна"}.`);
  else io.print(`${r.value.name}: ${grant ? "админ боллоо" : "админ эрх хасагдлаа"}.`);
  return 0;
}

const LEGAL: Record<string, string> = { individual: "Хувь хүн", llc: "ХХК" };
const STATUS: Record<string, string> = {
  draft: "Ноорог",
  pending: "Шалгагдаж байна",
  approved: "Нээлттэй",
  suspended: "Түр хаагдсан",
};

function printReview(r: BakeryReview, io: CliIO) {
  const rows: [string, string | null][] = [
    ["Бэйкери", `${r.name} (/b/${r.slug})`],
    ["Төлөв", STATUS[r.status] ?? r.status],
    ["Эзний утас", r.ownerPhone],
    ["Хаяг", r.address],
    ["Хэлбэр", r.legalType ? LEGAL[r.legalType] : null],
    ["Регистр", r.registerNo],
    ["Банк", r.bank ? BANKS[r.bank as BankCode] : null],
    ["Данс", r.accountMasked],
    ["Эзэмшигч", r.accountHolder],
    ["Данс шалгасан", r.bankVerified ? "Тийм" : "Үгүй"],
  ];
  for (const [label, value] of rows) io.print(`  ${label.padEnd(14)} ${value ?? "—"}`);
}

const MESSAGES = {
  NOT_FOUND: "Ийм хаягтай бэйкери олдсонгүй.",
  INCOMPLETE: "Профайл бүрэн бөглөгдөөгүй тул батлах боломжгүй.",
  SUSPENDED: "Бэйкери түр хаагдсан байна. Батлахаас өмнө шалтгааныг шийднэ үү.",
  ALREADY_APPROVED: "Бэйкери аль хэдийн батлагдсан, данс баталгаажсан байна.",
  CHANGED_SINCE_REVIEW: "Таныг харах хооронд эзэн мэдээллээ өөрчилсөн байна. Дахин ажиллуулж шалгана уу.",
} as const;

/** Runs one admin command. Returns the process exit code. */
export async function runCli(args: string[], io: CliIO): Promise<number> {
  const [command, slug, ...flags] = args;
  if ((command === "admin:add" || command === "admin:remove") && slug) return runAdminCommand(command, slug, io);
  if (!command || !slug || !["bakery:review", "bakery:approve"].includes(command)) {
    io.print(USAGE);
    return 2;
  }

  const review = await reviewBakery(slug);
  if (!review.ok) {
    io.print(MESSAGES[review.error]);
    return 1;
  }
  printReview(review.value, io);
  if (command === "bakery:review") return 0;

  io.print("");
  io.print("Батлахаас өмнө: данс эзэмшигчийн нэр регистртэй (хувь хүн эсвэл компани) таарч байгааг шалгана уу.");
  const yes = flags.includes("--yes") || (await io.confirm("Батлах уу? [y/N] "));
  if (!yes) {
    io.print("Цуцаллаа.");
    return 1;
  }

  const result = await approveBakery(slug, review.value.reviewedVersion);
  if (!result.ok) {
    io.print(MESSAGES[result.error]);
    return 1;
  }
  io.print("Батлагдлаа: дэлгүүр нээлттэй, данс баталгаажсан.");
  if (result.value.opened && (await notifyBakeryOpened(result.value.bakeryId))) io.print("Эзэнд мэдэгдэл илгээлээ.");
  return 0;
}
