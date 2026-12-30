/**
 * Artículos del blog que tienen versión en los dos idiomas: [slug en español, slug en inglés].
 *
 * Van aquí y no en el frontmatter porque el panel lo reescribe al publicar y borraría un campo
 * que no conoce. Al publicar una traducción, agrega su pareja.
 */
const PAREJAS: Array<[es: string, en: string]> = [
  ['facturacion-electronica-dgi-panama', 'electronic-invoicing-dgi-panama'],
  ['sistema-minimarket-panama', 'minimarket-pos-system-panama'],
  ['comisiones-salon-de-belleza-panama', 'salon-commissions-panama'],
];

// Slugs publicados. Si desde el panel se despublica una de las dos versiones, la pareja deja de
// contar y nadie enlaza a una página que ya no existe.
const archivos = import.meta.glob<string>('../content/blog/**/*.md', { query: '?raw', import: 'default', eager: true });
const publicados = new Set(
  Object.values(archivos)
    .map((md) => md.split(/^---\s*$/m)[1] ?? '')
    .filter((fm) => !/^draft:\s*true\s*$/m.test(fm))
    .map((fm) => fm.match(/^slug:\s*["']?([^"'\s]+)/m)?.[1]),
);

const ARTICULO = /^\/(en\/)?blog\/([a-z0-9-]+)(\/?)$/;

/** ¿La ruta es la de un artículo (no la del índice del blog)? */
export function esArticulo(path: string): boolean {
  return ARTICULO.test(path);
}

/** Ruta del mismo artículo en el otro idioma, o null si no tiene traducción publicada. */
export function articuloTraducido(path: string): string | null {
  const m = path.match(ARTICULO);
  if (!m) return null;
  const [, en, slug, barra] = m;
  const pareja = PAREJAS.find((p) => p[en ? 1 : 0] === slug);
  if (!pareja || !pareja.every((s) => publicados.has(s))) return null;
  return en ? `/blog/${pareja[0]}${barra}` : `/en/blog/${pareja[1]}${barra}`;
}
