"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ClientePicker } from "@/components/cliente-picker";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import type { ClienteResumo } from "@/lib/actions/clientes";
import { fecharVendaDtf, type VendaDtfInput } from "@/lib/actions/vendas-dtf";
import { formatBRL } from "@/lib/calculadoras";
import { DESCONTO_PRIMEIRA_COMPRA_PCT, descontoPrimeiraCompra, lerNumero } from "@/lib/dtf";

export function FecharVendaDialog({
  itens,
  subtotal,
  primeiraCompra,
  vendedores,
  usuarioId,
}: {
  itens: VendaDtfInput["itens"];
  /** Valor antes dos descontos. */
  subtotal: number;
  primeiraCompra: boolean;
  vendedores: { id: string; nome: string }[];
  usuarioId: string;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [chave] = useState(() => `${Date.now()}-${Math.random().toString(36).slice(2)}`);
  const [cliente, setCliente] = useState<ClienteResumo | null>(null);
  const [vendedorId, setVendedorId] = useState(usuarioId);
  const [prazo, setPrazo] = useState("");
  const [desconto, setDesconto] = useState("");
  const [observacoes, setObservacoes] = useState("");
  const [erro, setErro] = useState("");
  const [pending, startTransition] = useTransition();

  const total = subtotal - (primeiraCompra ? descontoPrimeiraCompra(subtotal) : 0);
  const valorDesconto = desconto.trim() ? lerNumero(desconto) : 0;
  const descontoValido = valorDesconto >= 0 && valorDesconto <= total;

  function fechar() {
    if (!cliente) return setErro("Escolha o cliente.");
    if (!descontoValido) return setErro("Confira o desconto.");
    setErro("");
    startTransition(async () => {
      try {
        const r = await fecharVendaDtf({
          chave,
          clienteId: cliente.id,
          vendedorId,
          prazoDias: prazo.trim() ? Number(prazo) : null,
          desconto: valorDesconto,
          observacoes,
          primeiraCompra,
          totalCotado: subtotal,
          itens,
        });
        if ("error" in r) return setErro(r.error);
        toast.success("Venda registrada");
        router.push(`/pedidos/${r.id}`);
      } catch {
        setErro("Não foi possível registrar a venda. Tente novamente.");
      }
    });
  }

  return (
    <>
      <Button className="w-full" size="lg" onClick={() => setOpen(true)}>
        Fechar venda
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Fechar venda</DialogTitle>
            <DialogDescription>O pedido entra no painel de execução.</DialogDescription>
          </DialogHeader>

          <div className="space-y-1.5">
            <Label>Cliente</Label>
            <ClientePicker value={cliente} onChange={setCliente} />
          </div>

          {vendedores.length > 0 && (
            <div className="space-y-1.5">
              <Label>Vendedor</Label>
              <Select
                value={vendedorId}
                onValueChange={(v) => v && setVendedorId(v)}
                items={Object.fromEntries(vendedores.map((v) => [v.id, v.nome]))}
              >
                <SelectTrigger className="w-full" aria-label="Vendedor">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {vendedores.map((v) => (
                    <SelectItem key={v.id} value={v.id}>
                      {v.nome}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="venda-prazo">Prazo (dias)</Label>
              <Input
                id="venda-prazo"
                inputMode="numeric"
                placeholder="Opcional"
                value={prazo}
                onChange={(e) => setPrazo(e.target.value.replace(/\D/g, ""))}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="venda-desconto">{primeiraCompra ? "Desconto extra (R$)" : "Desconto (R$)"}</Label>
              <Input
                id="venda-desconto"
                inputMode="decimal"
                placeholder="Opcional"
                aria-invalid={!descontoValido}
                value={desconto}
                onChange={(e) => setDesconto(e.target.value)}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="venda-obs">Observações</Label>
            <Textarea id="venda-obs" rows={2} value={observacoes} onChange={(e) => setObservacoes(e.target.value)} />
          </div>

          <div className="flex items-baseline justify-between border-t pt-3">
            <span className="text-muted-foreground">
              Valor da venda
              {primeiraCompra && ` (já com ${DESCONTO_PRIMEIRA_COMPRA_PCT}% de primeira compra)`}
            </span>
            <span className="text-2xl font-semibold tabular-nums">
              {descontoValido ? formatBRL(total - valorDesconto) : "—"}
            </span>
          </div>

          {erro && (
            <p role="alert" className="text-sm text-destructive">
              {erro}
            </p>
          )}

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              Cancelar
            </Button>
            <Button type="button" disabled={pending} onClick={fechar}>
              {pending ? "Registrando…" : "Registrar venda"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
