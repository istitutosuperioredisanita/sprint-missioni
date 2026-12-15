/** Data restituita dal backend (LocalDateTime ISO, o array [a, m, g, ...]) come Date locale senza ora. */
export function fromServerDate(value: unknown): Date | null {
  if (Array.isArray(value) && value.length >= 3) {
    return new Date(Number(value[0]), Number(value[1]) - 1, Number(value[2]));
  }
  if (typeof value === 'string') {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
    if (m) return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  }
  if (typeof value === 'number') {
    const d = new Date(value);
    return new Date(d.getFullYear(), d.getMonth(), d.getDate());
  }
  return null;
}

/**
 * Data per il backend senza fuso orario (aaaa-mm-ggT00:00:00),
 * altrimenti il server la salva un giorno prima.
 */
export function toServerDate(date: Date | null | undefined): string | null {
  if (!date) return null;
  const p = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${p(date.getMonth() + 1)}-${p(date.getDate())}T00:00:00`;
}
