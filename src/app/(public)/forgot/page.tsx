import Link from "next/link";
import { AuthCard } from "../auth-ui";
import { ForgotForm } from "./forgot-form";

export const metadata = { title: "Нууц үг сэргээх" };

export default function ForgotPage() {
  return (
    <AuthCard title="Нууц үг сэргээх">
      <p className="mb-4 text-sm text-muted">Бүртгэлтэй утасны дугаартаа SMS код авч шинэ нууц үг тохируулна.</p>
      <ForgotForm />
      <p className="mt-6 text-center text-sm text-muted">
        <Link href="/login" className="font-bold text-brand">
          Нэвтрэх хуудас руу буцах
        </Link>
      </p>
    </AuthCard>
  );
}
