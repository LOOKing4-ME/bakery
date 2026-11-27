import { PageHeader } from "@/components/ui/page-header";
import { requireRole } from "@/modules/identity";
import { getPricingConfig } from "@/modules/storefront";
import { ActionForm } from "./action-form";

export const metadata = { title: "Custom тортын үнэ" };

const input = "min-h-11 rounded-2xl bg-field px-3 py-2 text-base";
const primary = "inline-flex min-h-11 items-center justify-center rounded-full bg-brand px-4 py-2 font-extrabold text-on-brand hover:bg-brand-deep";
const quiet = "min-h-11 min-w-11 rounded-full px-2 text-[15px] font-bold text-brand hover:bg-tint";
const danger = "min-h-11 min-w-11 rounded-full px-2 text-[15px] font-bold text-danger hover:bg-danger-soft";

function MoveButtons({ op, id, label }: { op: string; id: string; label: string }) {
  return (
    <>
      <ActionForm op={op} hidden={{ id, dir: "up" }}>
        <button type="submit" className={quiet} aria-label={`${label} дээш`}>
          ↑
        </button>
      </ActionForm>
      <ActionForm op={op} hidden={{ id, dir: "down" }}>
        <button type="submit" className={quiet} aria-label={`${label} доош`}>
          ↓
        </button>
      </ActionForm>
    </>
  );
}

export default async function PricingPage() {
  const user = await requireRole("baker");
  const config = await getPricingConfig(user.bakeryId!);

  return (
    <div>
      <PageHeader title="Custom тортын үнэ" back={{ href: "/dashboard/storefront", label: "Дэлгүүрийн хуудас руу буцах" }} />
      <p className="mb-5 mt-1 text-[15px] text-muted">
        Үйлчлүүлэгч хэмжээ, нэмэлтээ сонгоход систем суурь үнийг тооцно. Эцсийн үнийг та захиалга бүрт санал болгоно.
      </p>

      <section className="rounded-3xl bg-surface shadow-card p-4">
        <h2 className="text-lg font-extrabold">Захиалгын хугацаа</h2>
        <ActionForm op="setLeadDays" className="mt-3 flex flex-wrap items-center gap-2" label="Захиалгын хугацаа">
          <label htmlFor="days" className="text-sm text-muted">
            Хамгийн багадаа
          </label>
          <input id="days" name="days" type="number" min={0} max={60} defaultValue={config.minLeadDays} className={`${input} w-20`} />
          <span className="text-sm text-muted">хоногийн өмнө</span>
          <button type="submit" className={primary}>
            Хадгалах
          </button>
        </ActionForm>
      </section>

      <section className="mt-6 rounded-3xl bg-surface shadow-card p-4" aria-labelledby="sizes-title">
        <h2 id="sizes-title" className="text-lg font-extrabold">
          Хэмжээ ба суурь үнэ
        </h2>
        <p className="mt-1 text-sm text-muted">12 хүртэл хэмжээ. Жишээ нь «1 кг», «2 давхар 3 кг».</p>

        <ul className="mt-3 space-y-2">
          {config.sizes.map((s) => (
            <li key={s.id} data-testid="size-row" className="flex flex-wrap items-center gap-2 border-b border-line pb-3">
              <ActionForm op="updateSize" hidden={{ id: s.id }} className="flex basis-full flex-wrap items-center gap-2" label={`Хэмжээ ${s.name}`}>
                <input name="name" defaultValue={s.name} aria-label="Хэмжээний нэр" required maxLength={60} className={`${input} min-w-0 flex-1 basis-28`} />
                <input name="servings" type="number" min={1} defaultValue={s.servings ?? ""} aria-label="Хүний тоо" placeholder="хүн" className={`${input} w-20`} />
                <input name="price" type="number" min={0} step={1} defaultValue={s.basePrice} aria-label="Суурь үнэ" required className={`${input} w-28`} />
                <span className="text-sm text-muted">₮</span>
                <button type="submit" className={quiet}>
                  Хадгалах
                </button>
              </ActionForm>
              <MoveButtons op="moveSize" id={s.id} label={s.name} />
              <ActionForm op="deleteSize" hidden={{ id: s.id }}>
                <button type="submit" className={danger} aria-label={`${s.name} устгах`}>
                  Устгах
                </button>
              </ActionForm>
            </li>
          ))}
        </ul>

        <ActionForm op="addSize" className="mt-3 flex flex-wrap items-center gap-2" label="Хэмжээ нэмэх">
          <input name="name" placeholder="Нэр, ж: 2 кг" aria-label="Шинэ хэмжээний нэр" required maxLength={60} className={`${input} min-w-0 flex-1 basis-28`} />
          <input name="servings" type="number" min={1} placeholder="хүн" aria-label="Шинэ хэмжээний хүний тоо" className={`${input} w-20`} />
          <input name="price" type="number" min={0} step={1} placeholder="Үнэ" aria-label="Шинэ хэмжээний үнэ" required className={`${input} w-28`} />
          <button type="submit" className={primary}>
            Хэмжээ нэмэх
          </button>
        </ActionForm>
      </section>

      <section className="mt-6 rounded-3xl bg-surface shadow-card p-4" aria-labelledby="groups-title">
        <h2 id="groups-title" className="text-lg font-extrabold">
          Нэмэлтүүд
        </h2>
        <p className="mt-1 text-sm text-muted">Амт, дүүргэлт, чимэглэл гэх мэт бүлэг. Сонголт бүрт нэмэгдэх үнэ.</p>

        <div className="mt-3 space-y-4">
          {config.groups.map((g) => (
            <div key={g.id} data-testid="group-card" className="rounded-2xl border-2 border-line p-3">
              <div className="flex flex-wrap items-center gap-2">
                <ActionForm op="updateGroup" hidden={{ id: g.id }} className="flex basis-full flex-wrap items-center gap-2" label={`Бүлэг ${g.name}`}>
                  <input name="name" defaultValue={g.name} aria-label="Бүлгийн нэр" required maxLength={60} className={`${input} min-w-0 flex-1 basis-28 font-bold`} />
                  <label className="flex items-center gap-1.5 text-sm text-muted">
                    <input type="checkbox" name="multi" defaultChecked={g.multi} className="accent-brand" />
                    Олон сонголт
                  </label>
                  <button type="submit" className={quiet}>
                    Хадгалах
                  </button>
                </ActionForm>
                <MoveButtons op="moveGroup" id={g.id} label={g.name} />
                <ActionForm op="deleteGroup" hidden={{ id: g.id }}>
                  <button type="submit" className={danger} aria-label={`${g.name} бүлэг устгах`}>
                    Устгах
                  </button>
                </ActionForm>
              </div>

              <ul className="mt-2 space-y-2">
                {g.options.map((o) => (
                  <li key={o.id} data-testid="option-row" className="flex flex-wrap items-center gap-2">
                    <ActionForm op="updateOption" hidden={{ id: o.id }} className="flex basis-full flex-wrap items-center gap-2" label={`Сонголт ${o.name}`}>
                      <input name="name" defaultValue={o.name} aria-label="Сонголтын нэр" required maxLength={60} className={`${input} min-w-0 flex-1 basis-28`} />
                      <span className="text-sm text-muted">+</span>
                      <input name="price" type="number" min={0} step={1} defaultValue={o.extraPrice} aria-label="Нэмэлт үнэ" required className={`${input} w-24`} />
                      <span className="text-sm text-muted">₮</span>
                      <button type="submit" className={quiet}>
                        Хадгалах
                      </button>
                    </ActionForm>
                    <ActionForm op="deleteOption" hidden={{ id: o.id }}>
                      <button type="submit" className={danger} aria-label={`${o.name} устгах`}>
                        Устгах
                      </button>
                    </ActionForm>
                  </li>
                ))}
              </ul>

              <ActionForm op="addOption" hidden={{ groupId: g.id }} className="mt-2 flex flex-wrap items-center gap-2" label={`${g.name}-д сонголт нэмэх`}>
                <input name="name" placeholder="Сонголт" aria-label="Шинэ сонголтын нэр" required maxLength={60} className={`${input} min-w-0 flex-1 basis-28`} />
                <span className="text-sm text-muted">+</span>
                <input name="price" type="number" min={0} step={1} defaultValue={0} aria-label="Шинэ сонголтын үнэ" required className={`${input} w-24`} />
                <button type="submit" className={quiet}>
                  Сонголт нэмэх
                </button>
              </ActionForm>
            </div>
          ))}
        </div>

        <ActionForm op="addGroup" className="mt-4 flex flex-wrap items-center gap-2" label="Бүлэг нэмэх">
          <input name="name" placeholder="Бүлэг, ж: Амт" aria-label="Шинэ бүлгийн нэр" required maxLength={60} className={`${input} min-w-0 flex-1 basis-28`} />
          <label className="flex items-center gap-1.5 text-sm text-muted">
            <input type="checkbox" name="multi" className="accent-brand" />
            Олон сонголт
          </label>
          <button type="submit" className={primary}>
            Бүлэг нэмэх
          </button>
        </ActionForm>
      </section>
    </div>
  );
}
