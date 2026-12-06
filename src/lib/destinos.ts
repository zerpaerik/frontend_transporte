// Destino del viaje frente al tarifario de bonos. Si el destino no coincide con una tarifa, el bono
// del conductor queda en 0: se sugiere la tarifa más parecida (p. ej. "Lima Cercado" → CERCADO DE
// LIMA, "Chorilos" → CHORRILLOS) para que la persona la confirme. Es una comparación de texto
// determinista sobre una lista cerrada: no usa IA ni envía datos fuera.

const sinTildes = (s?: string) => (s || "").normalize("NFD").replace(/\p{M}/gu, "");

// La misma regla con la que el backend busca la tarifa del bono (comisiones.montoPara): si esto
// coincide, el bono se calcula; si no, queda en 0.
export const claveTarifa = (s?: string) => sinTildes(s).trim().toUpperCase();

const PALABRAS_VACIAS = new Set(["DE", "DEL", "LA", "LAS", "LOS", "EL", "Y"]);
export const palabras = (s?: string) =>
  sinTildes(s).toUpperCase().replace(/[^A-Z0-9]+/g, " ").trim().split(" ").filter((p) => p && !PALABRAS_VACIAS.has(p));

function distancia(a: string, b: string): number {
  const fila = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    let diag = fila[0];
    fila[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const arriba = fila[j];
      fila[j] = Math.min(fila[j] + 1, fila[j - 1] + 1, diag + (a[i - 1] === b[j - 1] ? 0 : 1));
      diag = arriba;
    }
  }
  return fila[b.length];
}

// Dos palabras se consideran iguales si son idénticas o, con 4 letras o más, difieren en un error de
// tipeo (80 % de parecido). Las palabras cortas deben ser exactas: "ATE" no se confunde con otra.
export const parecidas = (a: string, b: string) =>
  a === b || (Math.min(a.length, b.length) >= 4 && 1 - distancia(a, b) / Math.max(a.length, b.length) >= 0.8);

/** Parecido entre dos nombres de 0 a 1, sin importar el orden de las palabras, tildes ni artículos. */
export function similitud(a: string, b: string): number {
  const pa = palabras(a), pb = palabras(b);
  if (!pa.length || !pb.length) return 0;
  const usadas = new Set<number>();
  let iguales = 0;
  for (const x of pa) {
    const j = pb.findIndex((y, i) => !usadas.has(i) && parecidas(x, y));
    if (j >= 0) { usadas.add(j); iguales++; }
  }
  return (2 * iguales) / (pa.length + pb.length);
}

export const UMBRAL_SUGERENCIA = 0.75;

/**
 * ¿El destino está en el tarifario? Si no, la tarifa más parecida, solo cuando es clara: supera el
 * umbral y aventaja a la siguiente (con dos candidatas igual de parecidas no se sugiere ninguna).
 */
export function revisarDestino(destino: string, tarifario: string[]): { enTarifario: boolean; sugerencia: string | null } {
  const k = claveTarifa(destino);
  if (!k || tarifario.some((t) => claveTarifa(t) === k)) return { enTarifario: true, sugerencia: null };
  const puntajes = tarifario.map((t) => ({ t, p: similitud(destino, t) })).sort((x, y) => y.p - x.p);
  const [mejor, segunda] = puntajes;
  const clara = !!mejor && mejor.p >= UMBRAL_SUGERENCIA && (!segunda || mejor.p - segunda.p >= 0.1);
  return { enTarifario: false, sugerencia: clara ? mejor.t : null };
}
