import Link from "next/link";
import { requireRole } from "@/modules/identity";
import { getPricingConfig } from "@/modules/storefront";
import { ActionForm } from "./action-form";

export const metadata = { title: "Custom тортын үнэ" };

const input =
  "rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-sm outline-none focus:border-amber-600 focus:ring-2 focus:ring-amber-200";
const primary = "rounded-lg bg-amber-700 px-3 py-1.5 text-sm font-medium text-white hover:bg-amber-800";
const quiet = "rounded-lg px-2 py-1.5 text-sm text-stone-600 hover:bg-stone-100";
const danger = "rounded-lg px-2 py-1.5 text-sm text-stone-500 hover:bg-red-50 hover:text-red-700";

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
    <div className="mx-auto max-w-2xl">
      <Link href="/dashboard/storefront" className="text-sm text-stone-500 hover:text-stone-800">
        ← Дэлгүүрийн хуудас
      </Link>
      <h1 className="mt-4 text-2xl font-semibold">Custom тортын үнэ</h1>
      <p className="mt-2 mb-6 text-stone-600">
        Үйлчлүүлэгч хэмжээ, нэмэлтээ сонгоход систем суурь үнийг тооцно. Эцсийн үнийг та захиалга бүрт санал болгоно.
      </p>

      <section className="rounded-lg border border-stone-200 bg-white p-4">
        <h2 className="font-semibold">Захиалгын хугацаа</h2>
        <ActionForm op="setLeadDays" className="mt-3 flex flex-wrap items-center gap-2" label="Захиалгын хугацаа">
          <label htmlFor="days" className="text-sm text-stone-600">
            Хамгийн багадаа
          </label>
          <input id="days" name="days" type="number" min={0} max={60} defaultValue={config.minLeadDays} className={`${input} w-20`} />
          <span className="text-sm text-stone-600">хоногийн өмнө</span>
          <button type="submit" className={primary}>
            Хадгалах
          </button>
        </ActionForm>
      </section>

      <section className="mt-6 rounded-lg border border-stone-200 bg-white p-4" aria-labelledby="sizes-title">
        <h2 id="sizes-title" className="font-semibold">
          Хэмжээ ба суурь үнэ
        </h2>
        <p className="mt-1 text-sm text-stone-600">12 хүртэл хэмжээ. Жишээ нь «1 кг», «2 давхар 3 кг».</p>

        <ul className="mt-3 space-y-2">
          {config.sizes.map((s) => (
            <li key={s.id} data-testid="size-row" className="flex flex-wrap items-center gap-2 border-b border-stone-100 pb-2">
              <ActionForm op="updateSize" hidden={{ id: s.id }} className="flex flex-1 flex-wrap items-center gap-2" label={`Хэмжээ ${s.name}`}>
                <input name="name" defaultValue={s.name} aria-label="Хэмжээний нэр" required maxLength={60} className={`${input} w-32`} />
                <input name="servings" type="number" min={1} defaultValue={s.servings ?? ""} aria-label="Хүний тоо" placeholder="хүн" className={`${input} w-20`} />
                <input name="price" type="number" min={0} step={1} defaultValue={s.basePrice} aria-label="Суурь үнэ" required className={`${input} w-28`} />
                <span className="text-sm text-stone-500">₮</span>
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
          <input name="name" placeholder="Нэр, ж: 2 кг" aria-label="Шинэ хэмжээний нэр" required maxLength={60} className={`${input} w-32`} />
          <input name="servings" type="number" min={1} placeholder="хүн" aria-label="Шинэ хэмжээний хүний тоо" className={`${input} w-20`} />
          <input name="price" type="number" min={0} step={1} placeholder="Үнэ" aria-label="Шинэ хэмжээний үнэ" required className={`${input} w-28`} />
          <button type="submit" className={primary}>
            Хэмжээ нэмэх
          </button>
        </ActionForm>
      </section>

      <section className="mt-6 rounded-lg border border-stone-200 bg-white p-4" aria-labelledby="groups-title">
        <h2 id="groups-title" className="font-semibold">
          Нэмэлтүүд
        </h2>
        <p className="mt-1 text-sm text-stone-600">Амт, дүүргэлт, чимэглэл гэх мэт бүлэг. Сонголт бүрт нэмэгдэх үнэ.</p>

        <div className="mt-3 space-y-4">
          {config.groups.map((g) => (
            <div key={g.id} data-testid="group-card" className="rounded-lg border border-stone-200 p-3">
              <div className="flex flex-wrap items-center gap-2">
                <ActionForm op="updateGroup" hidden={{ id: g.id }} className="flex flex-1 flex-wrap items-center gap-2" label={`Бүлэг ${g.name}`}>
                  <input name="name" defaultValue={g.name} aria-label="Бүлгийн нэр" required maxLength={60} className={`${input} w-36 font-medium`} />
                  <label className="flex items-center gap-1.5 text-sm text-stone-600">
                    <input type="checkbox" name="multi" defaultChecked={g.multi} className="accent-amber-700" />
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

              <ul className="mt-2 space-y-1 pl-2">
                {g.options.map((o) => (
                  <li key={o.id} data-testid="option-row" className="flex flex-wrap items-center gap-2">
                    <ActionForm op="updateOption" hidden={{ id: o.id }} className="flex flex-1 flex-wrap items-center gap-2" label={`Сонголт ${o.name}`}>
                      <input name="name" defaultValue={o.name} aria-label="Сонголтын нэр" required maxLength={60} className={`${input} w-36`} />
                      <span className="text-sm text-stone-500">+</span>
                      <input name="price" type="number" min={0} step={1} defaultValue={o.extraPrice} aria-label="Нэмэлт үнэ" required className={`${input} w-24`} />
                      <span className="text-sm text-stone-500">₮</span>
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

              <ActionForm op="addOption" hidden={{ groupId: g.id }} className="mt-2 flex flex-wrap items-center gap-2 pl-2" label={`${g.name}-д сонголт нэмэх`}>
                <input name="name" placeholder="Сонголт" aria-label="Шинэ сонголтын нэр" required maxLength={60} className={`${input} w-36`} />
                <span className="text-sm text-stone-500">+</span>
                <input name="price" type="number" min={0} step={1} defaultValue={0} aria-label="Шинэ сонголтын үнэ" required className={`${input} w-24`} />
                <button type="submit" className={quiet}>
                  Сонголт нэмэх
                </button>
              </ActionForm>
            </div>
          ))}
        </div>

        <ActionForm op="addGroup" className="mt-4 flex flex-wrap items-center gap-2" label="Бүлэг нэмэх">
          <input name="name" placeholder="Бүлэг, ж: Амт" aria-label="Шинэ бүлгийн нэр" required maxLength={60} className={`${input} w-36`} />
          <label className="flex items-center gap-1.5 text-sm text-stone-600">
            <input type="checkbox" name="multi" className="accent-amber-700" />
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
