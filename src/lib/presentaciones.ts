/**
 * presentaciones.ts — el copy de las páginas de cada vertical (/verticales/<slug>).
 *
 * Fuente única: el panel (content/presentaciones/<slug>.json), expuesto como JSON
 * público en ?r=presentations/json. Igual que catalog.ts: se lee en BUILD-TIME desde el
 * endpoint y, si no responde (panel caído, sin red en CI), cae a la copia de respaldo
 * src/data/presentaciones.json, que el botón "Publicar al sitio" del panel mantiene al día.
 *
 * El JSON se valida con zod. Un producto `publicado` que no valida ROMPE el build: es
 * preferible a desplegar una página a medias. Uno en borrador que no valida solo avisa.
 *
 * Para apuntar a otro endpoint en build: PUBLIC_PRESENTACIONES_URL en el entorno.
 */

import { z } from 'astro/zod';
import fallback from '../data/presentaciones.json';

const ENDPOINT = import.meta.env.PUBLIC_PRESENTACIONES_URL || 'https://panel.suitehub.net/?r=presentations/json';
const SITIO = 'https://suitehub.net';

/** Texto plano o partido para resaltar una parte: { antes, destacado, despues }. */
const Partes = z.union([
  z.string(),
  z.object({ antes: z.string().default(''), destacado: z.string().default(''), despues: z.string().default('') }),
]);

const Item = z.object({ icono: z.string(), titulo: z.string().min(1), texto: z.string().default('') });

/**
 * Una pantalla del recorrido. `tipo` elige el marco: desktop y tablet en navegador,
 * movil en teléfono, ticket como papel angosto. `grupo` abre un subtítulo cuando cambia
 * respecto a la anterior.
 */
const Captura = z.object({
  imagen: z.string().min(1),
  tipo: z.enum(['desktop', 'movil', 'ticket', 'tablet']),
  grupo: z.string().optional(),
  ancho: z.number().int().positive(),
  alto: z.number().int().positive(),
  titulo: z.string().min(1),
  texto: z.string().default(''),
  puntos: z.array(z.string()).default([]),
});

const Bloque = z.object({
  titulo: z.string().min(1),
  eyebrow: z.string().default(''),
  titular: Partes.optional(),
  tagline: z.string().min(1),
  intro: z.string().default(''),
  chips: z.array(z.string()).default([]),
  url_label: z.string().optional(),
  problema: z.string().default(''),
  solucion: Partes.default(''),
  solucion_sub: z.string().default(''),
  recorrido_titulo: z.string().default(''),
  recorrido: z.array(Captura).default([]),
  funciones_eyebrow: z.string().default(''),
  funciones_titulo: z.string().default(''),
  funciones: z.array(Item).default([]),
  funciones_nota: z.string().default(''),
  adicionales: z.object({
    eyebrow: z.string().default(''),
    titulo: z.string().min(1),
    intro: z.string().default(''),
    etiqueta: z.string().default(''),
    items: z.array(Item).min(1),
  }).optional(),
  hardware: z.object({
    eyebrow: z.string().default(''),
    titulo: z.string().min(1),
    texto: z.string().default(''),
    puntos: z.array(z.string()).default([]),
    nota: z.string().default(''),
    pasos: z.array(z.object({
      icono: z.string(),
      titulo: z.string(),
      sub: z.string().default(''),
      flecha: z.string().optional(),
    })).default([]),
  }).optional(),
  hablemos: z.object({ titulo: z.string().min(1), texto: z.string().default('') }).optional(),
  // Preguntas frecuentes: un bloque en la página y el FAQPage de schema.org.
  preguntas: z.array(z.object({ pregunta: z.string().min(1), respuesta: z.string().min(1) })).default([]),
  beneficios: z.array(z.string()).default([]),
  cta: z.object({ titular: Partes, texto: z.string().default('') }).optional(),
  cierre: z.string().default(''),
  seo: z.object({ title: z.string().default(''), description: z.string().default('') }).default({}),
  wa_text: z.string().default(''),
  wa_demo: z.string().default(''),
});

const Producto = z.object({
  slug: z.string().min(1),
  nombre: z.string().default(''),
  publicado: z.boolean(),
  acento: z.string().regex(/^#[0-9a-fA-F]{6}$/).default('#1582F5'),
  imagenes_base: z.string().min(1),
  // Fecha en que se rehicieron las capturas: va como ?v= para saltarse la caché de 7 días.
  version_imagenes: z.string().default(''),
  sitio: z.object({ es: z.string(), en: z.string() }),
  hero: z.object({
    imagen: z.string().min(1),
    ancho: z.number().int().positive(),
    alto: z.number().int().positive(),
    portada: z.boolean().optional(),
    fondo: z.string().optional(),
  }).nullable(),
  es: Bloque,
  en: Bloque.optional(),
});

export type Idioma = 'es' | 'en';

/** Productos que todavía no existen: su página no ofrece una demo. Al lanzar uno, sácalo de aquí. */
export const EN_DESARROLLO = ['pet', 'clinic', 'inmobiliaria', 'phone', 'traffic'];
export type Producto = z.infer<typeof Producto>;
export type Bloque = z.infer<typeof Bloque>;
export type Partes = z.infer<typeof Partes>;

/** Además del esquema: lo que una página publicada necesita sí o sí. */
function faltantesPublicado(p: Producto): string[] {
  const f: string[] = [];
  if (!p.hero) f.push('hero');
  for (const lang of ['es', 'en'] as const) {
    const b = p[lang];
    if (!b) { f.push(`bloque ${lang}`); continue; }
    if (b.recorrido.length === 0) f.push(`${lang}.recorrido vacío`);
    if (b.funciones.length === 0) f.push(`${lang}.funciones vacío`);
  }
  return f;
}

function validar(crudo: unknown, origen: string): Record<string, Producto> {
  const productos = (crudo as any)?.productos;
  if (!productos || typeof productos !== 'object') {
    throw new Error(`[presentaciones] ${origen}: no trae "productos"`);
  }
  const ok: Record<string, Producto> = {};
  const rotos: string[] = [];
  for (const [slug, dato] of Object.entries(productos)) {
    const r = Producto.safeParse(dato);
    const publicado = (dato as any)?.publicado === true;
    const problemas = r.success
      ? (r.data.publicado ? faltantesPublicado(r.data) : [])
      : r.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`);
    if (problemas.length === 0 && r.success) {
      ok[slug] = r.data;
    } else if (publicado) {
      rotos.push(`${slug} → ${problemas.join('; ')}`);
    } else {
      console.warn(`[presentaciones] ${slug} (borrador) no valida, se omite: ${problemas.join('; ')}`);
    }
  }
  if (rotos.length) {
    throw new Error(`[presentaciones] ${origen}: presentaciones publicadas que no validan:\n  ${rotos.join('\n  ')}`);
  }
  return ok;
}

let _cache: Record<string, Producto> | null = null;

/** Todas las presentaciones válidas (publicadas y borradores), por slug, en el orden del panel. */
export async function getPresentaciones(): Promise<Record<string, Producto>> {
  if (_cache) return _cache;
  let crudo: unknown;
  let origen = 'respaldo local';
  try {
    // Timeout para que un panel lento/caído no congele el build (→ respaldo local).
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 8000);
    const res = await fetch(ENDPOINT, { signal: ctrl.signal });
    clearTimeout(t);
    if (!res.ok) throw new Error('HTTP ' + res.status);
    crudo = await res.json();
    if (!(crudo as any)?.productos) throw new Error('respuesta sin "productos"');
    origen = ENDPOINT;
    console.info('[presentaciones] cargado desde el panel →', ENDPOINT);
  } catch (err) {
    console.warn('[presentaciones] panel no disponible; uso copia local de respaldo:', (err as Error)?.message ?? err);
    crudo = fallback;
  }
  // Si el panel respondió pero algo publicado no valida, el build falla (no se cae al respaldo).
  _cache = validar(crudo, origen);
  return _cache;
}

/** Las que tienen página pública en el sitio (listados, sitemap, /verticales/<slug>). */
export async function getPublicadas(): Promise<Producto[]> {
  return Object.values(await getPresentaciones()).filter((p) => p.publicado);
}

/**
 * Las que aún no se publican: tienen página en /vista/<slug>, sin listar, fuera del
 * sitemap y con `noindex`, para que el panel pueda mandarlas igual. Cuando se publican,
 * esa ruta pasa a redirigir a /verticales/<slug>.
 */
export async function getBorradores(): Promise<Producto[]> {
  return Object.values(await getPresentaciones()).filter((p) => !p.publicado);
}

/** El bloque de un idioma; sin bloque `en`, el de `es`. */
export function bloque(p: Producto, lang: Idioma): Bloque {
  return (lang === 'en' ? p.en : undefined) ?? p.es;
}

/** Ruta de una imagen del producto. Las del propio sitio quedan relativas (sirven igual en local). */
export function imagen(p: Producto, archivo: string): string {
  const base = p.imagenes_base.startsWith(SITIO) ? p.imagenes_base.slice(SITIO.length) : p.imagenes_base;
  const url = base.replace(/\/?$/, '/') + archivo;
  // Una captura rehecha conserva su nombre y el servidor la cachea 7 días: sin la versión
  // quien ya visitó la página seguiría viendo la vieja.
  return p.version_imagenes ? `${url}?v=${encodeURIComponent(p.version_imagenes)}` : url;
}

/** Partes normalizadas de un texto resaltable. */
export function partes(v: Partes | undefined): { antes: string; destacado: string; despues: string } {
  if (v === undefined) return { antes: '', destacado: '', despues: '' };
  return typeof v === 'string' ? { antes: v, destacado: '', despues: '' } : v;
}

/** Ruta de la página del vertical en el sitio (relativa). */
export function ruta(slug: string, lang: Idioma): string {
  return lang === 'en' ? `/en/verticals/${slug}` : `/verticales/${slug}`;
}

/**
 * A dónde lleva un enlace a un vertical: su página si está publicada, o su ficha
 * dentro de /verticales si todavía no la tiene.
 *
 * Una sola regla para todo el sitio. Antes la portada y el pie mandaban siempre al
 * ancla, y en /verticales solo quedan fichas de los verticales sin página: un ancla
 * a uno que ya tiene página no llevaría a ningún lado.
 */
export async function enlaceVertical(key: string, lang: Idioma): Promise<string> {
  const p = (await getPresentaciones())[key];
  if (p?.publicado) return ruta(p.slug, lang);
  return (lang === 'en' ? '/en/verticals' : '/verticales') + '#' + key;
}

/** Las ediciones de SuiteHub: tienen presentación, pero no son un vertical. */
export const EDICIONES = ['lite', 'core', 'pro', 'enterprise'];

/** La pantalla que representa a cada vertical en /verticales, y la del teléfono si la tiene. */
const PANTALLA: Record<string, { imagen: string; movil?: string; foco?: string }> = {
  taller:     { imagen: 'tablero.webp', movil: 'movil.webp', foco: '55% 70%' },
  carwash:    { imagen: 'pistas.webp', movil: 'pistas-movil.webp', foco: '50% 50%' },
  pos:        { imagen: 'mesas.webp', movil: 'movil.webp', foco: '20% 60%' },
  restaurant: { imagen: 'shot-mesas.webp', foco: '40% 40%' },
  market:     { imagen: 'pos.webp', foco: '90% 80%' },
  salon:      { imagen: 'agenda.webp', movil: 'movil.webp', foco: '60% 40%' },
  gym:        { imagen: 'checkin.webp', movil: 'movil.webp', foco: '40% 40%' },
  hotel:      { imagen: 'reservaciones.webp', foco: '60% 60%' },
  ship:       { imagen: 'despacho.webp', movil: 'ruta-dia.webp', foco: '45% 60%' },
  clean:      { imagen: 'tablero.webp', movil: 'seguimiento.webp', foco: '50% 60%' },
  time:       { imagen: 'semana.webp', movil: 'marcar.webp', foco: '50% 50%' },
};

/**
 * El paso de un vertical publicado en el recorrido animado: pantalla, título y texto salen de su
 * presentación. Sin pantalla elegida, o si ya no está en el recorrido, usa la primera de escritorio.
 */
export function pasoVertical(p: Producto, lang: Idioma, nombre: string, oficio: string) {
  const e = PANTALLA[p.slug];
  const rec = bloque(p, lang).recorrido;
  const c = rec.find((x) => x.imagen === e?.imagen) ?? rec.find((x) => x.tipo === 'desktop') ?? rec[0];
  const m = rec.find((x) => x.tipo === 'movil' && x.imagen === e?.movil);
  return {
    slug: p.slug, nombre, oficio, color: p.acento, href: ruta(p.slug, lang),
    titulo: c.titulo, texto: c.texto, imagen: imagen(p, c.imagen),
    movil: m && imagen(p, m.imagen), foco: e?.foco,
  };
}
