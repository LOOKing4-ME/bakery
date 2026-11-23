import { Button } from "@/components/ui/button";
import { Field as LabelledField } from "@/components/ui/field";
import { PageHeader } from "@/components/ui/page-header";
import { cardClass, inputClass } from "@/components/ui/styles";

export function AuthCard({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <main className="mx-auto max-w-md px-4 pb-8 pt-3">
      <PageHeader title={title} back={{ href: "/", label: "Нүүр хуудас" }} />
      <div className={`mt-4 p-5 ${cardClass}`}>{children}</div>
    </main>
  );
}

export function Field(props: {
  label: string;
  name: string;
  type?: string;
  autoComplete?: string;
  defaultValue?: string;
  minLength?: number;
  maxLength?: number;
  pattern?: string;
  inputMode?: "text" | "tel" | "numeric" | "email";
  autoFocus?: boolean;
  optional?: boolean;
  hint?: string;
}) {
  const { label, hint, optional, ...input } = props;
  return (
    <LabelledField label={label} hint={hint}>
      <input {...input} type={input.type ?? "text"} required={!optional} className={inputClass} />
    </LabelledField>
  );
}

export function FormError({ message }: { message?: string }) {
  if (!message) return null;
  return (
    <p role="alert" data-testid="form-error" className="rounded-2xl bg-danger-soft px-4 py-3 text-[15px] font-bold text-danger">
      {message}
    </p>
  );
}

export function SubmitButton({ pending, children }: { pending: boolean; children: React.ReactNode }) {
  return (
    <Button type="submit" disabled={pending} className="w-full">
      {children}
    </Button>
  );
}
