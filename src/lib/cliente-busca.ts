import type { Prisma } from "@prisma/client";
import { normalizarDocumento } from "@/lib/documento";
import { normalizarTelefone } from "@/lib/telefone";

/** Filtro por nome, telefone, WhatsApp ou documento, com ou sem máscara. */
export function filtroBuscaCliente(termo: string): Prisma.ClienteWhereInput {
  const nome = termo.trim();
  if (!nome) return {};
  const documento = normalizarDocumento(nome);
  const telefone = normalizarTelefone(nome);
  const OR: Prisma.ClienteWhereInput[] = [{ nome: { contains: nome, mode: "insensitive" } }];
  if (nome.replace(/\D/g, "").length >= 4) {
    OR.push(
      { telefone: { contains: telefone } },
      { whatsapp: { contains: telefone } },
      { documento: { contains: documento } },
    );
  }
  return { OR };
}
