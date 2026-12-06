"use client";

import { useActionState, useState } from "react";
import { saveFulfillmentAction, type FulfillmentState } from "@/modules/storefront/actions";
import { DISTRICTS } from "@/modules/storefront/labels";
import { FormError, SubmitButton } from "@/app/(public)/auth-ui";

export type FulfillmentDefaults = {
  pickupEnabled: boolean;
  address: string | null;
  deliveryEnabled: boolean;
  deliveryFee: number;
  deliveryDistricts: string[];
  depositPercent: number;
};

type Values = {
  pickupEnabled: boolean;
  deliveryEnabled: boolean;
  deliveryFee: string;
  deliveryDistricts: string[];
  depositPercent: string;
};

export function FulfillmentForm({ defaults }: { defaults: FulfillmentDefaults }) {
  const [state, action, pending] = useActionState<FulfillmentState, FormData>(saveFulfillmentAction, {});
  // React resets a form after its action; the controlled delivery switch would then disagree with
  // the DOM. Remounting the fields per result, seeded with what was submitted, keeps them in step.
  const values: Values = state.values ?? {
    ...defaults,
    deliveryFee: String(defaults.deliveryFee),
    depositPercent: String(defaults.depositPercent),
  };

  return (
    <form action={action} className="space-y-5">
      <FormError message={state.error} />
      {state.saved && !pending && (
        <p role="status" data-testid="saved" className="text-sm text-success">
          ✓ Хадгалагдлаа
        </p>
      )}
      <Fields key={state.at ?? 0} values={values} address={defaults.address} />
      <SubmitButton pending={pending}>{pending ? "Хадгалж байна…" : "Хадгалах"}</SubmitButton>
    </form>
  );
}

function Fields({ values, address }: { values: Values; address: string | null }) {
  const [delivery, setDelivery] = useState(values.deliveryEnabled);
  return (
    <>
      <div className="rounded-3xl bg-surface p-4 shadow-card">
        <label className="flex min-h-11 items-center gap-2.5 text-[17px] font-extrabold">
          <input type="checkbox" name="pickupEnabled" defaultChecked={values.pickupEnabled} className="size-5 accent-brand" />
          Очиж авах
        </label>
        <p className="mt-1 pl-7 text-sm text-muted">
          {address ? `Хаяг: ${address}` : "Хаяг бөглөөгүй байна — бэйкерийн мэдээллээс оруулна уу."}
        </p>
      </div>

      <div className="rounded-3xl bg-surface p-4 shadow-card">
        <label className="flex min-h-11 items-center gap-2.5 text-[17px] font-extrabold">
          <input
            type="checkbox"
            name="deliveryEnabled"
            checked={delivery}
            onChange={(e) => setDelivery(e.target.checked)}
            className="size-5 accent-brand"
          />
          Хүргэлт
        </label>

        {/* Kept in the form while hidden so unticking delivery does not forget the settings. */}
        <div className={delivery ? "mt-3 space-y-3 pl-7" : "hidden"}>
          <label className="block text-[15px]">
            <span className="mb-1.5 block font-extrabold">Хүргэлтийн төлбөр ₮</span>
            <input
              name="deliveryFee"
              type="number"
              min={0}
              step={1}
              defaultValue={values.deliveryFee}
              className="w-32 min-h-12 rounded-2xl bg-field px-4 text-base"
            />
          </label>
          <fieldset>
            <legend className="mb-2 text-sm font-bold">Хүргэх дүүргүүд</legend>
            <div className="flex flex-wrap gap-2">
              {Object.entries(DISTRICTS).map(([code, label]) => (
                <label
                  key={code}
                  className="flex cursor-pointer items-center gap-2 min-h-11 rounded-full border-2 border-line bg-surface px-3.5 py-1.5 text-[15px] has-checked:border-brand has-checked:bg-field"
                >
                  <input
                    type="checkbox"
                    name="deliveryDistricts"
                    value={code}
                    defaultChecked={values.deliveryDistricts.includes(code)}
                    className="size-5 accent-brand"
                  />
                  {label}
                </label>
              ))}
            </div>
          </fieldset>
        </div>
      </div>

      <div className="rounded-3xl bg-surface p-4 shadow-card">
        <label className="block text-[15px]">
          <span className="mb-1.5 block font-extrabold">Урьдчилгаа %</span>
          <input
            name="depositPercent"
            type="number"
            min={50}
            max={100}
            step={1}
            required
            defaultValue={values.depositPercent}
            className="w-24 min-h-12 rounded-2xl bg-field px-4 text-base"
          />
        </label>
        <p className="mt-1 text-sm text-muted">
          Захиалгыг баталгаажуулахад үйлчлүүлэгч эхлээд төлөх хэсэг (50–100%). Үлдэгдлийг дараа нь төлнө.
        </p>
      </div>
    </>
  );
}
