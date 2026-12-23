// Normalización y comparación de nombres. Lo usan la app y scripts/, por eso
// es un módulo JS sin dependencias.

/** Quita espacios sobrantes. */
export const limpiar = (s) => String(s ?? "").replace(/\s+/g, " ").trim();

/** Forma para comparar: sin tildes, en minúsculas, sin signos. */
export const clave = (s) =>
  limpiar(s).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();

const MINUSCULAS = new Set(["de", "del", "la", "las", "los", "y"]);

/** Corrige solo los nombres escritos TODO EN MAYÚSCULAS o todo en minúsculas. */
export function nombrePropio(s) {
  const t = limpiar(s);
  if (t !== t.toUpperCase() && t !== t.toLowerCase()) return t;
  return t
    .toLowerCase()
    .split(" ")
    .map((p, i) => (i > 0 && MINUSCULAS.has(p) ? p : p.charAt(0).toUpperCase() + p.slice(1)))
    .join(" ");
}

/** Cantidad de letras que hay que cambiar para pasar de un texto al otro. */
export function distancia(a, b) {
  const m = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) m[0][j] = j;
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++)
      m[i][j] = Math.min(m[i - 1][j] + 1, m[i][j - 1] + 1, m[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return m[a.length][b.length];
}

/** Apellidos compatibles: misma primera palabra, o a una letra de diferencia. */
export function apellidosCompatibles(a, b) {
  const x = clave(a), y = clave(b);
  return x.split(" ")[0] === y.split(" ")[0] || distancia(x, y) <= 1;
}

/**
 * Compara dos nombres de pila:
 *   "igual"    mismo nombre
 *   "prefijo"  uno contiene al otro desde el principio ("Juan" / "Juan Pablo")
 *   "parecido" hasta dos letras de diferencia
 *   null       distintos
 */
export function compararNombres(a, b) {
  const x = clave(a), y = clave(b);
  if (x === y) return "igual";
  const tx = x.split(" "), ty = y.split(" ");
  if (tx.every((p, k) => ty[k] === p) || ty.every((p, k) => tx[k] === p)) return "prefijo";
  return distancia(x, y) <= 2 ? "parecido" : null;
}

/**
 * De una lista de alumnos de una familia, el que se llama igual (o "Juan" /
 * "Juan Pablo"). Si hay dudas, ninguno.
 * @template {{ nombre: string, apellido: string }} T
 * @param {T[]} lista
 * @param {string} nombre
 * @param {string} apellido
 * @returns {T | null}
 */
export function elegirPorNombre(lista, nombre, apellido) {
  const comparados = lista
    .filter((a) => apellidosCompatibles(a.apellido, apellido))
    .map((a) => ({ a, tipo: compararNombres(a.nombre, nombre) }));
  const iguales = comparados.filter((x) => x.tipo === "igual");
  if (iguales.length) return (iguales.find((x) => clave(x.a.apellido) === clave(apellido)) ?? iguales[0]).a;
  const prefijos = comparados.filter((x) => x.tipo === "prefijo");
  return prefijos.length === 1 ? prefijos[0].a : null;
}

/** Lleva un teléfono argentino a 10 dígitos (característica + número) cuando se puede. */
export function telefonoCanonico(s) {
  let d = String(s ?? "").replace(/\D/g, "");
  if (d.startsWith("54") && d.length >= 12) d = d.slice(2);
  if (d.startsWith("9") && d.length === 11) d = d.slice(1);
  if (d.startsWith("0")) d = d.slice(1);
  if (d.length === 12 && d.slice(3, 5) === "15") d = d.slice(0, 3) + d.slice(5);
  if (d.length === 12 && d.slice(4, 6) === "15") d = d.slice(0, 4) + d.slice(6);
  if (d.length === 9 && d.startsWith("15")) d = "381" + d.slice(2);
  if (d.length === 7) d = "381" + d;
  return d;
}
