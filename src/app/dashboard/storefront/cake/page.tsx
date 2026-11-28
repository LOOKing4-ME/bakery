import Link from "next/link";
import { CATALOG, KIND_LABEL, type Kind, OWN_PREFIX, SIZES, labelOf, listChoices, missingFor } from "@/modules/cake-builder";
import { getOwnedBakery, requireRole } from "@/modules/identity";
import { getStorefrontProfile } from "@/modules/storefront";
import { type FormRow, KindForm } from "./kind-form";
import { CustomCakesForm, LeadDaysForm, OwnFlavorForm } from "./small-forms";

export const metadata = { title: "Торт, сонголт, үнэ" };

const KINDS: Kind[] = ["shape", "size", "tier", "flavor", "color", "decoration", "writing"];
const TITLE: Record<Kind, string> = {
  shape: "Хэлбэр",
  size: "Хэмжээ ба суурь үнэ",
  tier: "Давхрын үнэ",
  flavor: "Амт",
  color: "Өнгө",
  decoration: "Чимэглэл",
  writing: "Бичиг",
};

type Props = { searchParams: Promise<{ kind?: string }> };

/** The тогооч ticks what they make from the app's catalog and sets prices (SPEC-cake-builder.md, canvas "15"). */
export default async function CakeSetupPage({ searchParams }: Props) {
  const user = await requireRole("baker");
  const raw = (await searchParams).kind ?? "shape";
  const kind: Kind = (KINDS as string[]).includes(raw) ? (raw as Kind) : "shape";
  const [rows, profile, bakery] = await Promise.all([listChoices(user.bakeryId!), getStorefrontProfile(user.bakeryId!), getOwnedBakery(user.id)]);
  const missing = missingFor(rows);
  const count = (k: Kind) => rows.filter((r) => r.kind === k && r.active).length;

  const saved = new Map(rows.filter((r) => r.kind === kind).map((r) => [r.key, r]));
  const keys = [...Object.keys(CATALOG[kind]), ...rows.filter((r) => r.kind === kind && r.key.startsWith(OWN_PREFIX)).map((r) => r.key)];
  const formRows: FormRow[] = keys.map((key) => {
    const r = saved.get(key);
    const size = kind === "size" ? SIZES[key as keyof typeof SIZES] : undefined;
    return {
      key,
      label: labelOf({ kind, key, name: r?.name ?? null }),
      hint: size ? `${size.serves} хүн` : key.startsWith(OWN_PREFIX) ? "Таны амт" : undefined,
      on: r?.active ?? false,
      price: r?.price ?? 0,
      minGrams: r?.minGrams ?? null,
    };
  });

  return (
    <div className="flex flex-col gap-6 px-2 pt-4">
      <Link href="/dashboard" data-back="" aria-label="Самбар руу буцах" className="flex size-11 items-center justify-center rounded-full border border-line bg-field">
        <svg aria-hidden viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M15 5l-7 7 7 7" />
        </svg>
      </Link>
      <div className="flex flex-col gap-2">
        <h1 className="text-[28px] font-extrabold leading-tight tracking-tight">{TITLE[kind]}</h1>
        <p className="text-sm text-muted">Тэмдэглэсэн нь л захиалагчид харагдана.{kind === "size" && " Хэмжээ бүрт суурь үнэ заавал."}</p>
      </div>

      <CustomCakesForm on={profile.customCakes} />

      {!profile.customCakes ? (
        <p className="rounded-2xl bg-warn-soft px-4 py-3 text-sm text-warn" data-testid="cake-missing">
          «Өөрийн торт бүтээх» захиалагчид харагдахгүй: захиалгат торт түр зогссон.
        </p>
      ) : missing.length > 0 ? (
        <p className="rounded-2xl bg-warn-soft px-4 py-3 text-sm text-warn" data-testid="cake-missing">
          «Өөрийн торт бүтээх» захиалагчид хараахан гарахгүй. Дутуу: {missing.map((k) => KIND_LABEL[k]).join(", ")}.
        </p>
      ) : (
        <p className="rounded-2xl bg-success-soft px-4 py-3 text-sm text-success" data-testid="cake-ready">
          Бэлэн: захиалагчид «Өөрийн торт бүтээх» харагдаж байна.
        </p>
      )}

      <nav aria-label="Ангилал" className="-mx-6 flex gap-1 overflow-x-auto px-6 [scrollbar-width:none]">
        <div className="flex gap-1 rounded-2xl bg-tint p-1">
          {KINDS.map((k) => (
            <Link
              key={k}
              href={`/dashboard/storefront/cake?kind=${k}`}
              aria-current={k === kind ? "page" : undefined}
              className={`flex h-11 shrink-0 items-center whitespace-nowrap rounded-xl px-3.5 text-sm ${k === kind ? "bg-surface font-bold shadow-[0_1px_4px_rgb(0_0_0/0.22)]" : "font-semibold"}`}
            >
              {KIND_LABEL[k]} · {count(k)}
            </Link>
          ))}
        </div>
      </nav>

      {kind === "flavor" && <OwnFlavorForm />}
      {kind === "size" && <LeadDaysForm days={profile.minLeadDays} />}

      <KindForm
        key={kind}
        kind={kind}
        rows={formRows}
        tiers={kind === "tier"}
        priceLabel={kind === "size" ? "суурь үнэ" : "нэмэлт үнэ"}
        preview={bakery ? `/b/${bakery.slug}/cake` : "/dashboard"}
      />
    </div>
  );
}
