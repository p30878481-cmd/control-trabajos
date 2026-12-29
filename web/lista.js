// Control de Trabajos — leer listas de nombres (escritas, pegadas, dictadas, de una foto o de un CSV).
import { COLORES, SECCIONES } from './ajustes.js';

export const sinAcento = (s) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const EXT = /\.(cdr|pdf|svg|png|jpe?g|ai|dxf|eps|lbrn2?|plt|bmp|tiff?|docx?|xlsx?)$/i;
const LETRA = /[A-Za-zÁÉÍÓÚÜÑáéíóúüñ]/;

export function limpiarLinea(l) {
  return String(l).replace(/\t/g, ' ').trim().replace(EXT, '')
    .replace(/^\s*(?:[-•*·]+|\d{1,3}[.)])\s+/, '').replace(/\s+/g, ' ').trim();
}

function diferencias(a, b) { let n = 0; for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) n++; return n; }

// Reconoce un color aunque venga sin acento, en minúsculas o (con "flexible") con una letra mal leída.
export function colorDe(token, flexible) {
  const t = sinAcento(token).toUpperCase().replace(/0/g, 'O').replace(/[^A-Z]/g, '');
  if (!t) return null;
  for (const c of COLORES) {
    const n = sinAcento(c.n).toUpperCase();
    if (t === n) return c.n;
    if (flexible && t.length === n.length && diferencias(t, n) <= 1) return c.n;
  }
  return null;
}

// Una línea → { nombre, color, cantidad }. El color solo se toma si es la última palabra.
export function parseLinea(linea, s) {
  let l = limpiarLinea(linea);
  if (!l) return null;
  let color = '', cantidad = '';
  if (s.usaColor) {
    const tk = l.split(' ');
    if (tk.length > 1) {
      const c = colorDe(tk[tk.length - 1], false);
      if (c) { color = c; tk.pop(); l = tk.join(' '); }
    }
  }
  if (s.usaCantidad) {
    const m = l.match(/^(.*\S)\s+(\d{1,5})\s*(?:fotos?|pzas?|piezas?)?$/i);
    if (m) { l = m[1]; cantidad = Number(m[2]); }
  }
  l = l.replace(/[\s,;:-]+$/, '');
  if (!l || !/[A-Za-zÁÉÍÓÚÜÑáéíóúüñ0-9]/.test(l)) return null;
  return { nombre: l, color, cantidad };
}

// Dictado: "García Ramos negro siguiente Ana Ruiz dorado" → dos líneas.
export function dividirDictado(texto) {
  return String(texto || '').split(/\b(?:siguiente|próximo|proximo|otro nombre)\b|[\n;]/i).map((x) => x.trim()).filter(Boolean);
}

// Texto leído de una foto → líneas limpias.
export function limpiarOCR(texto, s) {
  const VOCAL = /[AEIOUÁÉÍÓÚÜaeiouáéíóúü]/;
  const PALABRA = /^[A-Za-zÁÉÍÓÚÜÑáéíóúüñ][A-Za-zÁÉÍÓÚÜÑáéíóúüñ.'-]*$/;
  const mayus = (t) => t === t.toLocaleUpperCase('es-MX') && /[A-ZÁÉÍÓÚÜÑ]/.test(t);
  // Errores típicos del lector: "ISA!" o "|SAI" en lugar de "ISAI".
  // (Sin "lookbehind": esa sintaxis rompía la app completa en iPhone con iOS anterior a 16.4).
  const corregir = (t) => t.replace(/([A-ZÁÉÍÓÚÑ])[!|]/g, '$1I').replace(/[!|](?=[A-ZÁÉÍÓÚÑ])/g, 'I');
  const crudas = String(texto || '').split(/\r?\n/).map((l) => {
    const tk = limpiarLinea(l).split(' ').filter(Boolean).map(corregir);
    const todoMayus = tk.filter(mayus).length >= Math.max(2, tk.length * 0.6);
    // Basura al inicio o al final: íconos leídos como letras ("NN", "NY", "a", "»").
    const basura = (t) => !colorDe(t, true) && (t.length < 2 || !PALABRA.test(t) || !VOCAL.test(t) || (todoMayus && !mayus(t)));
    while (tk.length > 1 && basura(tk[0])) tk.shift();
    while (tk.length > 1 && basura(tk[tk.length - 1]) && !/^\d+$/.test(tk[tk.length - 1])) tk.pop();
    return tk.join(' ');
  }).filter((l) => (l.match(new RegExp(LETRA.source, 'g')) || []).length >= 3);
  if (s.usaColor) {
    const con = [], sin = [];
    crudas.forEach((l) => {
      const tk = l.split(' ');
      const c = tk.length > 1 && colorDe(tk[tk.length - 1], true);
      if (c) { tk[tk.length - 1] = c.toUpperCase(); con.push(tk.join(' ')); } else sin.push(l);
    });
    if (con.length) return { lineas: con, omitidas: sin };
  }
  return { lineas: crudas, omitidas: [] };
}

// CSV (por ejemplo, el que descargaba la versión anterior de la app) → filas como objetos.
export function leerCSV(texto) {
  const t = String(texto || '').replace(/^\ufeff/, '');
  const sep = (t.split('\n')[0].match(/;/g) || []).length > (t.split('\n')[0].match(/,/g) || []).length ? ';' : ',';
  const filas = [];
  let fila = [], campo = '', comillas = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (comillas) {
      if (c === '"' && t[i + 1] === '"') { campo += '"'; i++; } else if (c === '"') comillas = false; else campo += c;
    } else if (c === '"') comillas = true;
    else if (c === sep) { fila.push(campo); campo = ''; } else if (c === '\n' || c === '\r') {
      if (c === '\r' && t[i + 1] === '\n') i++;
      fila.push(campo); filas.push(fila); fila = []; campo = '';
    } else campo += c;
  }
  if (campo || fila.length) { fila.push(campo); filas.push(fila); }
  const cab = (filas.shift() || []).map((h) => sinAcento(h).toLowerCase().trim());
  return filas.filter((f) => f.some((x) => x.trim())).map((f) => Object.fromEntries(cab.map((h, k) => [h, (f[k] || '').trim()])));
}

// Sección escrita a mano en la hoja o en un CSV: da igual con o sin acento, mayúsculas o espacios ("Foto trámite").
export function seccionDe(texto) {
  const plano = (x) => sinAcento(x).toLowerCase().replace(/\s+/g, '');
  const t = plano(texto);
  const s = SECCIONES.find((x) => [x.id, x.titulo, x.singular, x.plural].some((n) => plano(n) === t));
  return s ? s.id : '';
}
