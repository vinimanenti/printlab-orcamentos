import type { EtapaTipo, UnidadeCalculo } from "@prisma/client";

/** Etapas de produção necessárias, conforme os itens e os acabamentos usados. */
export function etapasDeProducao(
  itens: { unidadeCalculo: UnidadeCalculo; acabamento?: { nome: string } | null }[],
): EtapaTipo[] {
  // Só o DTF é vendido por bobina.
  if (itens.every((it) => it.unidadeCalculo === "BOBINA")) return ["IMPRESSAO", "RECORTE", "EMBALAGEM"];

  const usa = (...termos: string[]) =>
    itens.some((it) => termos.some((termo) => it.acabamento?.nome.toLowerCase().includes(termo)));
  const etapas: EtapaTipo[] = ["IMPRESSAO"];
  if (usa("corte")) etapas.push("RECORTE");
  if (usa("laminação", "laminacao")) etapas.push("LAMINACAO");
  if (usa("resina")) etapas.push("RESINA");
  etapas.push("ACABAMENTO", "EMBALAGEM");
  return etapas;
}
