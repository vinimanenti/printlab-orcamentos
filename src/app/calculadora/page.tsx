import { verifySession } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import { precosDtf } from "@/lib/dtf";
import { AppHeader } from "@/components/app-header";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PageHeader } from "@/components/page-header";
import { CalculadoraForm } from "./calculadora-form";
import { CartelaForm } from "./cartela-form";
import { DtfForm } from "./dtf-form";

export const metadata = { title: "Calculadora" };

export default async function CalculadoraPage({
  searchParams,
}: {
  searchParams: Promise<{ tipo?: string | string[] }>;
}) {
  const user = await verifySession();
  const { tipo } = await searchParams;
  const abaInicial = tipo === "dtf" || tipo === "cartela" ? tipo : "m2";

  const [materiaisRaw, impressoesRaw, acabamentosRaw, config, vendedores] = await Promise.all([
    prisma.material.findMany({ where: { ativo: true }, orderBy: { nome: "asc" } }),
    prisma.tipoImpressao.findMany({ where: { ativo: true }, orderBy: { nome: "asc" } }),
    prisma.acabamento.findMany({ where: { ativo: true }, orderBy: { nome: "asc" } }),
    prisma.configuracaoSistema.findUnique({ where: { id: "singleton" } }),
    // O ADM pode registrar a venda em nome de outro vendedor.
    user.perfil === "ADM"
      ? prisma.user.findMany({
          where: { ativo: true, perfil: { in: ["ADM", "VEN"] } },
          orderBy: { nome: "asc" },
          select: { id: true, nome: true },
        })
      : [],
  ]);

  const materiais = materiaisRaw.map((m) => ({
    id: m.id,
    nome: m.nome,
    precoM2: Number(m.precoM2),
    larguraBobinaCm: Number(m.larguraBobinaCm),
  }));
  const impressoes = impressoesRaw.map((i) => ({
    id: i.id,
    nome: i.nome,
    precoM2: Number(i.precoM2),
  }));
  const acabamentos = acabamentosRaw.map((a) => ({
    id: a.id,
    nome: a.nome,
    precoM2: a.precoM2 ? Number(a.precoM2) : null,
    precoFixo: a.precoFixo ? Number(a.precoFixo) : null,
  }));

  const margemMinimaPct = config ? Number(config.margemMinimaPct) : 20;
  const empresaNome = config?.empresaNome ?? "PrintLab";

  const venda =
    user.perfil === "ADM" || user.perfil === "VEN" ? { vendedores, usuarioId: user.id } : null;

  return (
    <div className="min-h-screen">
      <AppHeader user={user} breadcrumbs={[{ label: "Calculadora" }]} />

      <main className="mx-auto max-w-6xl px-4 sm:px-6 py-8 space-y-6">
        <PageHeader
          eyebrow="Cotação rápida"
          title="Calculadora de adesivos"
          description="Por medida, por cartela ou DTF. Resultado ao vivo com texto pronto para WhatsApp."
        />
        <Tabs key={abaInicial} defaultValue={abaInicial} className="space-y-4">
          <TabsList className="h-auto flex-wrap">
            <TabsTrigger value="m2">Por medida (m²)</TabsTrigger>
            <TabsTrigger value="cartela">Por cartela</TabsTrigger>
            <TabsTrigger value="dtf">DTF</TabsTrigger>
          </TabsList>
          <TabsContent value="m2">
            <CalculadoraForm
              materiais={materiais}
              impressoes={impressoes}
              acabamentos={acabamentos}
              margemMinimaPct={margemMinimaPct}
              empresaNome={empresaNome}
              venda={venda}
            />
          </TabsContent>
          <TabsContent value="cartela">
            <CartelaForm
              materiais={materiais}
              impressoes={impressoes}
              acabamentos={acabamentos}
              margemMinimaPct={margemMinimaPct}
              empresaNome={empresaNome}
              venda={venda}
            />
          </TabsContent>
          <TabsContent value="dtf" keepMounted>
            <DtfForm
              pricing={precosDtf(config)}
              empresaNome={empresaNome}
              podeEditarPrecos={user.perfil === "ADM"}
              venda={venda}
            />
          </TabsContent>
        </Tabs>
      </main>
    </div>
  );
}
