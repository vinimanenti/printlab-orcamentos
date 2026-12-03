"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { WhatsAppButton } from "@/components/whatsapp-button";
import { formatBRL } from "@/lib/calculadoras";
import {
  calcularDtf,
  DESCONTO_PRIMEIRA_COMPRA_PCT,
  descontoPrimeiraCompra,
  erroItemDtf,
  ESPACO_CM,
  LARGURA_UTIL_CM,
  lerNumero,
  MAX_ITENS_DTF,
  textoOrcamentoDtf,
  type DtfPricing,
} from "@/lib/dtf";
import { FecharVendaDialog } from "./fechar-venda-dialog";

type Linha = { id: number; largura: string; altura: string; quantidade: string; descricao: string };

const linhaVazia = (id: number): Linha => ({ id, largura: "", altura: "", quantidade: "", descricao: "" });

const campos = [
  { name: "largura", label: "Largura (cm)", placeholder: "5", inputMode: "decimal" },
  { name: "altura", label: "Altura (cm)", placeholder: "5", inputMode: "decimal" },
  { name: "quantidade", label: "Quantidade", placeholder: "100", inputMode: "numeric" },
] as const;

export function DtfForm({
  pricing,
  empresaNome,
  podeEditarPrecos,
  podeVender,
  vendedores,
  usuarioId,
}: {
  pricing: DtfPricing;
  empresaNome: string;
  podeEditarPrecos: boolean;
  podeVender: boolean;
  vendedores: { id: string; nome: string }[];
  usuarioId: string;
}) {
  const [linhas, setLinhas] = useState<Linha[]>([linhaVazia(0)]);
  const [primeiraCompra, setPrimeiraCompra] = useState(false);

  const itens = useMemo(
    () =>
      linhas.map((l) => ({
        descricao: l.descricao,
        larguraCm: lerNumero(l.largura),
        alturaCm: lerNumero(l.altura),
        quantidade: lerNumero(l.quantidade),
      })),
    [linhas],
  );
  const resultado = useMemo(() => calcularDtf(itens, pricing), [itens, pricing]);
  const texto = resultado ? textoOrcamentoDtf(itens, resultado.total, empresaNome, primeiraCompra) : "";
  const total = resultado && resultado.total - (primeiraCompra ? descontoPrimeiraCompra(resultado.total) : 0);

  function alterar(id: number, campo: Partial<Linha>) {
    setLinhas((prev) => prev.map((l) => (l.id === id ? { ...l, ...campo } : l)));
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
      <div className="space-y-4">
        {linhas.map((linha, ix) => {
          const preenchida = campos.every((c) => linha[c.name].trim() !== "");
          const erro = preenchida ? erroItemDtf(itens[ix]) : null;
          return (
            <Card key={linha.id}>
              <CardHeader className="flex flex-row items-center justify-between">
                <CardTitle className="text-base">Adesivo {ix + 1}</CardTitle>
                {linhas.length > 1 && (
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`Remover adesivo ${ix + 1}`}
                    onClick={() => setLinhas((prev) => prev.filter((l) => l.id !== linha.id))}
                  >
                    <Trash2 className="size-4" />
                  </Button>
                )}
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="grid grid-cols-3 gap-3">
                  {campos.map((c) => (
                    <div key={c.name} className="space-y-1.5">
                      <Label htmlFor={`dtf-${c.name}-${linha.id}`}>{c.label}</Label>
                      <Input
                        id={`dtf-${c.name}-${linha.id}`}
                        inputMode={c.inputMode}
                        autoComplete="off"
                        placeholder={c.placeholder}
                        aria-invalid={erro !== null}
                        value={linha[c.name]}
                        onChange={(e) => alterar(linha.id, { [c.name]: e.target.value })}
                      />
                    </div>
                  ))}
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor={`dtf-descricao-${linha.id}`}>Descrição (opcional)</Label>
                  <Input
                    id={`dtf-descricao-${linha.id}`}
                    maxLength={200}
                    placeholder="Logo da empresa"
                    value={linha.descricao}
                    onChange={(e) => alterar(linha.id, { descricao: e.target.value })}
                  />
                </div>
                {erro && (
                  <p role="alert" className="text-sm text-destructive">
                    {erro}
                  </p>
                )}
              </CardContent>
            </Card>
          );
        })}
        <Button
          variant="outline"
          className="w-full"
          disabled={linhas.length >= MAX_ITENS_DTF}
          onClick={() => setLinhas((prev) => [...prev, linhaVazia(Math.max(...prev.map((l) => l.id)) + 1)])}
        >
          <Plus className="size-4" /> Adicionar outro adesivo
        </Button>
      </div>

      <div className="space-y-4 lg:sticky lg:top-20 lg:self-start">
        <Card>
          <CardHeader>
            <CardDescription>Total do orçamento</CardDescription>
            <CardTitle className="text-3xl tabular-nums">{total === null ? "—" : formatBRL(total)}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center justify-between gap-3 rounded-lg border px-3 py-2">
              <Label htmlFor="dtf-primeira-compra" className="cursor-pointer">
                Primeira compra ({DESCONTO_PRIMEIRA_COMPRA_PCT}% de desconto)
              </Label>
              <Switch id="dtf-primeira-compra" checked={primeiraCompra} onCheckedChange={setPrimeiraCompra} />
            </div>
            {resultado ? (
              <>
                <p className="text-sm text-muted-foreground">
                  {resultado.comprimentoCm.toLocaleString("pt-BR")} cm de rolo, com {LARGURA_UTIL_CM} cm de largura e{" "}
                  {ESPACO_CM * 10} mm entre as artes.
                </p>
                <pre className="rounded-lg bg-muted/50 p-3 font-sans text-sm whitespace-pre-wrap">{texto}</pre>
                <div className="flex flex-wrap gap-2">
                  <WhatsAppButton
                    texto={texto}
                    label="Abrir WhatsApp"
                    copyLabel="Copiar para WhatsApp"
                    variant="outline"
                  />
                </div>
                {podeVender && (
                  <FecharVendaDialog
                    itens={itens}
                    subtotal={resultado.total}
                    primeiraCompra={primeiraCompra}
                    vendedores={vendedores}
                    usuarioId={usuarioId}
                  />
                )}
              </>
            ) : (
              <p className="text-sm text-muted-foreground">
                Preencha a medida e a quantidade de todos os adesivos para ver o valor.
              </p>
            )}
          </CardContent>
        </Card>
        <p className="text-xs text-muted-foreground">
          Folha A4 {formatBRL(pricing.a4)} · Folha A3 {formatBRL(pricing.a3)} · Metro {formatBRL(pricing.metro)}
          {podeEditarPrecos && (
            <>
              {" · "}
              <Link href="/configuracoes/dtf" className="underline underline-offset-4">
                Editar preços
              </Link>
            </>
          )}
        </p>
      </div>
    </div>
  );
}
