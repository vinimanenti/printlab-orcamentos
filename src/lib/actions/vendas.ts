"use server";

import { z } from "zod";
import { addBusinessDays } from "date-fns";
import { revalidatePath } from "next/cache";
import { Prisma, type ConfiguracaoSistema, type EtapaTipo, type UnidadeCalculo } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { verifySession } from "@/lib/session";
import { proximoNumero } from "@/lib/numbering";
import { documentoValido, normalizarDocumento } from "@/lib/documento";
import { arredondarCentavos, calcularPorM2 } from "@/lib/calculadoras";
import { calcularDtf, MAX_ITENS_DTF, precosDtf } from "@/lib/dtf";
import { etapasDeProducao } from "@/lib/etapas";
import { descontoPrimeiraCompra } from "@/lib/condicoes";

const medida = z.number("Confira as medidas.").positive("Confira as medidas.").max(10_000, "Confira as medidas.");
const inteiro = z.number("Confira a quantidade.").int("Confira a quantidade.").min(1, "Confira a quantidade.").max(1_000_000, "Confira a quantidade.");

const catalogoSchema = z.object({
  larguraCm: medida,
  alturaCm: medida,
  quantidade: inteiro,
  materialId: z.string(),
  impressaoId: z.string(),
  acabamentoId: z.string().nullable(),
  margemPct: z.number().min(0).lt(100, "A margem deve ser menor que 100%."),
});

const dtfSchema = z.object({
  tipo: z.literal("dtf"),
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

const produtoSchema = z.discriminatedUnion("tipo", [
  dtfSchema,
  catalogoSchema.extend({ tipo: z.literal("m2") }),
  catalogoSchema.extend({ tipo: z.literal("cartela"), adesivosPorCartela: inteiro }),
]);

const vendaSchema = z.object({
  acao: z.enum(["orcamento", "venda"]),
  /** Gerada pela tela; repetir a mesma chave devolve o que já foi criado. */
  chave: z.string().min(16).max(64),
  clienteId: z.string().min(1, "Escolha o cliente."),
  /** CPF ou CNPJ do cliente. Vazio mantém o que já está no cadastro. */
  documento: z
    .string()
    .transform(normalizarDocumento)
    .refine((v) => v === "" || documentoValido(v), "Confira o CPF ou CNPJ."),
  /** Só o ADM pode registrar a venda em nome de outra pessoa. */
  vendedorId: z.string().optional(),
  prazoDias: z.number().int("O prazo deve ser em dias inteiros.").min(0).max(365, "O prazo máximo é 365 dias.").nullable(),
  primeiraCompra: z.boolean(),
  frete: z.number("Confira o frete.").min(0, "Confira o frete.").max(100_000, "Confira o frete."),
  pagamento: z.string().trim().max(200, "O tipo de pagamento pode ter até 200 caracteres."),
  /** Desconto combinado com o cliente, além do de primeira compra. */
  desconto: z.number("Desconto inválido.").min(0, "O desconto não pode ser negativo."),
  observacoes: z.string().trim().max(2000, "As observações podem ter até 2.000 caracteres."),
  /** Total que o vendedor viu na tela, antes dos descontos. */
  totalCotado: z.number(),
  produto: produtoSchema,
});

export type VendaInput = z.infer<typeof vendaSchema>;
/** `url`: página do orçamento ou pedido criado. O PDF fica em `${url}/pdf`. */
export type VendaResult = { ok: true; url: string } | { error: string };

/**
 * Registra o que foi calculado na calculadora:
 *  - "orcamento": salva o orçamento como enviado, para o cliente decidir;
 *  - "venda": salva o orçamento já aprovado e cria o pedido, juntos.
 */
export async function registrarVenda(input: VendaInput): Promise<VendaResult> {
  const user = await verifySession();
  if (user.perfil !== "ADM" && user.perfil !== "VEN") {
    return { error: "Apenas vendedores e administradores podem vender." };
  }

  const parsed = vendaSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Dados inválidos." };
  const venda = parsed.data;

  const existente = await jaRegistrada(venda.chave);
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

  // O preço é sempre refeito aqui; o valor da tela só serve para conferência.
  const calculo =
    venda.produto.tipo === "dtf" ? itensDtf(venda.produto, config) : await itensCatalogo(venda.produto, config);
  if ("error" in calculo) return calculo;
  if (Math.abs(calculo.total - venda.totalCotado) > 0.001) {
    return { error: "Os preços mudaram desde que você abriu a calculadora. Recarregue a página e confira o valor." };
  }
  const desconto = new Prisma.Decimal(venda.desconto)
    .toDecimalPlaces(2)
    .plus(venda.primeiraCompra ? descontoPrimeiraCompra(calculo.total) : 0);
  if (desconto.greaterThan(calculo.total)) return { error: "O desconto é maior que o total." };

  const agora = new Date();
  const subtotal = new Prisma.Decimal(calculo.total);
  const frete = new Prisma.Decimal(venda.frete).toDecimalPlaces(2);
  const total = subtotal.minus(desconto).plus(frete);
  const observacoes = venda.observacoes || null;
  const vendida = venda.acao === "venda";

  try {
    const url = await prisma.$transaction(async (tx) => {
      if (venda.documento) {
        await tx.cliente.update({
          where: { id: cliente.id },
          data: { documento: venda.documento, tipo: venda.documento.length === 14 ? "PJ" : "PF" },
        });
      }
      const orcamento = await tx.orcamento.create({
        data: {
          numero: await proximoNumero(tx, "orcamento"),
          chaveVenda: venda.chave,
          clienteId: cliente.id,
          vendedorId: vendedor.id,
          status: vendida ? "APROVADO" : "ENVIADO",
          enviadoEm: agora,
          aprovadoEm: vendida ? agora : null,
          validadeDias: config?.validadeOrcamentoDias,
          prazoEntregaDias: venda.prazoDias,
          condicoesPagamento: venda.pagamento || null,
          observacoes,
          subtotal,
          desconto,
          frete,
          total,
          itens: { create: calculo.itens.map(({ item, custo }) => ({ ...item, ...custo })) },
        },
      });
      if (!vendida) return `/orcamentos/${orcamento.id}`;

      const pedido = await tx.pedido.create({
        data: {
          numero: await proximoNumero(tx, "pedido"),
          orcamentoId: orcamento.id,
          clienteId: cliente.id,
          vendedorId: vendedor.id,
          prazoEntrega: venda.prazoDias === null ? null : addBusinessDays(agora, venda.prazoDias),
          observacoes,
          total,
          itens: { create: calculo.itens.map(({ item }) => item) },
          etapas: { create: calculo.etapas.map((tipo, ordem) => ({ tipo, ordem })) },
        },
      });
      return `/pedidos/${pedido.id}`;
    });
    revalidatePath("/pedidos");
    revalidatePath("/orcamentos");
    revalidatePath("/producao");
    return { ok: true, url };
  } catch (e) {
    // Dois envios ao mesmo tempo: a chave única barra o segundo, que devolve o registro do primeiro.
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      const criado = await jaRegistrada(venda.chave);
      if (criado) return criado;
    }
    console.error("Erro ao registrar venda:", e);
    return { error: "Não foi possível salvar. Tente novamente." };
  }
}

async function jaRegistrada(chave: string): Promise<VendaResult | null> {
  const orcamento = await prisma.orcamento.findUnique({
    where: { chaveVenda: chave },
    select: { id: true, pedido: { select: { id: true } } },
  });
  if (!orcamento) return null;
  return { ok: true, url: orcamento.pedido ? `/pedidos/${orcamento.pedido.id}` : `/orcamentos/${orcamento.id}` };
}

type ItemVenda = {
  /** Campos comuns ao item do orçamento e ao do pedido. */
  item: {
    ordem: number;
    descricao: string;
    unidadeCalculo: UnidadeCalculo;
    larguraCm: number;
    alturaCm: number;
    quantidade: number;
    areaTotalM2: string;
    precoUnitario: string;
    precoTotal: number;
    materialId?: string;
    impressaoId?: string;
    acabamentoId?: string;
  };
  /** Campos que só o orçamento guarda. */
  custo: { custoTotal: string; margemPct: string; areaUnitariaM2?: string; aproveitamentoPct?: string };
};
type Calculo = { total: number; itens: ItemVenda[]; etapas: EtapaTipo[] } | { error: string };

function itensDtf({ itens }: z.infer<typeof dtfSchema>, config: ConfiguracaoSistema | null): Calculo {
  const calculo = calcularDtf(itens, precosDtf(config));
  if (!calculo) return { error: "Confira as medidas e as quantidades." };
  return {
    total: calculo.total,
    etapas: etapasDeProducao([{ unidadeCalculo: "BOBINA" }]),
    itens: itens.map((it, ordem) => ({
      item: {
        ordem,
        descricao: it.descricao || "Adesivo DTF",
        unidadeCalculo: "BOBINA",
        larguraCm: it.larguraCm,
        alturaCm: it.alturaCm,
        quantidade: it.quantidade,
        areaTotalM2: ((it.larguraCm * it.alturaCm * it.quantidade) / 10_000).toFixed(4),
        precoUnitario: (calculo.precosItens[ordem] / it.quantidade).toFixed(2),
        precoTotal: calculo.precosItens[ordem],
      },
      // O custo do DTF não é controlado pelo sistema.
      custo: { custoTotal: "0", margemPct: "0" },
    })),
  };
}

async function itensCatalogo(
  produto: Exclude<VendaInput["produto"], { tipo: "dtf" }>,
  config: ConfiguracaoSistema | null,
): Promise<Calculo> {
  const { larguraCm, alturaCm, quantidade, materialId, impressaoId, acabamentoId } = produto;
  const [material, impressao, acabamento] = await Promise.all([
    prisma.material.findFirst({ where: { id: materialId, ativo: true } }),
    prisma.tipoImpressao.findFirst({ where: { id: impressaoId, ativo: true } }),
    acabamentoId ? prisma.acabamento.findFirst({ where: { id: acabamentoId, ativo: true } }) : null,
  ]);
  if (!material || !impressao || (acabamentoId && !acabamento)) {
    return { error: "Material, impressão ou acabamento não está mais disponível. Recarregue a página." };
  }

  const r = calcularPorM2({
    larguraCm,
    alturaCm,
    quantidade,
    material: { id: material.id, precoM2: Number(material.precoM2), larguraBobinaCm: Number(material.larguraBobinaCm) },
    impressao: { id: impressao.id, precoM2: Number(impressao.precoM2) },
    acabamento: acabamento && {
      id: acabamento.id,
      precoM2: acabamento.precoM2 && Number(acabamento.precoM2),
      precoFixo: acabamento.precoFixo && Number(acabamento.precoFixo),
    },
    margemPct: produto.margemPct,
    margemMinimaPct: config ? Number(config.margemMinimaPct) : 20,
  });
  // Sem aproveitamento, o cálculo deixaria o material de fora do preço.
  if (r.aproveitamentoPct === 0) return { error: "Esta medida não cabe na largura da bobina do material." };

  const total = arredondarCentavos(r.precoTotal);
  const unidadeCalculo = produto.tipo === "m2" ? "METRO_QUADRADO" : "CARTELA";
  return {
    total,
    etapas: etapasDeProducao([{ unidadeCalculo, acabamento }]),
    itens: [
      {
        item: {
          ordem: 0,
          descricao: produto.tipo === "m2" ? "Adesivo" : `Cartela com ${produto.adesivosPorCartela} adesivos`,
          unidadeCalculo,
          larguraCm,
          alturaCm,
          quantidade,
          areaTotalM2: r.areaTotalM2.toFixed(4),
          precoUnitario: r.precoUnitario.toFixed(2),
          precoTotal: total,
          materialId,
          impressaoId,
          acabamentoId: acabamentoId ?? undefined,
        },
        custo: {
          custoTotal: r.custoTotal.toFixed(2),
          margemPct: r.margemPct.toFixed(2),
          areaUnitariaM2: r.areaUnitariaM2.toFixed(4),
          aproveitamentoPct: r.aproveitamentoPct.toFixed(2),
        },
      },
    ],
  };
}
