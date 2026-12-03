"use server";

import { revalidatePath } from "next/cache";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { verifySession } from "@/lib/session";
import { dtfPricingSchema } from "@/lib/dtf-config";

export type DtfActionResult = { ok: true } | { error: string };

export async function salvarPrecosDtf(
  _prev: DtfActionResult | undefined,
  formData: FormData,
): Promise<DtfActionResult> {
  const user = await verifySession();
  if (user.perfil !== "ADM") {
    return { error: "Apenas administradores podem alterar os preços DTF." };
  }

  const parsed = dtfPricingSchema.safeParse({
    a4: formData.get("a4"),
    a3: formData.get("a3"),
    metro: formData.get("metro"),
  });
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Preços inválidos." };
  }

  const data = {
    dtfPrecoA4: new Prisma.Decimal(parsed.data.a4),
    dtfPrecoA3: new Prisma.Decimal(parsed.data.a3),
    dtfPrecoMetro: new Prisma.Decimal(parsed.data.metro),
  };
  try {
    await prisma.configuracaoSistema.upsert({
      where: { id: "singleton" },
      update: data,
      create: { id: "singleton", empresaNome: "PrintLab", empresaTelefone: "", ...data },
    });
  } catch {
    return { error: "Não foi possível salvar os preços. Tente novamente." };
  }

  revalidatePath("/configuracoes/dtf");
  revalidatePath("/calculadora");
  return { ok: true };
}
