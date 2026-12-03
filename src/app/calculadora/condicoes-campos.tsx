"use client";

import { useMemo, useState } from "react";
import { PagamentoInput } from "@/components/pagamento-input";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { DESCONTO_PRIMEIRA_COMPRA_PCT, PRAZO_PRODUCAO_PADRAO, type Condicoes } from "@/lib/condicoes";
import { lerNumero } from "@/lib/dtf";

type Campos = { primeiraCompra: boolean; frete: string; pagamento: string; prazo: string };

/** `campos` é o que está digitado; `condicoes` são os valores prontos para calcular. */
export function useCondicoes() {
  const [campos, setCampos] = useState<Campos>({
    primeiraCompra: false,
    frete: "",
    pagamento: "",
    prazo: String(PRAZO_PRODUCAO_PADRAO),
  });
  const condicoes = useMemo<Condicoes>(() => {
    const frete = campos.frete.trim() ? lerNumero(campos.frete) : 0;
    return {
      primeiraCompra: campos.primeiraCompra,
      frete: frete >= 0 ? frete : NaN,
      pagamento: campos.pagamento.trim(),
      prazoDias: campos.prazo ? Number(campos.prazo) : null,
    };
  }, [campos]);
  return { campos, setCampos, condicoes };
}

export function CondicoesCampos({
  id,
  campos,
  setCampos,
  condicoes,
}: { id: string } & ReturnType<typeof useCondicoes>) {
  const alterar = (parte: Partial<Campos>) => setCampos((atual) => ({ ...atual, ...parte }));
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-3 rounded-lg border px-3 py-2">
        <Label htmlFor={`${id}-primeira-compra`} className="cursor-pointer">
          Primeira compra ({DESCONTO_PRIMEIRA_COMPRA_PCT}% de desconto)
        </Label>
        <Switch
          id={`${id}-primeira-compra`}
          checked={campos.primeiraCompra}
          onCheckedChange={(primeiraCompra) => alterar({ primeiraCompra })}
        />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <Label htmlFor={`${id}-frete`}>Frete (R$)</Label>
          <Input
            id={`${id}-frete`}
            inputMode="decimal"
            autoComplete="off"
            placeholder="Opcional"
            aria-invalid={Number.isNaN(condicoes.frete)}
            value={campos.frete}
            onChange={(e) => alterar({ frete: e.target.value })}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor={`${id}-prazo`}>Produção (dias úteis)</Label>
          <Input
            id={`${id}-prazo`}
            inputMode="numeric"
            autoComplete="off"
            placeholder="Opcional"
            value={campos.prazo}
            onChange={(e) => alterar({ prazo: e.target.value.replace(/\D/g, "") })}
          />
        </div>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor={`${id}-pagamento`}>Tipo de pagamento</Label>
        <PagamentoInput
          id={`${id}-pagamento`}
          value={campos.pagamento}
          onChange={(pagamento) => alterar({ pagamento })}
        />
      </div>
    </div>
  );
}
