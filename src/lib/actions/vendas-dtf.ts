"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { verifySession } from "@/lib/session";
import { proximoNumero } from "@/lib/numbering";
import { calcularDtf, descontoPrimeiraCompra, MAX_ITENS_DTF, precosDtf } from "@/lib/dtf";

const vendaSchema = z.object({
  /** Gerada pela tela; repetir a mesma chave devolve o pedido já criado. */
  chave: z.string().min(16).max(64),
  clienteId: z.string().min(1, "Escolha o cliente."),
  /** Só o ADM pode registrar a venda em nome de outra pessoa. */
  vendedorId: z.string().optional(),
  prazoDias: z.number().int("O prazo deve ser em dias inteiros.").min(0).max(365, "O prazo máximo é 365 dias.").nullable(),
  primeiraCompra: z.boolean(),
  /** Desconto combinado com o cliente, além do de primeira compra. */
  desconto: z.number("Desconto inválido.").min(0, "O desconto não pode ser negativo."),
  observacoes: z.string().trim().max(2000, "As observações podem ter até 2.000 caracteres."),
  /** Total que o vendedor viu na tela, antes dos descontos. */
  totalCotado: z.number(),
  itens: z
    .array(
      z.object({
        descricao: z.string().trim().max(200, "A descrição pode ter até 200 caracteres."),
        larguraCm: z.number(),
        alturaCm: z.number(),
        quantidade: z.number(),
      }),
    )
    .min(1)
    .max(MAX_ITENS_DTF),
});

export type VendaDtfInput = z.infer<typeof vendaSchema>;
export type VendaDtfResult = { ok: true; id: string } | { error: string };

/** Registra uma venda fechada no WhatsApp: orçamento já aprovado e pedido, juntos. */
export async function fecharVendaDtf(input: VendaDtfInput): Promise<VendaDtfResult> {
  const user = await verifySession();
  if (user.perfil !== "ADM" && user.perfil !== "VEN") {
    return { error: "Apenas vendedores e administradores podem fechar vendas." };
  }

  const parsed = vendaSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Dados inválidos." };
  const venda = parsed.data;

  const existente = await pedidoDaVenda(venda.chave);
  if (existente) return existente;

  const vendedorId = user.perfil === "ADM" && venda.vendedorId ? venda.vendedorId : user.id;
  const [config, cliente, vendedor] = await Promise.all([
    prisma.configuracaoSistema.findUnique({ where: { id: "singleton" } }),
    prisma.cliente.findFirst({ where: { id: venda.clienteId, ativo: true }, select: { id: true } }),
    prisma.user.findFirst({
      where: { id: vendedorId, ativo: true, perfil: { in: ["ADM", "VEN"] } },
      select: { id: true },
    }),
  ]);
  if (!cliente) return { error: "Cliente não encontrado." };
  if (!vendedor) return { error: "Vendedor não encontrado." };

  const calculo = calcularDtf(venda.itens, precosDtf(config));
  if (!calculo) return { error: "Confira as medidas e as quantidades." };
  if (Math.abs(calculo.total - venda.totalCotado) > 0.001) {
    return { error: "Os preços mudaram desde que você abriu a calculadora. Recarregue a página e confira o valor." };
  }
  const desconto = new Prisma.Decimal(venda.desconto)
    .toDecimalPlaces(2)
    .plus(venda.primeiraCompra ? descontoPrimeiraCompra(calculo.total) : 0);
  if (desconto.greaterThan(calculo.total)) return { error: "O desconto é maior que o total." };

  const agora = new Date();
  const subtotal = new Prisma.Decimal(calculo.total);
  const total = subtotal.minus(desconto);
  const observacoes = venda.observacoes || null;

  const itens = venda.itens.map((it, ordem) => ({
    ordem,
    descricao: it.descricao || "Adesivo DTF",
    unidadeCalculo: "BOBINA" as const,
    larguraCm: new Prisma.Decimal(it.larguraCm),
    alturaCm: new Prisma.Decimal(it.alturaCm),
    quantidade: it.quantidade,
    areaTotalM2: new Prisma.Decimal(it.larguraCm).times(it.alturaCm).times(it.quantidade).div(10000).toDecimalPlaces(4),
    precoUnitario: new Prisma.Decimal(calculo.precosItens[ordem]).div(it.quantidade).toDecimalPlaces(2),
    precoTotal: new Prisma.Decimal(calculo.precosItens[ordem]),
  }));

  try {
    const id = await prisma.$transaction(async (tx) => {
      const orcamento = await tx.orcamento.create({
        data: {
          numero: await proximoNumero(tx, "orcamento"),
          chaveVenda: venda.chave,
          clienteId: cliente.id,
          vendedorId: vendedor.id,
          status: "APROVADO",
          enviadoEm: agora,
          aprovadoEm: agora,
          prazoEntregaDias: venda.prazoDias,
          observacoes,
          subtotal,
          desconto,
          total,
          // O custo do DTF não é controlado pelo sistema.
          itens: { create: itens.map((it) => ({ ...it, custoTotal: 0, margemPct: 0 })) },
        },
      });
      const pedido = await tx.pedido.create({
        data: {
          numero: await proximoNumero(tx, "pedido"),
          orcamentoId: orcamento.id,
          clienteId: cliente.id,
          vendedorId: vendedor.id,
          prazoEntrega:
            venda.prazoDias === null ? null : new Date(agora.getTime() + venda.prazoDias * 24 * 60 * 60 * 1000),
          observacoes,
          total,
          itens: { create: itens },
          etapas: {
            create: (["IMPRESSAO", "RECORTE", "EMBALAGEM"] as const).map((tipo, ordem) => ({ tipo, ordem })),
          },
        },
      });
      return pedido.id;
    });
    revalidatePath("/pedidos");
    revalidatePath("/orcamentos");
    revalidatePath("/producao");
    return { ok: true, id };
  } catch (e) {
    // Dois envios ao mesmo tempo: a chave única barra o segundo, que devolve o pedido do primeiro.
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      const criado = await pedidoDaVenda(venda.chave);
      if (criado) return criado;
    }
    console.error("Erro ao fechar venda DTF:", e);
    return { error: "Erro ao registrar a venda. Tente novamente." };
  }
}

async function pedidoDaVenda(chave: string): Promise<VendaDtfResult | null> {
  const orcamento = await prisma.orcamento.findUnique({
    where: { chaveVenda: chave },
    select: { pedido: { select: { id: true } } },
  });
  return orcamento?.pedido ? { ok: true, id: orcamento.pedido.id } : null;
}
