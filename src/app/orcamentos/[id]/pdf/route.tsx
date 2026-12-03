import { notFound } from "next/navigation";
import { renderToBuffer } from "@react-pdf/renderer";
import { prisma } from "@/lib/prisma";
import { formatarTelefone } from "@/lib/telefone";
import { podeVer, verifySession } from "@/lib/session";
import { empresaParaPdf, respostaPdf } from "@/lib/pdf/comum";
import { OrcamentoPDF, type OrcamentoPDFData } from "@/lib/pdf/orcamento-pdf";

/**
 * Endpoint que renderiza o orçamento em PDF.
 *
 *   GET /orcamentos/[id]/pdf            → inline (abre no browser)
 *   GET /orcamentos/[id]/pdf?download=1 → force-download
 *
 * Renderiza server-side com @react-pdf/renderer (sem Chrome headless).
 */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const user = await verifySession();
  const { id } = await params;

  const o = await prisma.orcamento.findUnique({
    where: { id },
    include: {
      cliente: true,
      vendedor: { select: { nome: true } },
      itens: {
        orderBy: { ordem: "asc" },
        include: {
          material: { select: { nome: true } },
          impressao: { select: { nome: true } },
          acabamento: { select: { nome: true } },
        },
      },
    },
  });
  if (!o || !podeVer(user, o)) notFound();

  const config = await prisma.configuracaoSistema.findUnique({
    where: { id: "singleton" },
  });

  const data: OrcamentoPDFData = {
    numero: o.numero,
    criadoEm: o.criadoEm,
    validadeDias: o.validadeDias,
    prazoEntregaDias: o.prazoEntregaDias,
    observacoes: o.observacoes,
    condicoesPagamento: o.condicoesPagamento,
    subtotal: Number(o.subtotal),
    desconto: Number(o.desconto),
    frete: Number(o.frete),
    total: Number(o.total),
    cliente: {
      nome: o.cliente.nome,
      documento: o.cliente.documento,
      telefone: formatarTelefone(o.cliente.telefone),
      email: o.cliente.email,
    },
    vendedor: { nome: o.vendedor.nome },
    itens: o.itens.map((it) => ({
      descricao: it.descricao,
      larguraCm: Number(it.larguraCm),
      alturaCm: Number(it.alturaCm),
      quantidade: it.quantidade,
      precoUnitario: Number(it.precoUnitario),
      precoTotal: Number(it.precoTotal),
      material: it.material?.nome,
      impressao: it.impressao?.nome,
      acabamento: it.acabamento?.nome,
    })),
    empresa: await empresaParaPdf(config),
  };

  const buffer = await renderToBuffer(<OrcamentoPDF data={data} />);

  return respostaPdf(buffer, request, { tipo: "orcamento", numero: data.numero, cliente: data.cliente.nome });
}
