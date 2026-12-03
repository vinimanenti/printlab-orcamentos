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
import { registrarVenda, type VendaInput } from "@/lib/actions/vendas";
import { formatBRL } from "@/lib/calculadoras";
import { documentoValido, formatarDocumento, normalizarDocumento } from "@/lib/documento";
import { lerNumero } from "@/lib/dtf";
import { DESCONTO_PRIMEIRA_COMPRA_PCT, descontoPrimeiraCompra } from "@/lib/primeira-compra";

/** Quem está vendendo. `vendedores` só vem preenchido para o ADM. */
export type DadosVenda = { vendedores: { id: string; nome: string }[]; usuarioId: string };

const textos = {
  orcamento: {
    titulo: "Gerar orçamento",
    descricao: "O orçamento fica salvo e o PDF é baixado.",
    valor: "Valor do orçamento",
    sucesso: "Orçamento salvo. Baixando o PDF.",
  },
  venda: {
    titulo: "Fechar venda",
    descricao: "O pedido entra no painel de execução e o PDF é baixado.",
    valor: "Valor da venda",
    sucesso: "Venda registrada. Baixando o PDF do pedido.",
  },
} as const;

/** Botões "Gerar orçamento" e "Fechar venda", que compartilham a mesma janela. */
export function VendaAcoes({
  produto,
  subtotal,
  primeiraCompra,
  vendedores,
  usuarioId,
}: {
  produto: VendaInput["produto"];
  /** Valor antes dos descontos. */
  subtotal: number;
  primeiraCompra: boolean;
} & DadosVenda) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [acao, setAcao] = useState<VendaInput["acao"]>("venda");
  const [chave] = useState(() => `${Date.now()}-${Math.random().toString(36).slice(2)}`);
  const [cliente, setCliente] = useState<ClienteResumo | null>(null);
  const [documento, setDocumento] = useState("");
  const [vendedorId, setVendedorId] = useState(usuarioId);
  const [prazo, setPrazo] = useState("");
  const [desconto, setDesconto] = useState("");
  const [observacoes, setObservacoes] = useState("");
  const [erro, setErro] = useState("");
  const [pending, startTransition] = useTransition();

  const total = subtotal - (primeiraCompra ? descontoPrimeiraCompra(subtotal) : 0);
  const valorDesconto = desconto.trim() ? lerNumero(desconto) : 0;
  const descontoValido = valorDesconto >= 0 && valorDesconto <= total;

  const documentoOk = documento.trim() === "" || documentoValido(normalizarDocumento(documento));

  function escolherCliente(escolhido: ClienteResumo | null) {
    setCliente(escolhido);
    setDocumento(formatarDocumento(escolhido?.documento ?? ""));
  }

  function abrir(escolhida: VendaInput["acao"]) {
    setAcao(escolhida);
    setErro("");
    setOpen(true);
  }

  function registrar() {
    if (!cliente) return setErro("Escolha o cliente.");
    if (!documentoOk) return setErro("Confira o CPF ou CNPJ.");
    if (!descontoValido) return setErro("Confira o desconto.");
    setErro("");
    startTransition(async () => {
      try {
        const r = await registrarVenda({
          acao,
          chave: `${chave}-${acao}`,
          clienteId: cliente.id,
          documento,
          vendedorId,
          prazoDias: prazo.trim() ? Number(prazo) : null,
          desconto: valorDesconto,
          observacoes,
          primeiraCompra,
          totalCotado: subtotal,
          produto,
        });
        if ("error" in r) return setErro(r.error);
        toast.success(textos[acao].sucesso);
        const link = document.createElement("a");
        link.href = `${r.url}/pdf?download=1`;
        link.download = "";
        link.click();
        router.push(r.url);
      } catch {
        setErro("Não foi possível salvar. Tente novamente.");
      }
    });
  }

  return (
    <>
      <div className="grid grid-cols-2 gap-2">
        <Button variant="outline" size="lg" onClick={() => abrir("orcamento")}>
          Gerar orçamento
        </Button>
        <Button size="lg" onClick={() => abrir("venda")}>
          Fechar venda
        </Button>
      </div>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{textos[acao].titulo}</DialogTitle>
            <DialogDescription>{textos[acao].descricao}</DialogDescription>
          </DialogHeader>

          <div className="space-y-1.5">
            <Label>Cliente</Label>
            <ClientePicker value={cliente} onChange={escolherCliente} />
          </div>

          {cliente && (
            <div className="space-y-1.5">
              <Label htmlFor="venda-documento">CPF ou CNPJ</Label>
              <Input
                id="venda-documento"
                autoComplete="off"
                placeholder="Opcional"
                aria-invalid={!documentoOk}
                value={documento}
                onChange={(e) => {
                  setDocumento(e.target.value);
                  setErro("");
                }}
                onBlur={() => setDocumento(formatarDocumento(documento))}
              />
            </div>
          )}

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
              {textos[acao].valor}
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
            <Button type="button" disabled={pending} onClick={registrar}>
              {pending ? "Salvando…" : textos[acao].titulo}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
