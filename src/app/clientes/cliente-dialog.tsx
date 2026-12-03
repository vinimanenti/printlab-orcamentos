"use client";

import { startTransition, useState, useActionState } from "react";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { formatarDocumento } from "@/lib/documento";
import type { EnderecoDados } from "@/lib/endereco";
import { formatarTelefone } from "@/lib/telefone";
import { salvarCliente, type ClienteActionResult } from "@/lib/actions/clientes";

export type ClienteDialogData = {
  id: string;
  tipo: "PF" | "PJ";
  nome: string;
  documento: string | null;
  email: string | null;
  telefone: string;
  whatsapp: string | null;
  observacoes: string | null;
  ativo: boolean;
  endereco: EnderecoDados | null;
};

const camposEndereco = [
  { name: "cep", label: "CEP", maxLength: 10, className: "col-span-2" },
  { name: "logradouro", label: "Rua", maxLength: 150, className: "col-span-4" },
  { name: "numero", label: "Número", maxLength: 20, className: "col-span-2" },
  { name: "complemento", label: "Complemento", maxLength: 100, className: "col-span-4" },
  { name: "bairro", label: "Bairro", maxLength: 100, className: "col-span-6" },
  { name: "cidade", label: "Cidade", maxLength: 100, className: "col-span-4" },
  { name: "uf", label: "UF", maxLength: 2, className: "col-span-2" },
] as const;

export function ClienteDialog({
  cliente,
  variant = "edit",
}: {
  cliente?: ClienteDialogData;
  variant?: "new" | "edit";
}) {
  const [open, setOpen] = useState(false);
  const [tipo, setTipo] = useState<"PF" | "PJ">(cliente?.tipo ?? "PF");
  const [ativo, setAtivo] = useState(cliente?.ativo ?? true);
  const [state, action, pending] = useActionState<ClienteActionResult | undefined, FormData>(
    async (prev, formData) => {
      const r = await salvarCliente(prev, formData);
      if (r && "ok" in r) {
        toast.success(cliente ? "Cliente atualizado" : "Cliente criado");
        setOpen(false);
      }
      return r;
    },
    undefined,
  );

  return (
    <>
      {variant === "new" ? (
        <Button onClick={() => setOpen(true)}>
          <Plus className="size-4" /> Novo cliente
        </Button>
      ) : (
        <Button variant="ghost" size="sm" onClick={() => setOpen(true)}>
          Editar
        </Button>
      )}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{cliente ? "Editar cliente" : "Novo cliente"}</DialogTitle>
            <DialogDescription>
              Dados básicos para gerar orçamentos e contato.
            </DialogDescription>
          </DialogHeader>

          {/* onSubmit em vez de action: o React limparia os campos quando o servidor recusa os dados. */}
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              const formData = new FormData(e.currentTarget);
              startTransition(() => action(formData));
            }}
          >
            {state && "error" in state && state.duplicado && (
              <input type="hidden" name="confirmarTelefone" value={state.duplicado.telefone} />
            )}
            {cliente && <input type="hidden" name="id" value={cliente.id} />}

            <div className="grid grid-cols-3 gap-3">
              <div className="space-y-1.5">
                <Label>Tipo</Label>
                <Select
                  value={tipo}
                  onValueChange={(v) => v && setTipo(v as "PF" | "PJ")}
                  items={{ PF: "Pessoa física", PJ: "Empresa" }}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="PF">Pessoa física</SelectItem>
                    <SelectItem value="PJ">Empresa</SelectItem>
                  </SelectContent>
                </Select>
                <input type="hidden" name="tipo" value={tipo} />
              </div>
              <div className="col-span-2 space-y-1.5">
                <Label htmlFor="nome">{tipo === "PJ" ? "Razão social" : "Nome"}</Label>
                <Input
                  id="nome"
                  name="nome"
                  required
                  defaultValue={cliente?.nome}
                  placeholder={tipo === "PJ" ? "ex: PrintLab LTDA" : "ex: Maria Silva"}
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="documento">{tipo === "PJ" ? "CNPJ" : "CPF"}</Label>
                <Input
                  id="documento"
                  name="documento"
                  defaultValue={formatarDocumento(cliente?.documento ?? "")}
                  placeholder={tipo === "PJ" ? "00.000.000/0000-00" : "000.000.000-00"}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="email">E-mail</Label>
                <Input
                  id="email"
                  name="email"
                  type="email"
                  defaultValue={cliente?.email ?? ""}
                  placeholder="ex: maria@email.com"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="telefone">Telefone</Label>
                <Input
                  id="telefone"
                  name="telefone"
                  required
                  inputMode="tel"
                  defaultValue={formatarTelefone(cliente?.telefone ?? "")}
                  placeholder="(11) 98765-4321"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="whatsapp">WhatsApp</Label>
                <Input
                  id="whatsapp"
                  name="whatsapp"
                  inputMode="tel"
                  defaultValue={formatarTelefone(cliente?.whatsapp ?? "")}
                  placeholder="(11) 98765-4321"
                />
                <p className="text-xs text-muted-foreground">
                  Se vazio, usa o telefone.
                </p>
              </div>
            </div>

            <fieldset className="space-y-3">
              <legend className="mb-2 font-medium">Endereço de entrega (opcional)</legend>
              <div className="grid grid-cols-6 gap-3">
                {camposEndereco.map((c) => (
                  <div key={c.name} className={`space-y-1.5 ${c.className}`}>
                    <Label htmlFor={c.name}>{c.label}</Label>
                    <Input
                      id={c.name}
                      name={c.name}
                      maxLength={c.maxLength}
                      defaultValue={cliente?.endereco?.[c.name] ?? ""}
                    />
                  </div>
                ))}
              </div>
            </fieldset>

            <div className="space-y-1.5">
              <Label htmlFor="observacoes">Observações</Label>
              <Textarea
                id="observacoes"
                name="observacoes"
                rows={3}
                defaultValue={cliente?.observacoes ?? ""}
                placeholder="Notas comerciais ou internas"
              />
            </div>

            {cliente && (
              <div className="flex items-center justify-between rounded-md border p-3">
                <div>
                  <Label htmlFor="ativo" className="cursor-pointer">
                    Cliente ativo
                  </Label>
                  <p className="text-xs text-muted-foreground">
                    Inativos não aparecem em listas padrão.
                  </p>
                </div>
                <Switch id="ativo" name="ativo" checked={ativo} onCheckedChange={setAtivo} />
              </div>
            )}
            {!cliente && <input type="hidden" name="ativo" value="true" />}

            {state && "error" in state ? (
              <p className="text-sm text-destructive" role="alert">
                {state.error}
              </p>
            ) : null}

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                Cancelar
              </Button>
              <Button type="submit" disabled={pending}>
                {pending
                  ? "Salvando…"
                  : state && "error" in state && state.duplicado
                    ? "Salvar mesmo assim"
                    : "Salvar"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
