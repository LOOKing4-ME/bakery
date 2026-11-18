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
        <p role="status" data-testid="saved" className="text-sm text-green-700">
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
      <div className="rounded-lg border border-stone-200 p-3">
        <label className="flex items-center gap-2 font-medium">
          <input type="checkbox" name="pickupEnabled" defaultChecked={values.pickupEnabled} className="accent-amber-700" />
          Очиж авах
        </label>
        <p className="mt-1 pl-6 text-sm text-stone-600">
          {address ? `Хаяг: ${address}` : "Хаяг бөглөөгүй байна — бэйкерийн мэдээллээс оруулна уу."}
        </p>
      </div>

      <div className="rounded-lg border border-stone-200 p-3">
        <label className="flex items-center gap-2 font-medium">
          <input
            type="checkbox"
            name="deliveryEnabled"
            checked={delivery}
            onChange={(e) => setDelivery(e.target.checked)}
            className="accent-amber-700"
          />
          Хүргэлт
        </label>

        {/* Kept in the form while hidden so unticking delivery does not forget the settings. */}
        <div className={delivery ? "mt-3 space-y-3 pl-6" : "hidden"}>
          <label className="block text-sm">
            <span className="mb-1 block font-medium">Хүргэлтийн төлбөр ₮</span>
            <input
              name="deliveryFee"
              type="number"
              min={0}
              step={1}
              defaultValue={values.deliveryFee}
              className="w-32 rounded-lg border border-stone-300 bg-white px-2.5 py-1.5"
            />
          </label>
          <fieldset>
            <legend className="mb-2 text-sm font-medium">Хүргэх дүүргүүд</legend>
            <div className="flex flex-wrap gap-2">
              {Object.entries(DISTRICTS).map(([code, label]) => (
                <label
                  key={code}
                  className="flex cursor-pointer items-center gap-2 rounded-full border border-stone-300 px-3 py-1.5 text-sm has-[:checked]:border-amber-600 has-[:checked]:bg-amber-50"
                >
                  <input
                    type="checkbox"
                    name="deliveryDistricts"
                    value={code}
                    defaultChecked={values.deliveryDistricts.includes(code)}
                    className="accent-amber-700"
                  />
                  {label}
                </label>
              ))}
            </div>
          </fieldset>
        </div>
      </div>

      <div className="rounded-lg border border-stone-200 p-3">
        <label className="block text-sm">
          <span className="mb-1 block font-medium">Урьдчилгаа %</span>
          <input
            name="depositPercent"
            type="number"
            min={50}
            max={100}
            step={1}
            required
            defaultValue={values.depositPercent}
            className="w-24 rounded-lg border border-stone-300 bg-white px-2.5 py-1.5"
          />
        </label>
        <p className="mt-1 text-sm text-stone-600">
          Захиалгыг баталгаажуулахад үйлчлүүлэгч эхлээд төлөх хэсэг (50–100%). Үлдэгдлийг дараа нь төлнө.
        </p>
      </div>
    </>
  );
}
