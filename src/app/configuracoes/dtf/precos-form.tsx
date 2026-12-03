"use client";

import { useActionState, useState } from "react";
import { salvarPrecosDtf, type DtfActionResult } from "@/lib/actions/dtf";
import type { DtfPricing } from "@/lib/dtf";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

const campos = [
  { name: "a4", label: "Folha A4 — 29 × 21,7 cm (R$)" },
  { name: "a3", label: "Folha A3 — 29 × 42 cm (R$)" },
  { name: "metro", label: "Metro linear — 29 cm (R$)" },
] as const;

export function DtfPrecosForm({ initial, podeEditar }: { initial: DtfPricing; podeEditar: boolean }) {
  const [values, setValues] = useState(() => ({
    a4: initial.a4.toFixed(2).replace(".", ","),
    a3: initial.a3.toFixed(2).replace(".", ","),
    metro: initial.metro.toFixed(2).replace(".", ","),
  }));
  const [state, action, pending] = useActionState<DtfActionResult | undefined, FormData>(salvarPrecosDtf, undefined);

  return (
    <form action={action} className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle>Tabela de preços</CardTitle>
          <CardDescription>Os valores salvos passam a valer para toda a equipe ao abrir a calculadora.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <fieldset disabled={!podeEditar || pending} className="grid gap-4 sm:grid-cols-3">
            <legend className="sr-only">Preços DTF em reais</legend>
            {campos.map(({ name, label }) => (
              <div key={name} className="space-y-1.5">
                <Label htmlFor={name}>{label}</Label>
                <Input
                  id={name}
                  name={name}
                  type="text"
                  inputMode="decimal"
                  required
                  maxLength={9}
                  value={values[name]}
                  onChange={(event) => setValues((prev) => ({ ...prev, [name]: event.target.value }))}
                />
              </div>
            ))}
          </fieldset>
          <p className="text-sm text-muted-foreground">
            O preço depende do comprimento de rolo usado pelo pedido inteiro. Até a A4, vale o preço da A4; até a A3, o da A3. Entre a A3 e 1 metro, o valor sobe proporcionalmente. Acima de 1 metro, é proporcional ao preço do metro.
          </p>
          {!podeEditar && <p className="text-sm text-muted-foreground">Somente leitura — apenas administradores podem alterar os preços.</p>}
        </CardContent>
      </Card>
      {state && "error" in state && <p role="alert" className="text-sm text-destructive">{state.error}</p>}
      {state && "ok" in state && <p role="status" className="text-sm text-green-700 dark:text-green-400">Preços DTF salvos com sucesso.</p>}
      {podeEditar && (
        <div className="flex justify-end">
          <Button type="submit" disabled={pending}>{pending ? "Salvando…" : "Salvar preços"}</Button>
        </div>
      )}
    </form>
  );
}
