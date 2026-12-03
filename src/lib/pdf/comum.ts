import "server-only";
import type { ConfiguracaoSistema } from "@prisma/client";
import { lerLogo } from "@/lib/logo";
import type { OrcamentoPDFData } from "./orcamento-pdf";

/** Dados da empresa que aparecem no cabeçalho dos PDFs. */
export async function empresaParaPdf(config: ConfiguracaoSistema | null): Promise<OrcamentoPDFData["empresa"]> {
  return {
    nome: config?.empresaNome ?? "PrintLab",
    cnpj: config?.empresaCnpj,
    telefone: config?.empresaTelefone ?? "",
    email: config?.empresaEmail,
    endereco: config?.empresaEndereco,
    logoDataUrl: await lerLogo(),
  };
}

/** Responde com o PDF. `?download=1` força o download em vez de abrir no navegador. */
export function respostaPdf(
  buffer: Buffer,
  request: Request,
  { tipo, numero, cliente }: { tipo: "orcamento" | "pedido"; numero: number; cliente: string },
): Response {
  const slug = cliente
    .normalize("NFD")
    .replace(/[^\x00-\x7F]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 40);
  const filename = `${tipo}-${String(numero).padStart(4, "0")}-${slug}.pdf`;
  const disposicao = new URL(request.url).searchParams.get("download") === "1" ? "attachment" : "inline";

  return new Response(buffer as unknown as BodyInit, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `${disposicao}; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}
