import { notFound } from "next/navigation";
import { renderToBuffer } from "@react-pdf/renderer";
import { prisma } from "@/lib/prisma";
import { podeVer, verifySession } from "@/lib/session";
import { formatarEndereco } from "@/lib/endereco";
import { formatarTelefone } from "@/lib/telefone";
import { empresaParaPdf, respostaPdf } from "@/lib/pdf/comum";
import { OrcamentoPDF } from "@/lib/pdf/orcamento-pdf";

/** PDF do pedido, com os dados da empresa e do cliente. */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await verifySession();
  const { id } = await params;

  const [p, config] = await Promise.all([
    prisma.pedido.findUnique({
      where: { id },
      include: {
        cliente: { include: { enderecos: { where: { principal: true }, take: 1 } } },
        vendedor: { select: { nome: true } },
        orcamento: { select: { subtotal: true, desconto: true, frete: true, condicoesPagamento: true } },
        itens: {
          orderBy: { ordem: "asc" },
          include: {
            material: { select: { nome: true } },
            impressao: { select: { nome: true } },
            acabamento: { select: { nome: true } },
          },
        },
      },
    }),
    prisma.configuracaoSistema.findUnique({ where: { id: "singleton" } }),
  ]);
  if (!p || !podeVer(user, p)) notFound();

  const endereco = p.cliente.enderecos[0];
  const buffer = await renderToBuffer(
    <OrcamentoPDF
      data={{
        pedido: { prazoEntrega: p.prazoEntrega },
        numero: p.numero,
        criadoEm: p.criadoEm,
        validadeDias: 0,
        prazoEntregaDias: null,
        observacoes: p.observacoes,
        condicoesPagamento: p.orcamento.condicoesPagamento,
        subtotal: Number(p.orcamento.subtotal),
        desconto: Number(p.orcamento.desconto),
        frete: Number(p.orcamento.frete),
        total: Number(p.total),
        cliente: {
          nome: p.cliente.nome,
          documento: p.cliente.documento,
          telefone: formatarTelefone(p.cliente.telefone),
          email: p.cliente.email,
          endereco: endereco ? formatarEndereco(endereco) : null,
        },
        vendedor: p.vendedor,
        itens: p.itens.map((it) => ({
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
      }}
    />,
  );
  return respostaPdf(buffer, request, { tipo: "pedido", numero: p.numero, cliente: p.cliente.nome });
}
