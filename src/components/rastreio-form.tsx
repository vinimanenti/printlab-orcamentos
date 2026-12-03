"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { salvarRastreio } from "@/lib/actions/pedidos";

export function RastreioForm({ pedidoId, codigo }: { pedidoId: string; codigo: string | null }) {
  const [valor, setValor] = useState(codigo ?? "");
  const [pending, startTransition] = useTransition();

  return (
    <form
      className="flex gap-1.5"
      onSubmit={(e) => {
        e.preventDefault();
        startTransition(async () => {
          try {
            const r = await salvarRastreio(pedidoId, valor);
            if ("error" in r) toast.error(r.error);
            else toast.success(valor.trim() ? "Rastreio salvo" : "Rastreio removido");
          } catch {
            toast.error("Não foi possível salvar o rastreio. Tente novamente.");
          }
        });
      }}
    >
      <Input
        aria-label="Código de rastreio"
        placeholder="Código de rastreio"
        autoComplete="off"
        maxLength={60}
        value={valor}
        onChange={(e) => setValor(e.target.value)}
      />
      <Button type="submit" variant="outline" disabled={pending || valor.trim() === (codigo ?? "")}>
        {pending ? "Salvando…" : "Salvar"}
      </Button>
    </form>
  );
}
