/** CPF ou CNPJ sem pontuação. Os CNPJs novos podem ter letras. */
export function normalizarDocumento(valor: string): string {
  return valor.toUpperCase().replace(/[^0-9A-Z]/g, "");
}

/** Confere o formato de um documento já normalizado. */
export function documentoValido(documento: string): boolean {
  return /^\d{11}$/.test(documento) || /^[0-9A-Z]{12}\d{2}$/.test(documento);
}

export function formatarDocumento(valor: string): string {
  const d = normalizarDocumento(valor);
  if (d.length === 11) return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}`;
  if (d.length === 14) {
    return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}/${d.slice(8, 12)}-${d.slice(12)}`;
  }
  return valor;
}
