"use client";

import { useRef, useState, useTransition } from "react";
import { Search, UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  buscarClientes,
  cadastrarClienteRapido,
  type ClienteResumo,
  type TelefoneDuplicado,
} from "@/lib/actions/clientes";
import { formatarTelefone } from "@/lib/telefone";

/** Escolhe um cliente buscando por nome ou telefone, ou cadastra um novo sem sair da tela. */
export function ClientePicker({
  value,
  onChange,
}: {
  value: ClienteResumo | null;
  onChange: (cliente: ClienteResumo | null) => void;
}) {
  const [termo, setTermo] = useState("");
  const [resultados, setResultados] = useState<ClienteResumo[] | null>(null);
  const [erroBusca, setErroBusca] = useState(false);
  const [novo, setNovo] = useState(false);
  const espera = useRef<ReturnType<typeof setTimeout>>(undefined);
  const pedidoAtual = useRef(0);

  function buscar(texto: string, atraso: number) {
    setTermo(texto);
    clearTimeout(espera.current);
    const pedido = ++pedidoAtual.current;
    espera.current = setTimeout(async () => {
      try {
        const lista = await buscarClientes(texto);
        // Uma resposta atrasada não pode substituir a busca mais recente.
        if (pedido !== pedidoAtual.current) return;
        setResultados(lista);
        setErroBusca(false);
      } catch {
        if (pedido === pedidoAtual.current) setErroBusca(true);
      }
    }, atraso);
  }

  function escolher(cliente: ClienteResumo) {
    onChange(cliente);
    setNovo(false);
    setTermo("");
    setResultados(null);
  }

  if (value) {
    return (
      <div className="flex items-center justify-between gap-3 rounded-lg border px-3 py-2">
        <div className="min-w-0">
          <p className="truncate font-medium">{value.nome}</p>
          <p className="text-xs text-muted-foreground tabular-nums">{formatarTelefone(value.telefone)}</p>
        </div>
        <Button type="button" variant="ghost" size="sm" onClick={() => onChange(null)}>
          Trocar
        </Button>
      </div>
    );
  }

  if (novo) return <NovoCliente nomeInicial={termo} onPronto={escolher} onCancelar={() => setNovo(false)} />;

  return (
    <div className="space-y-2">
      <div className="relative">
        <Search className="absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          aria-label="Buscar cliente por nome ou telefone"
          placeholder="Buscar por nome ou telefone"
          autoComplete="off"
          className="pl-8"
          value={termo}
          onChange={(e) => buscar(e.target.value, 250)}
          onFocus={() => resultados === null && buscar(termo, 0)}
        />
      </div>
      {erroBusca && (
        <p role="alert" className="text-sm text-destructive">
          Não foi possível buscar os clientes. Tente novamente.
        </p>
      )}
      {resultados !== null && (
        <ul className="max-h-48 divide-y overflow-y-auto rounded-lg border">
          {resultados.map((c) => (
            <li key={c.id}>
              <button
                type="button"
                className="flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-sm hover:bg-muted focus-visible:bg-muted focus-visible:outline-none"
                onClick={() => escolher(c)}
              >
                <span className="truncate">{c.nome}</span>
                <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
                  {formatarTelefone(c.telefone)}
                </span>
              </button>
            </li>
          ))}
          {resultados.length === 0 && (
            <li className="px-3 py-2 text-sm text-muted-foreground">Nenhum cliente encontrado.</li>
          )}
        </ul>
      )}
      <Button type="button" variant="outline" size="sm" onClick={() => setNovo(true)}>
        <UserPlus className="size-4" /> Cadastrar cliente
      </Button>
    </div>
  );
}

function NovoCliente({
  nomeInicial,
  onPronto,
  onCancelar,
}: {
  nomeInicial: string;
  onPronto: (cliente: ClienteResumo) => void;
  onCancelar: () => void;
}) {
  // Quem buscou por telefone e não achou já tem o telefone digitado.
  const buscouTelefone = /^[\d\s()+-]+$/.test(nomeInicial);
  const [nome, setNome] = useState(buscouTelefone ? "" : nomeInicial);
  const [telefone, setTelefone] = useState(buscouTelefone ? nomeInicial : "");
  const [erro, setErro] = useState("");
  const [duplicado, setDuplicado] = useState<TelefoneDuplicado>();
  const [pending, startTransition] = useTransition();

  function salvar(confirmarTelefone?: string) {
    startTransition(async () => {
      try {
        const r = await cadastrarClienteRapido({ nome, telefone, confirmarTelefone });
        if ("ok" in r) return onPronto(r.cliente);
        setErro(r.error);
        setDuplicado(r.duplicado);
      } catch {
        setErro("Não foi possível salvar o cliente. Tente novamente.");
      }
    });
  }

  return (
    <div className="space-y-3 rounded-lg border p-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="novo-cliente-nome">Nome</Label>
          <Input id="novo-cliente-nome" value={nome} onChange={(e) => setNome(e.target.value)} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="novo-cliente-telefone">WhatsApp</Label>
          <Input
            id="novo-cliente-telefone"
            inputMode="tel"
            placeholder="(11) 98765-4321"
            value={telefone}
            onChange={(e) => {
              setTelefone(e.target.value);
              setDuplicado(undefined);
              setErro("");
            }}
          />
        </div>
      </div>
      {erro && (
        <p role="alert" className="text-sm text-destructive">
          {erro}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        {duplicado ? (
          <>
            <Button type="button" size="sm" onClick={() => onPronto(duplicado.cliente)}>
              Usar {duplicado.cliente.nome}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={pending}
              onClick={() => salvar(duplicado.telefone)}
            >
              Cadastrar mesmo assim
            </Button>
          </>
        ) : (
          <Button type="button" size="sm" disabled={pending} onClick={() => salvar()}>
            {pending ? "Salvando…" : "Salvar cliente"}
          </Button>
        )}
        <Button type="button" size="sm" variant="ghost" onClick={onCancelar}>
          Voltar à busca
        </Button>
      </div>
    </div>
  );
}
