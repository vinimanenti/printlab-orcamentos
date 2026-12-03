"use client";

import { Input } from "@/components/ui/input";
import { TIPOS_PAGAMENTO } from "@/lib/condicoes";

/** Tipo de pagamento: sugere os mais comuns e aceita texto livre ("50% antecipado"). */
export function PagamentoInput({
  id,
  value,
  onChange,
}: {
  id: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <>
      <Input
        id={id}
        list={`${id}-tipos`}
        autoComplete="off"
        maxLength={200}
        placeholder="Pix, cartão, boleto…"
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
      <datalist id={`${id}-tipos`}>
        {TIPOS_PAGAMENTO.map((tipo) => (
          <option key={tipo} value={tipo} />
        ))}
      </datalist>
    </>
  );
}
