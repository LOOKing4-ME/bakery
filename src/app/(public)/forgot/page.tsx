import Link from "next/link";
import { AuthCard } from "../auth-ui";
import { ForgotForm } from "./forgot-form";

export const metadata = { title: "Нууц үг сэргээх" };

export default function ForgotPage() {
  return (
    <AuthCard title="Нууц үг сэргээх">
      <p className="mb-4 text-sm text-stone-600">Бүртгэлтэй утасны дугаартаа SMS код авч шинэ нууц үг тохируулна.</p>
      <ForgotForm />
      <p className="mt-6 text-center text-sm text-stone-600">
        <Link href="/login" className="font-medium text-amber-800">
          Нэвтрэх хуудас руу буцах
        </Link>
      </p>
    </AuthCard>
  );
}
