"use client";

import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { DESCONTO_PRIMEIRA_COMPRA_PCT } from "@/lib/primeira-compra";

export function PrimeiraCompraSwitch({
  id,
  checked,
  onChange,
}: {
  id: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-lg border px-3 py-2">
      <Label htmlFor={id} className="cursor-pointer">
        Primeira compra ({DESCONTO_PRIMEIRA_COMPRA_PCT}% de desconto)
      </Label>
      <Switch id={id} checked={checked} onCheckedChange={onChange} />
    </div>
  );
}
