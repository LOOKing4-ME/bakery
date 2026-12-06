"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Sheet } from "@/components/ui/sheet";
import { logoutAction } from "@/modules/identity/actions";

export function LogoutButton() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="plain" aria-haspopup="dialog" onClick={() => setOpen(true)} className="w-full" data-testid="logout-start">
        Гарах
      </Button>
      <Sheet open={open} onClose={() => setOpen(false)} label="Гарах">
        <form action={logoutAction} className="space-y-3 text-center">
          <h2 className="text-xl font-extrabold">Системээс гарах уу?</h2>
          <Button type="submit" className="w-full">
            Тийм, гарах
          </Button>
          <Button variant="soft" onClick={() => setOpen(false)} className="w-full">
            Үгүй
          </Button>
        </form>
      </Sheet>
    </>
  );
}
