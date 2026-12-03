"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { verifySession } from "@/lib/session";
import { converterLogo } from "@/lib/logo";

export type EmpresaActionResult = { ok: true } | { error: string };

const schema = z.object({
  // Dados que aparecem no PDF e nos cabeçalhos do sistema
  empresaNome: z.string().trim().min(1, "Nome da empresa obrigatório.").max(120),
  empresaCnpj: z.string().trim().max(30).optional().or(z.literal("")),
  empresaTelefone: z.string().trim().min(8, "Telefone obrigatório.").max(30),
  empresaEmail: z.union([z.email("E-mail inválido"), z.literal("")]).optional(),
  empresaEndereco: z.string().trim().max(300).optional().or(z.literal("")),

  // Regras do sistema
  margemMinimaPct: z.coerce.number().min(0).max(100),
  prefixoOrcamento: z.string().trim().min(1).max(8).regex(/^[A-Z0-9-]+$/i, "Use apenas letras, números ou hífen."),
  prefixoPedido: z.string().trim().min(1).max(8).regex(/^[A-Z0-9-]+$/i, "Use apenas letras, números ou hífen."),
  validadeOrcamentoDias: z.coerce.number().int().min(1).max(365),
  validadeAprovacaoDias: z.coerce.number().int().min(1).max(90),
});

export async function salvarEmpresa(
  _prev: EmpresaActionResult | undefined,
  formData: FormData,
): Promise<EmpresaActionResult> {
  const user = await verifySession();
  if (user.perfil !== "ADM") {
    return { error: "Apenas administradores podem editar a empresa." };
  }

  const parsed = schema.safeParse({
    empresaNome: formData.get("empresaNome"),
    empresaCnpj: formData.get("empresaCnpj") ?? "",
    empresaTelefone: formData.get("empresaTelefone"),
    empresaEmail: formData.get("empresaEmail") ?? "",
    empresaEndereco: formData.get("empresaEndereco") ?? "",
    margemMinimaPct: formData.get("margemMinimaPct"),
    prefixoOrcamento: formData.get("prefixoOrcamento"),
    prefixoPedido: formData.get("prefixoPedido"),
    validadeOrcamentoDias: formData.get("validadeOrcamentoDias"),
    validadeAprovacaoDias: formData.get("validadeAprovacaoDias"),
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Dados inválidos" };
  }
  const d = parsed.data;

  try {
    await prisma.configuracaoSistema.upsert({
      where: { id: "singleton" },
      update: {
        empresaNome: d.empresaNome,
        empresaCnpj: d.empresaCnpj || null,
        empresaTelefone: d.empresaTelefone,
        empresaEmail: d.empresaEmail || null,
        empresaEndereco: d.empresaEndereco || null,
        margemMinimaPct: new Prisma.Decimal(d.margemMinimaPct.toFixed(2)),
        prefixoOrcamento: d.prefixoOrcamento.toUpperCase(),
        prefixoPedido: d.prefixoPedido.toUpperCase(),
        validadeOrcamentoDias: d.validadeOrcamentoDias,
        validadeAprovacaoDias: d.validadeAprovacaoDias,
      },
      create: {
        id: "singleton",
        empresaNome: d.empresaNome,
        empresaCnpj: d.empresaCnpj || null,
        empresaTelefone: d.empresaTelefone,
        empresaEmail: d.empresaEmail || null,
        empresaEndereco: d.empresaEndereco || null,
        margemMinimaPct: new Prisma.Decimal(d.margemMinimaPct.toFixed(2)),
        prefixoOrcamento: d.prefixoOrcamento.toUpperCase(),
        prefixoPedido: d.prefixoPedido.toUpperCase(),
        validadeOrcamentoDias: d.validadeOrcamentoDias,
        validadeAprovacaoDias: d.validadeAprovacaoDias,
      },
    });
    // Tudo que depende da config precisa revalidar
    revalidatePath("/configuracoes/empresa");
    revalidatePath("/calculadora");
    revalidatePath("/orcamentos");
    revalidatePath("/orcamentos/novo");
    revalidatePath("/aprovacao", "layout");
    return { ok: true };
  } catch {
    return { error: "Erro ao salvar dados da empresa." };
  }
}

// ============= LOGO DA EMPRESA =============

const LOGO_MAX_BYTES = 2 * 1024 * 1024;

/**
 * Salva a logo da empresa, que substitui o desenho padrão (Print ●●●● Lab) no PDF.
 * Aceita SVG, PNG, JPG ou WebP até 2MB. Fica no banco, para valer em qualquer ambiente.
 */
export async function salvarLogoEmpresa(formData: FormData): Promise<EmpresaActionResult> {
  const user = await verifySession();
  if (user.perfil !== "ADM") {
    return { error: "Apenas administradores podem alterar a logo." };
  }

  const file = formData.get("logo");
  if (!(file instanceof File) || file.size === 0) return { error: "Selecione um arquivo." };
  if (file.size > LOGO_MAX_BYTES) return { error: "O logo pode ter até 2MB." };

  let dataUrl: string;
  try {
    dataUrl = await converterLogo(file);
  } catch (e) {
    console.error("Erro ao converter logo:", e);
    return { error: "Não foi possível ler a imagem. Confira o arquivo e tente novamente." };
  }

  try {
    await prisma.empresaLogo.upsert({
      where: { id: "singleton" },
      update: { dataUrl },
      create: { dataUrl },
    });
  } catch (e) {
    console.error("Erro ao salvar logo:", e);
    return { error: "Erro ao salvar o logo. Tente novamente." };
  }
  revalidatePath("/configuracoes/empresa");
  return { ok: true };
}

/** Remove a logo personalizada. O PDF volta a usar o desenho padrão. */
export async function removerLogoEmpresa(): Promise<EmpresaActionResult> {
  const user = await verifySession();
  if (user.perfil !== "ADM") {
    return { error: "Apenas administradores podem alterar a logo." };
  }
  await prisma.empresaLogo.deleteMany();
  revalidatePath("/configuracoes/empresa");
  return { ok: true };
}
