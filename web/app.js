// Control de Trabajos — la app (pantallas).
import {
  estado, iniciar, entrar, salir, conectar, sincronizar, guardarGrupo, borrarGrupo, restaurarGrupo, guardarTrabajos, borrarTrabajo,
  nuevoId, cuenta, guardarFotoEnDrive, hayDatosAnteriores, importarAnteriores, importarCSV, cargarEjemplo, borrarTodoLocal,
} from './datos.js';
import { enAndroid, nativo } from './google.js';
import { estatusDe, urlCarpeta } from './hoja.js';
import { SECCIONES, COLORES, VERSION } from './ajustes.js';
import { parseLinea, limpiarOCR, dividirDictado, sinAcento } from './lista.js';

// ============================================================
// Utilidades
// ============================================================
const SEC = Object.fromEntries(SECCIONES.map((s) => [s.id, s]));
const app = document.getElementById('app');
const $ = (s, el = document) => el.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad = (n) => String(n).padStart(2, '0');
const aFecha = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const hoy = () => aFecha(new Date());
const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const esFecha = (s) => /^\d{4}-\d{2}-\d{2}$/.test(String(s || ''));
function fFecha(s, conAnio) {
  if (!esFecha(s)) return '';
  const [y, m, d] = s.split('-').map(Number);
  return `${d} ${MESES[m - 1]}${conAnio || y !== new Date().getFullYear() ? ' ' + y : ''}`;
}
function fNum(s) {
  if (!esFecha(s)) return '';
  const [y, m, d] = s.split('-').map(Number);
  return `${d}/${m}/${y} ${pad(d)}/${pad(m)}/${y} ${d}/${m}`;
}
function diasHasta(s) {
  const [y, m, d] = s.split('-').map(Number);
  const h = new Date(); h.setHours(0, 0, 0, 0);
  return Math.round((new Date(y, m - 1, d) - h) / 86400000);
}
const sumarDias = (s, n) => { const [y, m, d] = s.split('-').map(Number); return aFecha(new Date(y, m - 1, d + n)); };
const norm = (s) => sinAcento(s).toLowerCase();
const copia = (o) => JSON.parse(JSON.stringify(o));
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;

const ICO = {
  atras: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>',
  adelante: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg>',
  abajo: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>',
  buscar: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>',
  mas: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>',
  x: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  check: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
  puntos: '<svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/></svg>',
  mic: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg>',
  camara: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/></svg>',
  galeria: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="9" cy="10" r="2"/><path d="M21 16l-5-5-9 9"/></svg>',
  hoja: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="3" width="16" height="18" rx="2.5"/><path d="M4 9h16M4 15h16M10 9v12"/></svg>',
  carpeta: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>',
  sync: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 11a8 8 0 0 0-14.5-4.5L4 8M4 4v4h4M4 13a8 8 0 0 0 14.5 4.5L20 16M20 20v-4h-4"/></svg>',
  descargar: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 4v12M7 11l5 5 5-5M4 20h16"/></svg>',
  subir: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 16V4M7 9l5-5 5 5M4 20h16"/></svg>',
  salir: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 17l-5-5 5-5M5 12h11"/></svg>',
  editar: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16z"/></svg>',
  entregar: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M8 12.5l3 3 5-6"/></svg>',
  basura: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/></svg>',
  agregar: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M12 11v6M9 14h6"/></svg>',
  placa: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="6" width="18" height="12" rx="2.5"/><path d="M7 10.5h10M9 13.5h6"/></svg>',
  digital: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/><path d="M7 13l3-3 2 2 2.5-2.5L17 12"/></svg>',
  retrato: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="3" width="14" height="18" rx="2.5"/><circle cx="12" cy="10" r="2.7"/><path d="M7.8 17.5a4.4 4.4 0 0 1 8.4 0"/></svg>',
  usuario: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/></svg>',
};
const LOGO = (t) => `<svg class="logo" width="${t}" height="${t}" viewBox="0 0 208 208" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="25" stroke-linecap="round"><path d="M159.67 147.26A70.5 70.5 0 0 0 174.46 101.72M162.34 64.42A70.5 70.5 0 0 0 123.61 36.28M33.54 101.72A70.5 70.5 0 0 0 48.33 147.26M80.06 170.31A70.5 70.5 0 0 0 127.94 170.31"/><path d="M84.39 36.28A70.5 70.5 0 0 0 45.66 64.42" stroke-opacity=".18"/></g><circle cx="104" cy="104" r="19" fill="currentColor"/></svg>`;
const GOOGLE_G = '<svg width="20" height="20" viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg>';

// ----- Datos derivados -----
const listaGrupos = () => [...estado.grupos.values()];
function trabajosDe(g, sec) {
  return Object.values((g && g.trabajos) || {})
    .filter((t) => SEC[t.seccion] && (!sec || t.seccion === sec))
    .sort((a, b) => (a.orden || 0) - (b.orden || 0) || String(a.creado).localeCompare(String(b.creado)) || String(a.id).localeCompare(String(b.id)));
}
const estatus = estatusDe;
const siguientePaso = (t) => (SEC[t.seccion] ? SEC[t.seccion].pasos[estatus(t).i + 1] || null : null);
const maxOrden = (g) => Object.values(g.trabajos || {}).reduce((m, t) => Math.max(m, t.orden || 0), 0);
const colorHex = (n) => (COLORES.find((c) => c.n === n) || {}).c;
const punto = (n) => (colorHex(n) ? `<span class="punto" style="background:${colorHex(n)}"></span>` : '');
function seg(i, n, clase = '') {
  let h = '';
  for (let k = 0; k < n; k++) h += `<i${k <= i ? ' class="on"' : ''}></i>`;
  return `<span class="seg ${clase}${n > 3 ? ' corto' : ''}" aria-hidden="true">${h}</span>`;
}
const estadoDer = (nombre, i, n) => `<span class="der"><span class="est-n${i < 0 ? ' tenue' : ''}">${esc(nombre)}</span>${seg(i, n)}</span>`;
const terminadoDe = (paso) => (/o$/.test(paso) ? paso.toLowerCase().replace(/o$/, 'as') : 'en ' + paso.toLowerCase());

function listoParaEntregar(g) {
  const ts = trabajosDe(g);
  return ts.length > 0 && ts.every((t) => estatus(t).i === SEC[t.seccion].pasos.length - 1);
}
const categoria = (g) => (g.entregado ? 'entregados' : listoParaEntregar(g) ? 'por-entregar' : 'activos');
function cuando(g) {
  if (!esFecha(g.entrega)) return null;
  const d = diasHasta(g.entrega);
  if (d < 0) return { texto: `atrasado ${plural(-d, 'día', 'días')}`, clase: 'rojo' };
  if (d === 0) return { texto: 'hoy', clase: 'azul' };
  if (d === 1) return { texto: 'mañana', clase: 'azul' };
  return { texto: `en ${d} días`, clase: d <= 3 ? 'azul' : '' };
}
function lineaEntrega(g) {
  if (g.entregado) return `Entregado el ${esc(fFecha(g.entregado))}`;
  const c = cuando(g);
  if (!c) return 'Sin fecha de entrega';
  return `Entrega ${esc(fFecha(g.entrega))} · <span class="${c.clase}">${c.texto}</span>`;
}

// ============================================================
// Avisos y hojas (ventanas desde abajo)
// ============================================================
let tToast = null;
function aviso(texto, etiqueta, accion) {
  const t = $('#toast');
  t.innerHTML = `<span>${esc(texto)}</span>${etiqueta ? `<button type="button">${esc(etiqueta)}</button>` : ''}`;
  if (etiqueta) t.querySelector('button').onclick = () => { t.classList.remove('ver'); accion(); };
  t.classList.add('ver');
  clearTimeout(tToast);
  tToast = setTimeout(() => t.classList.remove('ver'), etiqueta ? 6500 : 3800);
}
function hoja(html) {
  const ov = document.createElement('div');
  ov.className = 'ov';
  ov.innerHTML = `<div class="hoja" role="dialog" aria-modal="true"><div class="asa"></div>${html}</div>`;
  let cerrada = false;
  const cerrar = () => { if (cerrada) return; cerrada = true; ov.classList.remove('ver'); setTimeout(() => ov.remove(), 200); };
  ov.addEventListener('click', (e) => { if (e.target === ov || e.target.closest('[data-cerrar]')) cerrar(); });
  ov.cerrar = cerrar;
  document.body.append(ov);
  requestAnimationFrame(() => ov.classList.add('ver'));
  return { el: ov, cerrar };
}
const cerrarHojas = () => document.querySelectorAll('.ov').forEach((o) => o.remove());
// Botón "atrás" de Android: primero cierra la ventana abierta.
window.__atras = () => {
  const ovs = [...document.querySelectorAll('.ov')].filter((o) => o.classList.contains('ver'));
  if (ovs.length) { ovs[ovs.length - 1].cerrar(); return true; }
  return false;
};
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') window.__atras(); });
// Si la foto de perfil no carga (sin internet), se muestra la inicial.
document.addEventListener('error', (e) => { const im = e.target; if (im && im.matches && im.matches('.avatar img')) im.replaceWith(im.dataset.ini || ''); }, true);
function confirmarDoble(boton, textoSeguro, accion) {
  if (boton.dataset.seguro === '1') { accion(); return; }
  const original = boton.innerHTML;
  boton.dataset.seguro = '1';
  boton.innerHTML = `<span>${esc(textoSeguro)}</span>`;
  setTimeout(() => { if (boton.isConnected) { boton.dataset.seguro = ''; boton.innerHTML = original; } }, 4000);
}
function abrirExterno(url) {
  if (!url) return;
  if (enAndroid && window.AndroidApp.abrir) window.AndroidApp.abrir(url);
  else window.open(url, '_blank', 'noopener');
}

// ============================================================
// Navegación
// ============================================================
let vista = null;
let ultimoModo = '';
let guardarPendiente = null;
const hashActual = () => (location.hash && location.hash !== '#' ? location.hash : '#/');
const pila = [hashActual()];
let reemplazando = false;
let volviendo = false; // evita regresar dos veces si dos partes del código piden "volver" a la vez
function ruta() {
  try { return hashActual().replace(/^#\/?/, '').split('/').map(decodeURIComponent); } catch (e) { return ['']; }
}
window.addEventListener('hashchange', () => {
  volviendo = false;
  const h = hashActual();
  if (reemplazando) { reemplazando = false; pila[pila.length - 1] = h; } else if (pila.length > 1 && pila[pila.length - 2] === h) pila.pop(); else pila.push(h);
  mostrar();
});
// Regresa a "destino" sin dejar pantallas repetidas en el historial (importante para el botón atrás de Android).
function volverA(destino) {
  if (volviendo || hashActual() === destino) return;
  volviendo = true;
  setTimeout(() => { volviendo = false; }, 800);
  if (pila.length > 1 && pila[pila.length - 2] === destino) history.back();
  else { reemplazando = true; location.replace(destino); }
}
function ir(destino) { location.hash = destino; }

function mostrar() {
  if (guardarPendiente) guardarPendiente();
  cerrarHojas();
  detenerVoz();
  vista = null;
  ultimoModo = estado.modo;
  window.scrollTo(0, 0);
  document.body.classList.toggle('con-fab', false);
  const m = estado.modo;
  if (m === 'iniciando') return pantallaCarga('');
  if (m === 'preparando') return pantallaCarga('Preparando tu hoja en Google Drive…');
  if (m === 'entrar') return pantallaEntrar();
  const [r, a, b] = ruta();
  if (r === 'g' && a) return vistaGrupo(a);
  if (r === 't' && a && b) return vistaTrabajo(a, b);
  if (r === 'a' && a && SEC[b]) return vistaAgregar(a, b);
  if (r === 'buscar') return vistaBuscar();
  return vistaInicio();
}
function alCambiarDatos() {
  if (estado.modo !== ultimoModo || !vista) { mostrar(); return; }
  if (vista.refrescar) vista.refrescar();
}

const acciones = {};
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-acc]');
  if (b && acciones[b.dataset.acc]) { e.preventDefault(); acciones[b.dataset.acc](b, e); }
});
acciones.volver = (b) => volverA(b.dataset.a);
acciones.ir = (b) => ir(b.dataset.a);

// ============================================================
// Entrar / cargando
// ============================================================
function pantallaCarga(texto) {
  app.innerHTML = `<div class="entrada"><div class="entrada-logo girando">${LOGO(72)}</div>${texto ? `<p>${esc(texto)}</p>` : ''}</div>`;
}
function pantallaEntrar() {
  app.innerHTML = `<div class="entrada">
    <div class="entrada-logo">${LOGO(84)}</div>
    <h1>Control de Trabajos</h1>
    <p>Placas, fotos, digitales y fototrámites de cada grupo, con la fecha de cada paso.</p>
    <button class="boton-google" data-acc="entrar">${GOOGLE_G}<span>Continuar con Google</span></button>
    <p class="letra-chica">Puedes entrar con cualquier cuenta de Google. Tus datos se guardan en tu propio Google Drive, en una hoja de cálculo que solo tu cuenta puede ver.</p>
    <div class="error" role="alert">${esc(estado.error)}</div>
    <a class="letra-chica enlace-suave" href="privacidad.html" target="_blank" rel="noopener">Privacidad</a>
  </div>`;
}
acciones.entrar = (b) => {
  b.disabled = true;
  b.lastElementChild.textContent = 'Abriendo Google…';
  entrar().finally(() => { if (b.isConnected) { b.disabled = false; b.lastElementChild.textContent = 'Continuar con Google'; } });
};

function hace(iso) {
  const t = Date.parse(iso);
  if (!t) return '';
  const min = Math.round((Date.now() - t) / 60000);
  if (min < 1) return 'hace un momento';
  if (min < 60) return `hace ${min} min`;
  if (min < 24 * 60) return `hace ${Math.round(min / 60)} h`;
  return 'el ' + fFecha(aFecha(new Date(t)));
}
function textoSync() {
  const n = estado.pendientes;
  switch (estado.sync) {
    case 'subiendo': return 'Guardando en Google Sheets…';
    case 'pendiente': return `${plural(n, 'cambio', 'cambios')} por guardar…`;
    case 'sin-red': return n ? `Sin internet · ${plural(n, 'cambio se guardará', 'cambios se guardarán')} al volver la señal` : 'Sin internet · usando la copia de este teléfono';
    case 'conectar': return n ? `${plural(n, 'cambio', 'cambios')} sin guardar en Google · toca “Conectar”` : 'Toca “Conectar” para ver lo último de tu hoja';
    case 'error': return 'No se pudo guardar en Google: ' + estado.syncError;
    default: return estado.ultimaSync ? `Todo guardado en Google Sheets · ${hace(estado.ultimaSync)}` : 'Todo guardado';
  }
}

// ============================================================
// 1. Inicio: Mis grupos
// ============================================================
let pestana = 'activos';
function avatar(grande) {
  const u = estado.usuario;
  const clase = grande ? 'avatar grande' : 'avatar';
  if (!u) return `<span class="${clase} sin">${ICO.usuario}</span>`;
  const ini = esc((u.nombre || u.correo || '?').trim().charAt(0).toUpperCase());
  return u.foto
    ? `<span class="${clase}"><img src="${esc(u.foto)}" alt="" referrerpolicy="no-referrer" data-ini="${ini}"></span>`
    : `<span class="${clase}">${ini}</span>`;
}
function vistaInicio() {
  const f = new Date().toLocaleDateString('es-MX', { weekday: 'long', day: 'numeric', month: 'long' });
  app.innerHTML = `<div class="pantalla">
    <header class="cab-inicio">
      <div><div class="sobre">${esc(cap(f))}</div><h1 class="titulo-xl">Mis grupos</h1></div>
      <button class="boton-cuenta" data-acc="cuenta" aria-label="Tu cuenta">${avatar()}<span class="punto-sync" id="punto-sync"></span></button>
    </header>
    <a class="buscador" href="#/buscar">${ICO.buscar}<span>Buscar nombre, placa, grupo, fecha…</span></a>
    <div class="segmentado" id="pestanas" role="tablist"></div>
    <div id="aviso-sync"></div>
    <main id="lista" class="lista-grupos"></main>
  </div>
  <div class="fabs">
    <button class="fab azul" data-acc="agregar-rapido">${ICO.agregar}<span>Agregar</span></button>
    <button class="fab" data-acc="nuevo-grupo">${ICO.mas}<span>Nuevo grupo</span></button>
  </div>`;
  document.body.classList.add('con-fab');
  vista = { refrescar: refrescarInicio };
  refrescarInicio();
}
function refrescarInicio() {
  const todos = listaGrupos();
  const por = { activos: [], 'por-entregar': [], entregados: [] };
  todos.forEach((g) => por[categoria(g)].push(g));
  const defs = [['activos', 'Activos'], ['por-entregar', 'Por entregar'], ['entregados', 'Entregados']];
  $('#pestanas').innerHTML = defs.map(([k, l]) => `<button role="tab" aria-selected="${pestana === k}" class="${pestana === k ? 'on' : ''}" data-acc="pestana" data-v="${k}">${l}${por[k].length ? ` <span class="num">${por[k].length}</span>` : ''}</button>`).join('');
  const lista = por[pestana].slice().sort((a, b) => {
    if (pestana === 'entregados') return String(b.entregado).localeCompare(String(a.entregado));
    const fa = a.entrega || '9999', fb = b.entrega || '9999';
    return fa.localeCompare(fb) || String(b.creado).localeCompare(String(a.creado));
  });
  const vacio = {
    activos: todos.length ? 'No hay grupos en proceso.' : 'Aún no tienes grupos.<br>Toca “Nuevo grupo” para empezar.',
    'por-entregar': 'Aquí aparecen los grupos con todo terminado, listos para entregar.',
    entregados: 'Aquí aparecen los grupos que marques como entregados.',
  }[pestana];
  $('#lista').innerHTML = lista.length ? lista.map(tarjetaGrupo).join('') : `<div class="vacio">${vacio}</div>`;
  $('#aviso-sync').innerHTML = avisoAct() + avisoSync(todos.length);
  const p = $('#punto-sync');
  if (p) p.className = 'punto-sync ' + ({ pendiente: 'azul', subiendo: 'azul', 'sin-red': 'gris', conectar: 'rojo', error: 'rojo' }[estado.sync] || '');
}
acciones.pestana = (b) => { pestana = b.dataset.v; refrescarInicio(); };

function avisoSync(nGrupos) {
  if (estado.modo === 'local') {
    return `<div class="banda naranja"><div><b>Modo de prueba.</b> Los datos se guardan solo en este dispositivo. Para guardarlos en Google Sheets, pega tu ID de cliente en <code>config.js</code> (guía, paso 4).</div>
      ${nGrupos ? '' : '<button class="boton-chico" data-acc="ejemplo">Ver ejemplo</button>'}</div>`;
  }
  let h = '';
  if (estado.sync === 'conectar') h += `<div class="banda"><div>${esc(textoSync())}${estado.syncError && !/Conectar/.test(estado.syncError) ? `<div class="t2">${esc(estado.syncError)}</div>` : ''}</div><button class="boton-chico azul" data-acc="conectar">Conectar</button></div>`;
  else if (estado.sync === 'error') h += `<div class="banda rojo"><div>${esc(textoSync())}</div><button class="boton-chico" data-acc="sync-ahora">Reintentar</button></div>`;
  else if (estado.sync === 'sin-red' && estado.pendientes) h += `<div class="banda gris"><div>${esc(textoSync())}</div></div>`;
  if (hayDatosAnteriores() && !localStorage.getItem('ct2:anterior-visto')) {
    h += `<div class="banda"><div>Hay datos de la versión anterior guardados en este dispositivo.</div><button class="boton-chico azul" data-acc="importar-anterior">Importar</button></div>`;
  }
  return h;
}
acciones.conectar = () => conectar();
acciones['sync-ahora'] = () => { if (!enAndroid && estado.sync === 'conectar') conectar(); else sincronizar(); };
acciones.ejemplo = () => { cargarEjemplo(); aviso('Se cargaron 3 grupos de ejemplo.'); };
acciones['importar-anterior'] = () => {
  const r = importarAnteriores();
  localStorage.setItem('ct2:anterior-visto', '1');
  cerrarHojas();
  aviso(`Se importaron ${plural(r.grupos, 'grupo', 'grupos')} y ${plural(r.trabajos, 'trabajo', 'trabajos')}.`);
};

function resumen(s, ts) {
  const ult = s.pasos.length - 1;
  const minI = Math.min(...ts.map((t) => estatus(t).i));
  const listos = ts.filter((t) => estatus(t).i === ult).length;
  let fecha = '';
  ts.forEach((t) => Object.values(t.pasos || {}).forEach((f) => { if (f > fecha) fecha = f; }));
  const fotos = s.usaCantidad ? ts.reduce((n, t) => n + (Number(t.cantidad) || 0), 0) : 0;
  let texto;
  if (ts.length === 1) {
    const e = estatus(ts[0]);
    if (e.i < 0) texto = fotos ? `${fotos} fotos · sin marcar` : 'Sin marcar';
    else texto = fotos ? `${fotos} fotos ${terminadoDe(e.nombre)} · ${fFecha(e.fecha)}` : `${e.nombre} el ${fFecha(e.fecha)}`;
  } else {
    const partes = [`${listos} de ${ts.length} ${s.terminado}`];
    if (fotos) partes.push(`${fotos} fotos`);
    if (fecha) partes.push(fFecha(fecha));
    texto = partes.join(' · ');
  }
  return { texto, estatus: minI < 0 ? 'Pendiente' : s.pasos[minI], i: minI };
}
function tarjetaGrupo(g) {
  const filas = SECCIONES.map((s) => {
    const ts = trabajosDe(g, s.id);
    if (!ts.length) return '';
    const r = resumen(s, ts);
    return `<div class="fila"><div class="izq"><div class="t1">${s.titulo}</div><div class="t2">${esc(r.texto)}</div></div>${estadoDer(r.estatus, r.i, s.pasos.length)}</div>`;
  }).join('');
  return `<a class="tarjeta grupo" href="#/g/${esc(g.id)}">
    <div class="cab-grupo"><div class="izq"><div class="nombre-grupo">${esc(g.nombre)}</div><div class="t2">${lineaEntrega(g)}</div></div><span class="flecha">${ICO.adelante}</span></div>
    ${filas || '<div class="fila"><div class="t2">Sin trabajos todavía · toca para agregar</div></div>'}
  </a>`;
}

// ----- Tu cuenta -----
acciones.cuenta = () => {
  if (estado.modo === 'local') {
    const { el } = hoja(`<h2>Modo de prueba</h2>
      <p class="t2">La app aún no está conectada con Google, así que los datos se guardan solo en este dispositivo. Sigue la guía (paso 4) para conectarla.</p>
      <div class="menu">
        <button class="fila-menu" data-acc="ejemplo">${ICO.hoja}<span>Cargar grupos de ejemplo</span></button>
        <button class="fila-menu" data-acc="importar">${ICO.subir}<span>Importar CSV de la versión anterior</span></button>
        ${hayDatosAnteriores() ? `<button class="fila-menu" data-acc="importar-anterior">${ICO.subir}<span>Importar datos guardados de la versión anterior</span></button>` : ''}
        ${filaActualizar()}
        <button class="fila-menu rojo" id="m-borrar">${ICO.basura}<span>Borrar todos los datos de prueba</span></button>
      </div>
      <p class="nota">Control de Trabajos ${esc(versionApp())}</p>`);
    const b = $('#m-borrar', el);
    b.onclick = () => confirmarDoble(b, '¿Seguro? Toca otra vez para borrar todo', () => { borrarTodoLocal(); cerrarHojas(); aviso('Se borraron los datos de prueba.'); });
    return;
  }
  const u = estado.usuario || {};
  const { el } = hoja(`<div class="perfil">${avatar(true)}<div class="izq"><div class="t1">${esc(u.nombre || 'Tu cuenta')}</div><div class="t2">${esc(u.correo || '')}</div></div></div>
    <div class="linea-sync ${estado.sync}">${esc(textoSync())}</div>
    <div class="menu">
      <button class="fila-menu" data-acc="abrir-hoja">${ICO.hoja}<span>Abrir mi hoja en Google Sheets</span></button>
      <button class="fila-menu" data-acc="abrir-carpeta">${ICO.carpeta}<span>Abrir mi carpeta en Google Drive</span></button>
      <button class="fila-menu" data-acc="sync-ahora">${ICO.sync}<span>Sincronizar ahora</span></button>
      <button class="fila-menu" data-acc="importar">${ICO.subir}<span>Importar CSV de la versión anterior</span></button>
      ${hayDatosAnteriores() ? `<button class="fila-menu" data-acc="importar-anterior">${ICO.subir}<span>Importar datos guardados de la versión anterior</span></button>` : ''}
      ${filaActualizar()}
      <button class="fila-menu rojo" id="m-salir">${ICO.salir}<span>Cerrar sesión o cambiar de cuenta</span></button>
    </div>
    <p class="nota">Tus datos están en tu Google Drive (carpeta “Control de Trabajos”). Solo tu cuenta puede verlos.<br>Control de Trabajos ${esc(versionApp())}</p>`);
  const b = $('#m-salir', el);
  b.onclick = () => {
    const hacer = () => { cerrarHojas(); salir(); };
    if (estado.pendientes) confirmarDoble(b, `Hay ${plural(estado.pendientes, 'cambio', 'cambios')} sin subir a Google. Toca otra vez para salir de todos modos`, hacer);
    else hacer();
  };
};
acciones['abrir-hoja'] = () => {
  if (estado.hoja && estado.hoja.url) abrirExterno(estado.hoja.url);
  else aviso('Tu hoja todavía se está preparando. Intenta en un momento.');
};
acciones['abrir-carpeta'] = () => abrirExterno(urlCarpeta(estado.hoja && estado.hoja.carpetaId));
acciones.importar = () => {
  const inp = document.createElement('input');
  inp.type = 'file';
  inp.accept = '.csv,text/csv,text/plain';
  inp.onchange = async () => {
    const f = inp.files && inp.files[0];
    if (!f) return;
    try {
      const r = importarCSV(await f.text());
      cerrarHojas();
      aviso(r.trabajos || r.grupos ? `Se importaron ${plural(r.grupos, 'grupo nuevo', 'grupos nuevos')} y ${plural(r.trabajos, 'trabajo', 'trabajos')}.` : 'No se encontraron datos en ese archivo.');
    } catch (e) { aviso('No se pudo leer el archivo.'); }
  };
  inp.click();
};

// ----- Formulario de grupo -----
acciones['nuevo-grupo'] = () => formGrupo(null);
// alCrear(id): qué hacer después de crear un grupo nuevo (si no se da, abre el grupo).
function formGrupo(g, alCrear) {
  const { el, cerrar } = hoja(`<h2>${g ? 'Editar grupo' : 'Nuevo grupo'}</h2>
    <label class="campo-hoja"><span>Nombre del grupo</span><input id="fg-nombre" type="text" placeholder="Ej. UNACH Medicina B" autocomplete="off" enterkeyhint="done"></label>
    <label class="campo-hoja"><span>Fecha de entrega (opcional)</span><input id="fg-entrega" type="date"></label>
    <label class="campo-hoja"><span>Notas (opcional)</span><textarea id="fg-notas" rows="2"></textarea></label>
    ${g ? `<label class="interruptor"><input type="checkbox" id="fg-entregado"><span>Grupo entregado</span></label>
      <label class="campo-hoja" id="fg-fe-caja"><span>Fecha en que se entregó</span><input id="fg-fentregado" type="date"></label>` : ''}
    <div class="error" id="fg-error"></div>
    <div class="botones"><button class="boton secundario" data-cerrar>Cancelar</button><button class="boton primario" id="fg-ok">Guardar</button></div>`);
  const nom = $('#fg-nombre', el);
  nom.value = g ? g.nombre : '';
  $('#fg-entrega', el).value = g ? g.entrega : '';
  $('#fg-notas', el).value = g ? g.notas : '';
  if (g) {
    const chk = $('#fg-entregado', el), fe = $('#fg-fentregado', el), caja = $('#fg-fe-caja', el);
    chk.checked = !!g.entregado;
    fe.value = g.entregado || hoy();
    caja.hidden = !chk.checked;
    chk.onchange = () => { caja.hidden = !chk.checked; if (chk.checked && !fe.value) fe.value = hoy(); };
  } else setTimeout(() => nom.focus(), 250);
  nom.addEventListener('keydown', (e) => { if (e.key === 'Enter') $('#fg-ok', el).click(); });
  $('#fg-ok', el).onclick = () => {
    const nombre = nom.value.trim();
    if (!nombre) { $('#fg-error', el).textContent = 'Escribe el nombre del grupo.'; nom.focus(); return; }
    const datos = {
      id: g ? g.id : nuevoId(), nombre,
      entrega: $('#fg-entrega', el).value, notas: $('#fg-notas', el).value.trim(),
      creado: g ? g.creado || hoy() : hoy(),
      entregado: g && $('#fg-entregado', el).checked ? ($('#fg-fentregado', el).value || hoy()) : '',
    };
    guardarGrupo(datos);
    cerrar();
    if (!g) { if (alCrear) alCrear(datos.id); else ir('#/g/' + datos.id); }
  };
}

// ----- Botón "Agregar": qué agregar → a qué grupo (dentro de un grupo ya no se pregunta a cuál) -----
const ORDEN_AGREGAR = ['placas', 'digitales', 'fotos', 'fototramites'].filter((id) => SEC[id]);
const ICO_SEC = { placas: ICO.placa, digitales: ICO.digital, fotos: ICO.galeria, fototramites: ICO.retrato };
const normal = (t) => sinAcento(String(t || '')).toLowerCase().trim();
// Lo más reciente de un grupo: cuando se editó el grupo o cualquiera de sus trabajos.
const actividad = (g) => Object.values(g.trabajos || {}).reduce((m, t) => (String(t.actualizado || '') > m ? String(t.actualizado) : m), String(g.actualizado || g.creado || ''));

acciones['agregar-rapido'] = (b) => elegirQueAgregar(estado.grupos.get(b.dataset.g));
function elegirQueAgregar(g) {
  const { el, cerrar } = hoja(`<div>${g ? `<div class="sobre">${esc(g.nombre)}</div>` : ''}<h2>¿Qué quieres agregar?</h2></div>
    <div class="menu">${ORDEN_AGREGAR.map((id) => {
      const sc = SEC[id];
      return `<button class="fila-menu con-sub" data-sec="${id}"><i class="ico-sec">${ICO_SEC[id] || ICO.mas}</i>
        <span class="txt"><b>Agregar ${esc(sc.singular)}</b><small>${esc(sc.pasos.join(' → '))}</small></span>${ICO.adelante}</button>`;
    }).join('')}</div>
    <button class="boton secundario" data-cerrar>Cancelar</button>`);
  el.querySelectorAll('[data-sec]').forEach((b) => {
    b.onclick = () => { cerrar(); if (g) ir(`#/a/${g.id}/${b.dataset.sec}`); else elegirGrupoPara(b.dataset.sec); };
  });
}
function elegirGrupoPara(sec) {
  const sc = SEC[sec];
  if (!sc) return;
  let conEntregados = false;
  let q = '';
  const { el, cerrar } = hoja('');
  const caja = $('.hoja', el);
  const filaGrupo = (g) => {
    const n = trabajosDe(g, sec).length;
    const sub = `${n ? plural(n, sc.singular, sc.plural) : 'Sin ' + esc(sc.plural)} · ${lineaEntrega(g)}`;
    return `<button class="fila-menu con-sub" data-g="${esc(g.id)}" data-n="${esc(normal(g.nombre))}"><span class="txt"><b>${esc(g.nombre)}</b><small>${sub}</small></span>${ICO.adelante}</button>`;
  };
  const pintar = () => {
    const todos = listaGrupos();
    const nEntregados = todos.filter((g) => g.entregado).length;
    const lista = todos.filter((g) => conEntregados || !g.entregado).sort((a, b) => (!!a.entregado - !!b.entregado) || actividad(b).localeCompare(actividad(a)));
    caja.innerHTML = `<div class="asa"></div>
      <div class="hoja-cab"><button class="volver" data-atras>${ICO.atras}<span>Atrás</span></button></div>
      <div><div class="sobre">Agregar ${esc(sc.singular)}</div><h2>¿A qué grupo?</h2></div>
      ${lista.length > 5 ? `<div class="caja-buscar${q ? ' con-texto' : ''}">${ICO.buscar}<input id="eg-q" type="search" placeholder="Buscar grupo" autocomplete="off" enterkeyhint="search"></div>` : ''}
      <div class="menu">
        <button class="fila-menu azul" data-nuevo>${ICO.mas}<span>Crear grupo nuevo</span></button>
        ${lista.map(filaGrupo).join('')}
      </div>
      <div class="sin-grupos" id="eg-nada" hidden>Ningún grupo se llama así.</div>
      ${!todos.length ? '<div class="sin-grupos">Aún no tienes grupos: crea el primero.</div>' : ''}
      ${!conEntregados && nEntregados ? `<button class="enlace centro" data-entregados>Mostrar también los entregados (${nEntregados})</button>` : ''}`;
    const inp = $('#eg-q', caja);
    const filtrar = () => {
      const t = normal(q);
      let vistos = 0;
      caja.querySelectorAll('[data-g]').forEach((b) => { const ok = !t || b.dataset.n.includes(t); b.hidden = !ok; if (ok) vistos++; });
      $('#eg-nada', caja).hidden = !t || vistos > 0;
    };
    if (inp) {
      inp.value = q;
      inp.oninput = () => { q = inp.value; inp.parentElement.classList.toggle('con-texto', !!q); filtrar(); };
      filtrar();
    }
    $('[data-atras]', caja).onclick = () => { cerrar(); elegirQueAgregar(); };
    $('[data-nuevo]', caja).onclick = () => { cerrar(); formGrupo(null, (id) => ir(`#/a/${id}/${sec}`)); };
    const be = $('[data-entregados]', caja);
    if (be) be.onclick = () => { conEntregados = true; pintar(); };
    caja.querySelectorAll('[data-g]').forEach((b) => { b.onclick = () => { cerrar(); ir(`#/a/${b.dataset.g}/${sec}`); }; });
  };
  pintar();
}

// ============================================================
// 2. Dentro de un grupo
// ============================================================
function vistaGrupo(gid) {
  if (!estado.grupos.has(gid)) return noEncontrado('Este grupo ya no existe.');
  app.innerHTML = `<div class="pantalla">
    <nav class="barra-nav"><button class="volver" data-acc="volver" data-a="#/">${ICO.atras}<span>Grupos</span></button>
      <button class="icono" data-acc="menu-grupo" data-g="${esc(gid)}" aria-label="Opciones del grupo">${ICO.puntos}</button></nav>
    <div id="g-cab"></div><main id="g-main"></main></div>
  <div class="fabs"><button class="fab azul" data-acc="agregar-rapido" data-g="${esc(gid)}">${ICO.agregar}<span>Agregar</span></button></div>`;
  vista = {
    refrescar() {
      const g = estado.grupos.get(gid);
      if (!g) { volverA('#/'); return; }
      const meta = [`Creado ${fFecha(g.creado)}`];
      if (g.entrega) meta.push(`Entrega ${fFecha(g.entrega)}`);
      const c = cuando(g);
      const insignia = g.entregado ? `<span class="insignia verde">Entregado ${esc(fFecha(g.entregado))}</span>` : c ? `<span class="insignia ${c.clase || 'gris'}">${c.texto}</span>` : '';
      $('#g-cab').innerHTML = `<h1 class="titulo-l">${esc(g.nombre)}</h1>
        <div class="meta-grupo"><span>${esc(meta.join(' · '))}</span>${insignia}</div>
        ${g.notas ? `<p class="notas-grupo">${esc(g.notas)}</p>` : ''}`;
      // Solo las secciones que ya tienen algo; las demás aparecen al agregarles el primer trabajo.
      $('#g-main').innerHTML = SECCIONES.filter((s) => trabajosDe(g, s.id).length).map((s) => seccionHTML(g, s)).join('')
        || '<div class="vacio">Este grupo aún no tiene trabajos.<br>Toca “Agregar” para empezar.</div>';
    },
  };
  vista.refrescar();
}
function seccionHTML(g, s) {
  const ts = trabajosDe(g, s.id);
  const conSiguiente = ts.filter((t) => siguientePaso(t)).length;
  let colores = '';
  if (s.usaColor && ts.length > 1) {
    const cuenta = {};
    ts.forEach((t) => { const k = t.color || ''; cuenta[k] = (cuenta[k] || 0) + 1; });
    colores = `<div class="colores-res">${Object.entries(cuenta).map(([k, n]) => (k ? `<span>${punto(k)}${esc(k)} ${n}</span>` : `<span class="naranja">Sin color ${n}</span>`)).join('')}</div>`;
  }
  return `<section class="seccion">
    <div class="sec-cab"><div><h2>${s.titulo}</h2><div class="flujo">${esc(s.pasos.join(' → '))}</div></div>
      ${conSiguiente > 1 ? `<button class="enlace" data-acc="marcar-varias" data-g="${esc(g.id)}" data-sec="${s.id}">Marcar varias</button>` : ''}</div>
    ${colores}
    <div class="tarjeta lista">
      ${ts.map((t) => itemHTML(g, t)).join('')}
      <button class="fila-agregar" data-acc="ir" data-a="#/a/${esc(g.id)}/${s.id}">${ICO.mas}<span>Agregar ${s.singular}</span></button>
    </div>
  </section>`;
}
function itemHTML(g, t) {
  const s = SEC[t.seccion];
  const e = estatus(t);
  const det = [];
  if (s.usaColor) det.push(t.color ? `${punto(t.color)}${esc(t.color)}` : '<span class="naranja">Sin color</span>');
  if (s.usaCantidad && t.cantidad) det.push(`${esc(t.cantidad)} fotos`);
  det.push(e.fecha ? esc(fFecha(e.fecha)) : 'Sin marcar');
  return `<a class="fila" href="#/t/${esc(g.id)}/${esc(t.id)}"><div class="izq"><div class="t1">${esc(t.nombre)}</div><div class="t2">${det.join(' · ')}</div></div>${estadoDer(e.nombre, e.i, s.pasos.length)}</a>`;
}
function marcarPaso(gid, tid, paso, fecha) {
  const g = estado.grupos.get(gid);
  const t = g && g.trabajos[tid];
  if (!t) return;
  const antes = copia(t);
  const nuevo = copia(t);
  nuevo.pasos = nuevo.pasos || {};
  if (fecha) nuevo.pasos[paso] = fecha; else delete nuevo.pasos[paso];
  guardarTrabajos(gid, [nuevo]);
  aviso(fecha ? `${t.nombre}: ${paso} · ${fFecha(fecha)}` : `${t.nombre}: se quitó “${paso}”`, 'Deshacer', () => guardarTrabajos(gid, [antes]));
}

acciones['menu-grupo'] = (b) => {
  const g = estado.grupos.get(b.dataset.g);
  if (!g) return;
  const n = trabajosDe(g).length;
  const { el, cerrar } = hoja(`<h2>${esc(g.nombre)}</h2>
    <div class="menu">
      <button class="fila-menu" id="mg-editar">${ICO.editar}<span>Editar grupo</span></button>
      <button class="fila-menu" id="mg-entregado">${ICO.entregar}<span>${g.entregado ? 'Quitar “entregado”' : `Marcar como entregado · hoy ${fFecha(hoy())}`}</span></button>
      <button class="fila-menu rojo" id="mg-borrar">${ICO.basura}<span>Borrar grupo</span></button>
    </div>`);
  $('#mg-editar', el).onclick = () => { cerrar(); setTimeout(() => formGrupo(estado.grupos.get(g.id)), 120); };
  $('#mg-entregado', el).onclick = () => {
    cerrar();
    const antes = g.entregado;
    guardarGrupo({ ...g, entregado: antes ? '' : hoy() });
    aviso(antes ? 'El grupo volvió a “Activos”.' : `${g.nombre}: entregado hoy`, 'Deshacer', () => guardarGrupo({ ...estado.grupos.get(g.id), entregado: antes }));
  };
  const borrar = $('#mg-borrar', el);
  borrar.onclick = () => confirmarDoble(borrar, n ? `¿Seguro? Se borran ${plural(n, 'trabajo', 'trabajos')}. Toca otra vez` : '¿Seguro? Toca otra vez', () => {
    const respaldo = copia(estado.grupos.get(g.id));
    cerrar();
    borrarGrupo(g.id);
    volverA('#/');
    aviso(`Se borró el grupo ${g.nombre}`, 'Deshacer', () => restaurarGrupo(respaldo));
  });
};

acciones['marcar-varias'] = (b) => {
  const g = estado.grupos.get(b.dataset.g);
  const s = SEC[b.dataset.sec];
  if (!g || !s) return;
  const ts = trabajosDe(g, s.id);
  const conteo = {};
  ts.forEach((t) => { const n = siguientePaso(t); if (n) conteo[n] = (conteo[n] || 0) + 1; });
  const sugerido = Object.entries(conteo).sort((a, c) => c[1] - a[1])[0];
  const { el, cerrar } = hoja(`<h2>Marcar varias · ${s.titulo}</h2>
    <label class="campo-hoja"><span>Paso</span><select id="mv-paso">${s.pasos.map((p) => `<option>${esc(p)}</option>`).join('')}</select></label>
    ${s.usaColor ? `<label class="campo-hoja"><span>Color</span><select id="mv-color"><option value="">Todos los colores</option>${COLORES.map((c) => `<option>${c.n}</option>`).join('')}</select></label>` : ''}
    <label class="campo-hoja"><span>Fecha</span><input type="date" id="mv-fecha"></label>
    <p class="t2" id="mv-info"></p>
    <div class="botones"><button class="boton secundario" data-cerrar>Cancelar</button><button class="boton primario" id="mv-ok">Marcar</button></div>`);
  const paso = $('#mv-paso', el), color = $('#mv-color', el), fecha = $('#mv-fecha', el), info = $('#mv-info', el), ok = $('#mv-ok', el);
  if (sugerido) paso.value = sugerido[0];
  fecha.value = hoy();
  const candidatos = () => ts.filter((t) => !(t.pasos && t.pasos[paso.value]) && (!color || !color.value || t.color === color.value));
  const pintar = () => {
    const n = candidatos().length;
    info.textContent = n ? `Se marcarán ${plural(n, s.singular, s.plural)} que aún no tienen “${paso.value}”.` : `Todas ya tienen “${paso.value}”.`;
    ok.textContent = n ? `Marcar ${n}` : 'Marcar';
    ok.disabled = !n || !fecha.value;
  };
  [paso, color, fecha].forEach((x) => x && x.addEventListener('change', pintar));
  pintar();
  ok.onclick = () => {
    const lista = candidatos();
    if (!lista.length || !fecha.value) return;
    const antes = lista.map(copia);
    guardarTrabajos(g.id, lista.map((t) => ({ ...copia(t), pasos: { ...(t.pasos || {}), [paso.value]: fecha.value } })));
    cerrar();
    aviso(`Se marcó “${paso.value}” en ${plural(lista.length, s.singular, s.plural)}`, 'Deshacer', () => guardarTrabajos(g.id, antes));
  };
};

function noEncontrado(texto) {
  app.innerHTML = `<div class="pantalla"><nav class="barra-nav"><button class="volver" data-acc="volver" data-a="#/">${ICO.atras}<span>Grupos</span></button></nav><div class="vacio">${esc(texto)}</div></div>`;
  vista = null;
}

// ============================================================
// 3. Un trabajo con su historial de fechas
// ============================================================
function vistaTrabajo(gid, tid) {
  const g = estado.grupos.get(gid);
  const t0 = g && g.trabajos[tid];
  if (!t0 || !SEC[t0.seccion]) return noEncontrado('Este trabajo ya no existe.');
  const s = SEC[t0.seccion];
  app.innerHTML = `<div class="pantalla">
    <nav class="barra-nav"><button class="volver" data-acc="volver" data-a="#/g/${esc(gid)}">${ICO.atras}<span>${esc(g.nombre)}</span></button></nav>
    <div class="sobre">${s.titulo}</div><h1 class="titulo-l" id="t-titulo"></h1>
    <div class="tarjeta campos">
      <label class="campo"><span>Nombre</span><input id="t-nombre" type="text" autocomplete="off" enterkeyhint="done"></label>
      ${s.usaCantidad ? '<label class="campo"><span>Número de fotos (opcional)</span><input id="t-cantidad" type="number" inputmode="numeric" min="0" placeholder="—"></label>' : ''}
      ${s.usaColor ? '<div class="campo color"><span>Color</span><div class="colores-mini" id="t-colores"></div></div>' : ''}
    </div>
    <div class="hist-cab"><h2>Historial con fechas</h2><span class="t2" id="t-cuenta"></span></div>
    <div id="t-barra"></div>
    <div class="tarjeta linea-tiempo" id="t-pasos"></div>
    <button class="boton primario grande" id="t-sig" data-acc="sig-detalle"></button>
    <p class="nota" id="t-nota"></p>
    <div class="tarjeta campos"><label class="campo notas"><span>Notas</span><textarea id="t-notas" rows="2" placeholder="Opcional"></textarea></label></div>
    <button class="boton texto-rojo" id="t-borrar">${ICO.basura}<span>Borrar ${s.singular}</span></button>
  </div>`;
  const actual = () => { const gg = estado.grupos.get(gid); return gg && gg.trabajos[tid]; };
  const iNom = $('#t-nombre'), iNotas = $('#t-notas'), iCant = $('#t-cantidad');
  iNom.value = t0.nombre;
  iNotas.value = t0.notas || '';
  if (iCant) iCant.value = t0.cantidad === '' ? '' : t0.cantidad;

  let tGuardar = null;
  const guardarCampos = () => {
    clearTimeout(tGuardar); tGuardar = null; guardarPendiente = null;
    const t = actual();
    if (!t) return;
    const nombre = iNom.value.trim() || t.nombre;
    const notas = iNotas.value.trim();
    const cantidad = iCant ? (iCant.value === '' ? '' : Math.max(0, Math.round(Number(iCant.value)) || 0)) : t.cantidad;
    if (nombre === t.nombre && notas === (t.notas || '') && String(cantidad) === String(t.cantidad ?? '')) return;
    guardarTrabajos(gid, [{ ...copia(t), nombre, notas, cantidad }]);
  };
  const programar = () => { clearTimeout(tGuardar); guardarPendiente = guardarCampos; tGuardar = setTimeout(guardarCampos, 900); };
  [iNom, iNotas, iCant].forEach((x) => { if (x) { x.addEventListener('input', programar); x.addEventListener('change', guardarCampos); x.addEventListener('blur', guardarCampos); } });
  iNom.addEventListener('keydown', (e) => { if (e.key === 'Enter') iNom.blur(); });

  const borrar = $('#t-borrar');
  borrar.onclick = () => confirmarDoble(borrar, '¿Seguro? Toca otra vez para borrar', () => {
    const t = actual();
    guardarPendiente = null; clearTimeout(tGuardar);
    borrarTrabajo(gid, tid);
    volverA('#/g/' + gid);
    if (t) aviso(`Se borró ${t.nombre}`, 'Deshacer', () => guardarTrabajos(gid, [t]));
  });

  vista = {
    refrescar() {
      const t = actual();
      if (!t) { volverA('#/g/' + gid); return; }
      const e = estatus(t);
      $('#t-titulo').textContent = t.nombre;
      if (document.activeElement !== iNom && !tGuardar && iNom.value !== t.nombre) iNom.value = t.nombre;
      if (document.activeElement !== iNotas && !tGuardar && iNotas.value !== (t.notas || '')) iNotas.value = t.notas || '';
      if (iCant && document.activeElement !== iCant && !tGuardar && String(iCant.value) !== String(t.cantidad ?? '')) iCant.value = t.cantidad === '' ? '' : t.cantidad;
      if (s.usaColor) {
        $('#t-colores').innerHTML = COLORES.map((c) => `<button class="color-mini${t.color === c.n ? ' on' : ''}" data-acc="t-color" data-v="${c.n}" aria-pressed="${t.color === c.n}"><span class="punto" style="background:${c.c}"></span>${c.n}</button>`).join('');
      }
      const hechos = s.pasos.filter((p) => t.pasos && t.pasos[p]).length;
      $('#t-cuenta').textContent = `${hechos} de ${s.pasos.length}`;
      $('#t-barra').innerHTML = seg(e.i, s.pasos.length, 'ancha');
      $('#t-pasos').innerHTML = s.pasos.map((p, k) => {
        const f = t.pasos && t.pasos[p];
        const sigF = k + 1 < s.pasos.length && t.pasos && t.pasos[s.pasos[k + 1]];
        const esSig = !f && k === e.i + 1;
        const clase = f ? 'hecho' : esSig ? 'siguiente' : 'futuro';
        return `<div class="paso ${clase}${f && sigF ? ' linea-on' : ''}">
          <button class="marca" data-acc="t-paso" data-p="${esc(p)}" aria-label="${f ? 'Cambiar fecha de' : 'Marcar hoy'} ${esc(p)}">${f ? ICO.check : esSig ? '<i></i>' : ''}</button>
          <div class="paso-info"><div class="pn">${esc(p)}</div><div class="${esSig ? 'azul' : 't2'}">${f ? esc(fFecha(f, true)) : esSig ? 'Siguiente paso' : 'Sin fecha'}</div></div>
          ${f ? `<button class="pastilla" data-acc="cambiar-fecha" data-p="${esc(p)}">Cambiar fecha</button>` : ''}
        </div>`;
      }).join('');
      const sig = siguientePaso(t);
      const bSig = $('#t-sig');
      bSig.hidden = !sig;
      if (sig) bSig.textContent = `Marcar “${sig}” · hoy ${fFecha(hoy())}`;
      $('#t-nota').textContent = sig ? 'La fecha se guarda sola al marcar cada paso. Toca “Cambiar fecha” si fue otro día.' : '✓ Todos los pasos están completos.';
    },
  };
  acciones['t-paso'] = (b) => {
    const t = actual();
    if (!t) return;
    if (t.pasos && t.pasos[b.dataset.p]) acciones['cambiar-fecha'](b);
    else marcarPaso(gid, tid, b.dataset.p, hoy());
  };
  acciones['sig-detalle'] = () => { const t = actual(); const sig = t && siguientePaso(t); if (sig) marcarPaso(gid, tid, sig, hoy()); };
  acciones['t-color'] = (b) => { const t = actual(); if (t && t.color !== b.dataset.v) guardarTrabajos(gid, [{ ...copia(t), color: b.dataset.v }]); };
  acciones['cambiar-fecha'] = (b) => {
    const t = actual();
    const p = b.dataset.p;
    if (!t || !t.pasos || !t.pasos[p]) return;
    const { el, cerrar } = hoja(`<h2>${esc(p)}</h2>
      <p class="t2">¿Qué día quedó “${esc(p)}”?</p>
      <label class="campo-hoja"><span>Fecha</span><input type="date" id="cf-fecha"></label>
      <div class="botones"><button class="boton secundario" data-cerrar>Cancelar</button><button class="boton primario" id="cf-ok">Guardar fecha</button></div>
      <button class="boton texto-rojo" id="cf-quitar">Quitar “${esc(p)}”</button>`);
    const inp = $('#cf-fecha', el);
    inp.value = t.pasos[p];
    $('#cf-ok', el).onclick = () => { if (!inp.value) return; cerrar(); if (inp.value !== t.pasos[p]) marcarPaso(gid, tid, p, inp.value); };
    $('#cf-quitar', el).onclick = () => { cerrar(); marcarPaso(gid, tid, p, ''); };
  };
  vista.refrescar();
}

// ============================================================
// 4. Agregar: escribir, pegar, dictar o foto de la lista
// ============================================================
function cargarScript(src) {
  return new Promise((ok, mal) => {
    const sc = document.createElement('script');
    sc.src = src; sc.onload = ok; sc.onerror = () => mal(new Error('No se pudo cargar ' + src));
    document.head.append(sc);
  });
}
async function prepararImagen(file) {
  const bmp = await createImageBitmap(file);
  const k = Math.min(1, 1900 / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
  const foto = await new Promise((ok) => c.toBlob(ok, 'image/jpeg', 0.82));
  // Versión en gris y un poco borrosa para el lector: quita las rayas (moiré) de las fotos a una pantalla.
  const l = document.createElement('canvas');
  l.width = c.width; l.height = c.height;
  const ctx = l.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, l.width, l.height);
  ctx.filter = 'grayscale(1) blur(1px) contrast(1.4)';
  ctx.drawImage(c, 0, 0);
  return { lector: l, foto };
}
function base64ABlob(b64, tipo) {
  const bin = atob(b64);
  const arr = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
  return new Blob([arr], { type: tipo });
}

let reco = null, escuchando = false;
function detenerVoz() {
  escuchando = false;
  if (reco) { try { reco.stop(); } catch (e) { /* nada */ } reco = null; }
  const b = $('#ag-voz');
  if (b) b.classList.remove('activo');
}

function vistaAgregar(gid, secId) {
  const g = estado.grupos.get(gid);
  if (!g) return noEncontrado('Este grupo ya no existe.');
  const s = SEC[secId];
  const claveB = `ct2:borrador:${cuenta()}:${gid}:${secId}`;
  let b = { items: [], colorDefecto: '' };
  try { b = { ...b, ...(JSON.parse(localStorage.getItem(claveB) || 'null') || {}) }; } catch (e) { /* nada */ }
  const claveIni = `ct2:inicial:${secId}`;
  let inicial = localStorage.getItem(claveIni);
  if (inicial === null || (inicial && !s.pasos.includes(inicial))) inicial = s.pasos[0];
  // null = ver la lista detectada · 'agregar' = escribir nombres nuevos · 'editar' = corregir la lista como texto
  let escribiendo = b.items.length ? null : 'agregar';
  let omitidas = [];
  const ejemplo = s.usaColor ? 'GARCIA RAMOS JORGE LUIS TABACO\nANA PAOLA RUIZ LEAL NEGRO' : s.id === 'fotos' ? 'Foto grupal 20x25 38\nFotos individuales 12'
    : s.id === 'fototramites' ? 'GARCIA RAMOS JORGE LUIS 6\nANA PAOLA RUIZ LEAL 12' : 'Ceremonia 84\nRetratos individuales 60';

  app.innerHTML = `<div class="pantalla">
    <nav class="barra-nav"><button class="volver" data-acc="volver" data-a="#/g/${esc(gid)}">${ICO.atras}<span>${esc(g.nombre)}</span></button></nav>
    <div class="sobre">${s.titulo}</div><h1 class="titulo-l">Agregar ${s.plural}</h1>
    ${s.usaColor ? '<div class="etiqueta">Color si el nombre no lo trae</div><div class="tiles-color" id="ag-colores"></div>' : ''}
    <div class="dos-botones">
      <button class="boton-blanco" id="ag-voz">${ICO.mic}<span>${s.usaColor ? 'Dictar nombres' : 'Dictar'}</span></button>
      <button class="boton-blanco" id="ag-foto">${ICO.camara}<span>Foto de la lista</span></button>
    </div>
    <input type="file" id="ag-archivo" accept="image/*" hidden>
    <div class="parcial" id="ag-parcial" aria-live="polite"></div>
    <div id="ag-lista"></div>
    <div id="ag-omitidas"></div>
    <button class="boton primario grande" id="ag-guardar"></button>
    <p class="nota" id="ag-nota"></p>
  </div>`;

  const existentes = () => new Set(trabajosDe(estado.grupos.get(gid), secId).map((t) => norm(t.nombre)));
  const guardarB = () => { try { localStorage.setItem(claveB, JSON.stringify(b)); } catch (e) { /* nada */ } };
  const colorDe = (it) => (s.usaColor ? it.color || b.colorDefecto : '');
  const aItems = (texto, mayus) => {
    const ex = existentes();
    return String(texto).split('\n').map((l) => parseLinea(l, s)).filter(Boolean).map((p) => {
      const nombre = mayus ? p.nombre.toLocaleUpperCase('es-MX') : p.nombre;
      const dup = ex.has(norm(nombre));
      return { nombre, color: p.color, cantidad: p.cantidad, incluido: !dup, dup };
    });
  };
  const agregarTexto = (texto, mayus) => {
    const nuevos = aItems(texto, mayus);
    b.items.push(...nuevos);
    if (nuevos.length) escribiendo = null;
    guardarB(); pintar();
    return nuevos.length;
  };
  const comoTexto = () => b.items.map((it) => [it.nombre, it.color ? it.color.toUpperCase() : '', it.cantidad || ''].filter(Boolean).join(' ')).join('\n');

  function pintar() {
    if (s.usaColor) {
      $('#ag-colores').innerHTML = COLORES.map((c) => `<button class="tile${b.colorDefecto === c.n ? ' on' : ''}" data-acc="ag-color" data-v="${c.n}" aria-pressed="${b.colorDefecto === c.n}"><span class="punto grande" style="background:${c.c}"></span><span>${c.n}</span></button>`).join('');
    }
    const caja = $('#ag-lista');
    if (escribiendo) {
      const editando = escribiendo === 'editar';
      const titulo = editando ? 'Editar lista' : b.items.length ? 'Escribe más nombres' : 'Escribe o pega la lista';
      caja.innerHTML = `<div class="lista-cab"><h3>${titulo}</h3>${b.items.length ? '<button class="enlace" data-acc="ag-cancelar-edicion">Cancelar</button>' : ''}</div>
        <div class="tarjeta escribir">
          <textarea id="ag-texto" rows="6" placeholder="${esc(ejemplo)}"></textarea>
          <div class="fila-acciones"><button class="boton-chico" data-acc="ag-mayus">ABC Mayúsculas</button><button class="boton-chico azul" data-acc="ag-leer">${editando ? 'Listo' : 'Agregar a la lista'}</button></div>
        </div>`;
      const ta = $('#ag-texto');
      // Lo que escribes se guarda como borrador por si sales de la pantalla.
      if (editando) ta.value = comoTexto(); else { ta.value = b.texto || ''; ta.oninput = () => { b.texto = ta.value; guardarB(); }; }
    } else {
      const n = b.items.length;
      caja.innerHTML = `<div class="lista-cab"><h3>Detectadas (${n}) <span class="t2">· ${s.usaColor ? 'nombre y color' : 'nombre y fotos'}</span></h3><button class="enlace" data-acc="ag-editar">Editar</button></div>
        <div class="tarjeta lista">${b.items.map((it, k) => filaDetectada(it, k)).join('')}
          <button class="fila-agregar" data-acc="ag-escribir">${ICO.mas}<span>Escribir más</span></button></div>`;
    }
    $('#ag-omitidas').innerHTML = omitidas.length
      ? `<div class="banda gris"><div>Se omitieron ${plural(omitidas.length, 'línea', 'líneas')} de la foto que no terminan en un color (por ejemplo, títulos de la ventana): ${esc(omitidas.slice(0, 3).join(' · '))}${omitidas.length > 3 ? '…' : ''}</div><button class="boton-chico" data-acc="ag-omitidas">Agregarlas</button></div>` : '';
    const incl = b.items.filter((it) => it.incluido);
    const listos = s.usaColor ? incl.filter((it) => colorDe(it)) : incl;
    const faltan = incl.length - listos.length;
    const bg = $('#ag-guardar');
    bg.disabled = !listos.length;
    bg.textContent = listos.length
      ? `Guardar ${plural(listos.length, s.singular, s.plural)}${faltan ? ` (falta${faltan > 1 ? 'n' : ''} ${plural(faltan, 'color', 'colores')})` : ''}`
      : faltan ? 'Elige un color para guardar' : `Guardar ${s.plural}`;
    const comoQueda = inicial ? `Se guardan como “${esc(inicial)}” con la fecha de hoy, ${fFecha(hoy())}.` : 'Se guardan sin marcar (pendientes).';
    $('#ag-nota').innerHTML = (s.usaColor
      ? `La app toma la última palabra (${COLORES.map((c) => c.n).join(', ')}) como el color. `
      : 'Al final de cada línea puedes poner el número de fotos. ') + comoQueda + ' <button class="enlace" data-acc="ag-inicial">Cambiar</button>';
  }
  function filaDetectada(it, k) {
    let der = '';
    if (s.usaColor) {
      const c = colorDe(it);
      der = c ? `<button class="pastilla" data-acc="ag-color-item" data-i="${k}">${punto(c)}${esc(c)}</button>` : `<button class="pastilla naranja" data-acc="ag-color-item" data-i="${k}">Elegir color</button>`;
    } else {
      der = `<button class="pastilla${it.cantidad ? '' : ' tenue'}" data-acc="ag-cant-item" data-i="${k}">${it.cantidad ? esc(it.cantidad) + ' fotos' : '+ fotos'}</button>`;
    }
    return `<div class="fila detectada${it.incluido ? '' : ' fuera'}">
      <button class="check${it.incluido ? ' on' : ''}" data-acc="ag-check" data-i="${k}" aria-label="${it.incluido ? 'Quitar de la lista' : 'Incluir'}" aria-pressed="${it.incluido}">${ICO.check}</button>
      <span class="nom">${esc(it.nombre)}${it.dup ? ' <span class="etq">Ya existe</span>' : ''}</span>${der}</div>`;
  }

  acciones['ag-color'] = (x) => { b.colorDefecto = b.colorDefecto === x.dataset.v ? '' : x.dataset.v; guardarB(); pintar(); };
  acciones['ag-check'] = (x) => { const it = b.items[x.dataset.i]; if (it) { it.incluido = !it.incluido; guardarB(); pintar(); } };
  const enfocar = () => setTimeout(() => { const ta = $('#ag-texto'); if (ta) ta.focus(); }, 50);
  acciones['ag-editar'] = () => { escribiendo = 'editar'; pintar(); enfocar(); };
  acciones['ag-escribir'] = () => { escribiendo = 'agregar'; pintar(); enfocar(); };
  acciones['ag-cancelar-edicion'] = () => { escribiendo = null; pintar(); };
  acciones['ag-mayus'] = () => { const ta = $('#ag-texto'); if (ta) ta.value = ta.value.toLocaleUpperCase('es-MX'); };
  acciones['ag-leer'] = () => {
    const ta = $('#ag-texto');
    const texto = ta ? ta.value : '';
    if (escribiendo === 'editar') {
      // Editar: la lista escrita reemplaza a la anterior (se respeta lo que habías desmarcado).
      const antes = new Map(b.items.map((it) => [norm(it.nombre), it]));
      b.items = aItems(texto, false).map((it) => { const a = antes.get(norm(it.nombre)); return a ? { ...it, incluido: a.incluido } : it; });
      escribiendo = b.items.length ? null : 'agregar';
      guardarB(); pintar();
      return;
    }
    const n = agregarTexto(texto, false);
    if (n) { b.texto = ''; guardarB(); } else aviso('No se encontró ningún nombre. Escribe uno por línea.');
  };
  acciones['ag-omitidas'] = () => { const o = omitidas; omitidas = []; agregarTexto(o.join('\n'), false); };
  acciones['ag-inicial'] = () => {
    const ops = [['', 'Sin marcar (pendiente)'], ...s.pasos.map((p) => [p, `${p} · hoy ${fFecha(hoy())}`])];
    const { el, cerrar } = hoja(`<h2>¿Cómo se guardan?</h2><div class="menu">${ops.map(([v, l]) => `<button class="fila-menu${v === inicial ? ' elegida' : ''}" data-v="${esc(v)}"><span>${esc(l)}</span>${v === inicial ? ICO.check : ''}</button>`).join('')}</div>`);
    el.querySelectorAll('.fila-menu').forEach((x) => { x.onclick = () => { inicial = x.dataset.v; localStorage.setItem(claveIni, inicial); cerrar(); pintar(); }; });
  };
  acciones['ag-color-item'] = (x) => {
    const it = b.items[x.dataset.i];
    if (!it) return;
    const { el, cerrar } = hoja(`<h2>Color de la placa</h2><p class="t2">${esc(it.nombre)}</p>
      <div class="tiles-color">${COLORES.map((c) => `<button class="tile${it.color === c.n ? ' on' : ''}" data-v="${c.n}"><span class="punto grande" style="background:${c.c}"></span><span>${c.n}</span></button>`).join('')}</div>
      ${it.color ? '<button class="boton secundario" data-v="">Usar el color general</button>' : ''}`);
    el.querySelectorAll('[data-v]').forEach((y) => { y.onclick = () => { it.color = y.dataset.v; it.incluido = true; guardarB(); cerrar(); pintar(); }; });
  };
  acciones['ag-cant-item'] = (x) => {
    const it = b.items[x.dataset.i];
    if (!it) return;
    const { el, cerrar } = hoja(`<h2>Número de fotos</h2><p class="t2">${esc(it.nombre)}</p>
      <label class="campo-hoja"><span>Fotos (opcional)</span><input type="number" inputmode="numeric" min="0" id="ci-n"></label>
      <div class="botones"><button class="boton secundario" data-cerrar>Cancelar</button><button class="boton primario" id="ci-ok">Listo</button></div>`);
    const inp = $('#ci-n', el);
    inp.value = it.cantidad || '';
    setTimeout(() => inp.focus(), 250);
    $('#ci-ok', el).onclick = () => { it.cantidad = inp.value === '' ? '' : Math.max(0, Math.round(Number(inp.value)) || 0); guardarB(); cerrar(); pintar(); };
  };

  // ----- Dictado -----
  $('#ag-voz').onclick = async () => {
    const parcial = $('#ag-parcial');
    if (enAndroid) {
      const r = await nativo('dictar', {});
      if (r.error === 'sin-reconocedor') aviso('Este teléfono no tiene dictado por voz. Usa el micrófono del teclado.');
      else if (r.texto) {
        const n = agregarTexto(dividirDictado(r.texto).join('\n'), s.usaColor);
        parcial.textContent = n ? `Se agregó: ${r.texto}` : '';
      }
      return;
    }
    if (escuchando) { detenerVoz(); parcial.textContent = ''; return; }
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) { aviso('Aquí no se puede dictar. Usa el micrófono de tu teclado en el cuadro de la lista.'); acciones['ag-escribir'](); return; }
    reco = new SR();
    reco.lang = 'es-MX';
    reco.continuous = false;
    reco.interimResults = true;
    reco.onresult = (ev) => {
      let p = '';
      for (let i = ev.resultIndex; i < ev.results.length; i++) {
        const r = ev.results[i];
        if (r.isFinal) agregarTexto(dividirDictado(r[0].transcript).join('\n'), s.usaColor); else p += r[0].transcript;
      }
      parcial.textContent = p ? '… ' + p : 'Escuchando… di un nombre y su color, y “siguiente” para el que sigue.';
    };
    reco.onerror = (ev) => {
      if (['not-allowed', 'service-not-allowed', 'audio-capture'].includes(ev.error)) { detenerVoz(); aviso('No se pudo usar el micrófono. Revisa el permiso del micrófono.'); }
    };
    reco.onend = () => {
      if (escuchando && reco) { try { reco.start(); return; } catch (e) { /* se detiene abajo */ } }
      detenerVoz();
      parcial.textContent = '';
    };
    try {
      reco.start();
      escuchando = true;
      $('#ag-voz').classList.add('activo');
      parcial.textContent = 'Escuchando… di un nombre y su color, y “siguiente” para el que sigue. Toca otra vez para terminar.';
    } catch (e) { detenerVoz(); aviso('No se pudo iniciar el dictado.'); }
  };

  // ----- Foto de la lista -----
  const procesarTexto = (texto) => {
    const r = limpiarOCR(texto, s);
    omitidas = r.omitidas;
    const n = agregarTexto(r.lineas.join('\n'), false);
    $('#ag-parcial').textContent = n ? `Se leyeron ${plural(n, 'línea', 'líneas')}. Revisa que estén bien antes de guardar.` : 'No se encontraron nombres en la foto. Intenta con la lista de frente y sin reflejos.';
    pintar();
  };
  const subirFoto = (blob) => {
    if (!blob || estado.modo !== 'listo') return;
    const d = new Date();
    const nombre = `${g.nombre} · ${s.titulo} · ${hoy()} ${pad(d.getHours())}.${pad(d.getMinutes())}.jpg`;
    guardarFotoEnDrive(blob, nombre)
      .then((r) => { if (r) aviso('La foto se guardó en tu Drive (Control de Trabajos › Fotos de listas).'); })
      .catch(() => aviso('La foto no se pudo guardar en Drive (¿sin internet?). Los nombres sí se leyeron.'));
  };
  $('#ag-foto').onclick = () => {
    if (!enAndroid) { $('#ag-archivo').click(); return; }
    const { el, cerrar } = hoja(`<h2>Foto de la lista</h2><div class="menu">
      <button class="fila-menu" data-o="camara">${ICO.camara}<span>Tomar foto</span></button>
      <button class="fila-menu" data-o="galeria">${ICO.galeria}<span>Elegir de la galería</span></button></div>`);
    el.querySelectorAll('[data-o]').forEach((x) => {
      x.onclick = async () => {
        cerrar();
        const parcial = $('#ag-parcial');
        parcial.textContent = 'Leyendo nombres…';
        const r = await nativo('leerFoto', { origen: x.dataset.o });
        if (!$('#ag-parcial')) return;
        if (r.error) { parcial.textContent = ''; if (r.error !== 'cancelado') aviso('No se pudo leer la foto: ' + r.error); return; }
        procesarTexto((r.lineas || []).join('\n'));
        if (r.imagen) subirFoto(base64ABlob(r.imagen, 'image/jpeg'));
      };
    });
  };
  $('#ag-archivo').onchange = async (e) => {
    const file = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!file) return;
    const parcial = $('#ag-parcial');
    parcial.textContent = 'Preparando la foto…';
    try {
      const { lector, foto } = await prepararImagen(file);
      subirFoto(foto);
      if (!window.Tesseract) await cargarScript('https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js');
      parcial.textContent = 'Cargando el lector de texto (la primera vez tarda un poco)…';
      const worker = await window.Tesseract.createWorker('spa', 1, {
        logger: (m) => { if (m.status === 'recognizing text' && $('#ag-parcial')) $('#ag-parcial').textContent = `Leyendo nombres… ${Math.round(m.progress * 100)}%`; },
      });
      const { data } = await worker.recognize(lector);
      await worker.terminate();
      if ($('#ag-parcial')) procesarTexto(data.text || '');
    } catch (err) {
      if ($('#ag-parcial')) $('#ag-parcial').textContent = '';
      aviso('No se pudo leer la foto. Revisa tu internet o escribe/pega la lista.');
    }
  };

  // ----- Guardar -----
  $('#ag-guardar').onclick = () => {
    const g2 = estado.grupos.get(gid);
    if (!g2) return;
    const incl = b.items.filter((it) => it.incluido);
    const listos = s.usaColor ? incl.filter((it) => colorDe(it)) : incl;
    if (!listos.length) return;
    const base = maxOrden(g2) + 1;
    const f = hoy();
    const id0 = nuevoId();
    guardarTrabajos(gid, listos.map((it, k) => ({
      id: id0 + k.toString(36), seccion: s.id, nombre: it.nombre, color: colorDe(it), cantidad: it.cantidad === '' ? '' : it.cantidad,
      pasos: inicial ? { [inicial]: f } : {}, notas: '', creado: f, orden: base + k,
    })));
    const quedan = incl.filter((it) => !listos.includes(it));
    const msg = `Se ${listos.length === 1 ? 'guardó' : 'guardaron'} ${plural(listos.length, s.singular, s.plural)}`;
    if (quedan.length) {
      b.items = quedan;
      guardarB(); pintar();
      aviso(`${msg}. Falta elegir el color de ${quedan.length}.`);
      return;
    }
    try { localStorage.removeItem(claveB); } catch (e) { /* nada */ }
    volverA('#/g/' + gid);
    aviso(msg);
  };

  pintar();
  vista = { refrescar() { if (!estado.grupos.has(gid)) volverA('#/'); } };
}

// ============================================================
// 5. Búsqueda
// ============================================================
const busq = { q: '', sec: '', color: '', estatus: '', fecha: '', grupo: '' };
function resaltar(texto, tokens) {
  const s = String(texto ?? '');
  if (!tokens.length) return esc(s);
  let n = '';
  for (let i = 0; i < s.length; i++) { const x = sinAcento(s[i]).toLowerCase(); n += x.length === 1 ? x : s[i]; }
  const marca = new Array(s.length).fill(false);
  tokens.forEach((tk) => { let i = n.indexOf(tk); while (tk && i >= 0) { for (let k = i; k < i + tk.length; k++) marca[k] = true; i = n.indexOf(tk, i + tk.length); } });
  let out = '', dentro = false;
  for (let i = 0; i < s.length; i++) {
    if (marca[i] && !dentro) { out += '<mark>'; dentro = true; }
    if (!marca[i] && dentro) { out += '</mark>'; dentro = false; }
    out += esc(s[i]);
  }
  return out + (dentro ? '</mark>' : '');
}
function vistaBuscar() {
  const estatusTodos = ['Pendiente', ...new Set(SECCIONES.flatMap((s) => s.pasos))];
  const grupos = listaGrupos().sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
  if (busq.grupo && !estado.grupos.has(busq.grupo)) busq.grupo = '';
  const filtro = (k, etiqueta, ops) => `<label class="filtro" data-k="${k}"><span class="filtro-txt"></span>${ICO.abajo}
    <select data-filtro="${k}" data-etq="${etiqueta}" aria-label="${etiqueta}"><option value="">${etiqueta}: todos</option>${ops.map(([v, l]) => `<option value="${esc(v)}">${esc(l)}</option>`).join('')}</select></label>`;
  app.innerHTML = `<div class="pantalla buscar">
    <div class="fila-buscar"><button class="icono plano" data-acc="volver" data-a="#/" aria-label="Volver">${ICO.atras}</button>
      <div class="caja-buscar">${ICO.buscar}<input id="q" type="search" placeholder="Buscar nombre, placa, grupo, fecha…" autocomplete="off" enterkeyhint="search"><button class="limpiar" data-acc="q-limpiar" aria-label="Borrar búsqueda">${ICO.x}</button></div></div>
    <div class="pestanas-linea" id="b-sec" role="tablist"></div>
    <div class="filtros">
      ${filtro('color', 'Color', COLORES.map((c) => [c.n, c.n]))}
      ${filtro('estatus', 'Estatus', estatusTodos.map((p) => [p, p]))}
      ${filtro('fecha', 'Fecha', [['hoy', 'Hoy'], ['7', 'Últimos 7 días'], ['30', 'Últimos 30 días'], ['mes', 'Este mes']])}
      ${filtro('grupo', 'Grupo', grupos.map((g) => [g.id, g.nombre]))}
    </div>
    <p class="info-res" id="b-info"></p><div id="b-res"></div></div>`;
  const q = $('#q');
  q.value = busq.q;
  app.querySelectorAll('select[data-filtro]').forEach((sel) => {
    const k = sel.dataset.filtro;
    sel.value = busq[k];
    if (sel.value !== busq[k]) busq[k] = '';
    const pintarFiltro = () => {
      const lab = sel.closest('.filtro');
      lab.classList.toggle('on', !!sel.value);
      lab.querySelector('.filtro-txt').textContent = sel.value ? sel.options[sel.selectedIndex].text : sel.dataset.etq;
    };
    pintarFiltro();
    sel.onchange = () => { busq[k] = sel.value; pintarFiltro(); refrescar(); };
  });
  q.addEventListener('input', () => { busq.q = q.value; refrescar(); });
  acciones['b-sec'] = (b) => { busq.sec = b.dataset.v; refrescar(); };
  acciones['q-limpiar'] = () => { q.value = ''; busq.q = ''; refrescar(); q.focus(); };
  function refrescar() {
    $('#b-sec').innerHTML = [['', 'Todo'], ...SECCIONES.map((s) => [s.id, s.titulo])]
      .map(([k, l]) => `<button role="tab" aria-selected="${busq.sec === k}" class="${busq.sec === k ? 'on' : ''}" data-acc="b-sec" data-v="${k}">${l}</button>`).join('');
    $('.caja-buscar').classList.toggle('con-texto', !!busq.q);
    const tokens = norm(busq.q).trim().split(/\s+/).filter(Boolean);
    const filtros = busq.sec || busq.color || busq.estatus || busq.fecha;
    if (!tokens.length && !filtros && !busq.grupo) {
      $('#b-info').innerHTML = 'Busca en nombres, grupos, colores, estatus, fechas (por ejemplo “12 dic”) y notas.';
      $('#b-res').innerHTML = '';
      return;
    }
    let desde = '';
    const hasta = hoy();
    if (busq.fecha === 'hoy') desde = hoy();
    else if (busq.fecha === '7') desde = sumarDias(hoy(), -6);
    else if (busq.fecha === '30') desde = sumarDias(hoy(), -29);
    else if (busq.fecha === 'mes') desde = hoy().slice(0, 8) + '01';
    const gruposEnc = [];
    const res = [];
    listaGrupos().forEach((g) => {
      if (busq.grupo && g.id !== busq.grupo) return;
      if (tokens.length && !filtros) {
        const tg = norm([g.nombre, g.notas, fFecha(g.entrega, true), fNum(g.entrega), g.entregado && 'entregado', fFecha(g.entregado, true)].join(' '));
        if (tokens.every((tk) => tg.includes(tk))) gruposEnc.push(g);
      }
      trabajosDe(g).forEach((t) => {
        const s = SEC[t.seccion];
        if (busq.sec && t.seccion !== busq.sec) return;
        if (busq.color && t.color !== busq.color) return;
        const e = estatus(t);
        if (busq.estatus && e.nombre !== busq.estatus) return;
        if (desde) {
          const fechas = [...Object.values(t.pasos || {}), t.creado];
          if (!fechas.some((f) => f && f >= desde && f <= hasta)) return;
        }
        if (tokens.length) {
          const txt = norm([t.nombre, t.color, g.nombre, s.titulo, s.singular, e.nombre, t.cantidad, t.cantidad ? t.cantidad + ' fotos' : '', t.notas,
            ...Object.entries(t.pasos || {}).flatMap(([p, f]) => [p, fFecha(f, true), fNum(f)])].join(' '));
          if (!tokens.every((tk) => txt.includes(tk))) return;
        }
        res.push({ g, t, e, s });
      });
    });
    const max = 300;
    $('#b-info').innerHTML = `<b>${plural(res.length, 'resultado', 'resultados')}</b>${gruposEnc.length ? ` y ${plural(gruposEnc.length, 'grupo', 'grupos')}` : ''} · busca en nombres, grupos, colores, estatus, fechas y notas${res.length > max ? ` · se muestran los primeros ${max}` : ''}`;
    const htmlGrupos = gruposEnc.length ? `<h3 class="sub-res">Grupos</h3><div class="tarjeta lista">${gruposEnc.map((g) =>
      `<a class="fila" href="#/g/${esc(g.id)}"><div class="izq"><div class="t1">${resaltar(g.nombre, tokens)}</div><div class="t2">${lineaEntrega(g)}</div></div><span class="flecha">${ICO.adelante}</span></a>`).join('')}</div>` : '';
    const htmlRes = res.length ? `${gruposEnc.length ? '<h3 class="sub-res">Trabajos</h3>' : ''}<div class="tarjeta lista">${res.slice(0, max).map(({ g, t, e, s }) => {
      const det = [`${cap(s.singular)}${s.usaColor && t.color ? ` ${punto(t.color)}${esc(t.color)}` : ''}`];
      if (s.usaCantidad && t.cantidad) det.push(`${esc(t.cantidad)} fotos`);
      det.push(esc(g.nombre));
      return `<a class="fila" href="#/t/${esc(g.id)}/${esc(t.id)}"><div class="izq"><div class="t1">${resaltar(t.nombre, tokens)}</div><div class="t2">${det.join(' · ')}</div></div>
        <div class="der-txt"><div class="est-n${e.i < 0 ? ' tenue' : ''}">${esc(e.nombre)}</div><div class="t2">${esc(fFecha(e.fecha))}</div></div></a>`;
    }).join('')}</div>` : (gruposEnc.length ? '' : '<div class="vacio">No se encontró nada. Prueba con otra palabra.</div>');
    $('#b-res').innerHTML = htmlGrupos + htmlRes;
  }
  vista = { refrescar };
  refrescar();
  if (!busq.q) setTimeout(() => q.focus(), 80);
}

// ============================================================
// Versión nueva (solo en la app de Android)
// La app revisa en GitHub (Releases) si publicaste una versión nueva, la descarga
// y abre el instalador de Android. Ver la guía: "Actualizar la app".
// ============================================================
const act = { info: null, siguiente: 0, fase: '', hecho: 0, total: 0, error: '', el: null };
const puedeActualizar = () => enAndroid && typeof window.AndroidApp.buscarActualizacion === 'function';
function versionApp() {
  try {
    if (enAndroid && typeof window.AndroidApp.version === 'function') return window.AndroidApp.version() || VERSION;
  } catch (e) { /* app sin este dato */ }
  return VERSION;
}
const mb = (b) => (b / 1048576).toLocaleString('es-MX', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const ERRORES_ACT = {
  'sin-red': 'No hay internet o GitHub no respondió. Intenta otra vez en un momento.',
  servidor: 'GitHub no respondió bien. Intenta otra vez más tarde.',
  metadatos: 'No se pudo leer el archivo output-metadata.json de la versión publicada en GitHub.',
  'sin-apk': 'A la versión publicada en GitHub le falta el archivo del APK (app-release.apk).',
  'otra-app': 'Lo que está publicado en GitHub es de otra app.',
  'otra-llave': 'La versión publicada no está firmada con la llave de la app, y Android no la instalaría encima. Hay que generar el APK firmado con la llave original (llave-trabajos.jks) y publicarlo otra vez.',
  'misma-version': 'El APK publicado en GitHub no es más nuevo que el que ya tienes (al generarlo, hay que subir el número versionCode).',
  'apk-danado': 'El archivo se descargó incompleto o dañado. Intenta otra vez.',
  espacio: 'No hay espacio suficiente en el teléfono para descargar la actualización.',
  'sin-instalador': 'Este teléfono no dejó abrir el instalador de Android.',
  'sin-ajuste': 'No se pudo abrir el ajuste. Ve a Ajustes › Apps › Control de Trabajos › Instalar apps desconocidas y actívalo.',
  'al-dia': 'Ya tienes la versión más nueva.',
};

async function revisarActualizacion(manual) {
  if (!puedeActualizar()) return;
  if (!manual && Date.now() < act.siguiente) return;
  act.siguiente = Date.now() + 10 * 60e3;  // si falla (sin internet), se intenta otra vez en 10 minutos
  const r = await nativo('buscarActualizacion', {});
  if (r.error) {
    if (manual) aviso(ERRORES_ACT[r.error] || 'No se pudo revisar si hay una versión nueva.');
    return;
  }
  act.siguiente = Date.now() + 3 * 3600e3;  // la siguiente revisión, en 3 horas
  if (!r.hay || (act.info && act.info.codigo !== r.codigo)) act.fase = '';  // otra versión: empieza de nuevo
  act.info = r.hay ? r : null;
  pintarAct();
  if (vista && vista.refrescar === refrescarInicio) refrescarInicio();
  if (!r.hay) {
    if (manual) aviso(`Ya tienes la versión más nueva (${r.nombreInstalada || versionApp()}).`);
    return;
  }
  // La ventana sale sola una vez por versión (o si ya estaba descargada); después queda el aviso del inicio.
  if (manual || r.listo || localStorage.getItem('ct2:act-avisada') !== String(r.codigo)) avisarActualizacion();
}
function avisarActualizacion() {
  if (estado.modo === 'iniciando' || estado.modo === 'preparando') { setTimeout(avisarActualizacion, 1500); return; }
  if (!act.info) return;
  localStorage.setItem('ct2:act-avisada', String(act.info.codigo));
  hojaActualizacion();
}
function avisoAct() {
  if (!act.info) return '';
  return `<div class="banda"><div><b>Versión nueva: ${esc(act.info.nombre || '')}.</b> Instálala para tener lo más reciente.</div><button class="boton-chico azul" data-acc="actualizar">Actualizar</button></div>`;
}
function filaActualizar() {
  if (!puedeActualizar()) return '';
  return act.info
    ? `<button class="fila-menu azul" data-acc="actualizar">${ICO.descargar}<span>Actualizar a la versión ${esc(act.info.nombre || '')}</span></button>`
    : `<button class="fila-menu" data-acc="buscar-act">${ICO.descargar}<span>Buscar actualización</span></button>`;
}
acciones.actualizar = () => { cerrarHojas(); hojaActualizacion(); };
acciones['buscar-act'] = () => { cerrarHojas(); aviso('Buscando una versión nueva…'); revisarActualizacion(true); };

function hojaActualizacion() {
  const i = act.info;
  if (!i || (act.el && act.el.isConnected)) return;
  const { el } = hoja(`<div class="act-cab"><i class="ico-sec">${ICO.descargar}</i><div><div class="sobre">Actualización disponible</div><h2>Versión ${esc(i.nombre || String(i.codigo))}</h2></div></div>
    <p class="t2">Tienes la ${esc(i.nombreInstalada || versionApp())}. La nueva se descarga desde GitHub y luego Android te pregunta si quieres actualizar: toca <b>Actualizar</b>. Tus datos no se borran.</p>
    <div id="act-estado"></div>
    <div class="botones"><button class="boton secundario" data-cerrar>Después</button><button class="boton primario" id="act-ok"></button></div>`);
  act.el = el;
  $('#act-ok', el).onclick = async () => {
    if (act.fase === 'permiso') { nativo('permisoInstalar', {}); return; }
    if (act.fase === 'descargando' || act.fase === 'revisando') return;
    Object.assign(act, { fase: 'descargando', hecho: 0, total: 0, error: '' });
    pintarAct();
    const r = await nativo('actualizar', {});
    if (r.error && r.error !== 'ocupado') { Object.assign(act, { fase: 'error', error: r.error }); pintarAct(); }
  };
  pintarAct();
}
function pintarAct() {
  const el = act.el;
  if (!el || !el.isConnected) return;
  let h = '';
  let txt = act.info && act.info.listo ? 'Instalar' : 'Actualizar';
  let ocupado = false;
  if (act.fase === 'descargando') {
    const p = act.total ? Math.min(100, Math.round((act.hecho / act.total) * 100)) : 0;
    h = `<div class="progreso${act.total ? '' : ' sin-total'}"><i style="width:${p}%"></i></div>
      <div class="t2 centro">${act.total ? `Descargando… ${mb(act.hecho)} de ${mb(act.total)} MB` : 'Conectando con GitHub…'}</div>`;
    txt = 'Descargando…';
    ocupado = true;
  } else if (act.fase === 'revisando') {
    h = '<div class="progreso"><i style="width:100%"></i></div><div class="t2 centro">Revisando el archivo…</div>';
    txt = 'Revisando…';
    ocupado = true;
  } else if (act.fase === 'permiso') {
    h = '<div class="banda naranja"><div><b>Solo la primera vez:</b> Android pide permiso para que esta app instale sus actualizaciones. Toca <b>Dar permiso</b>, activa <b>“Permitir de esta fuente”</b> y regresa con la flecha de atrás.</div></div>';
    txt = 'Dar permiso';
  } else if (act.fase === 'instalando') {
    h = '<div class="banda"><div>Toca <b>Actualizar</b> en la ventana de Android. La app se cierra un momento mientras se instala; al terminar toca <b>Abrir</b> (o ábrela otra vez).</div></div>';
    txt = 'Instalar otra vez';
  } else if (act.fase === 'error') {
    h = `<div class="banda rojo"><div>${esc(ERRORES_ACT[act.error] || 'No se pudo descargar la actualización. Intenta otra vez.')}</div></div>`;
    txt = 'Intentar otra vez';
  }
  $('#act-estado', el).innerHTML = h;
  const b = $('#act-ok', el);
  b.textContent = txt;
  b.disabled = ocupado;
}
// Avisos de la app de Android: descargando / revisando / permiso / instalando / error.
window.__actualizacion = (e) => {
  if (!e || !e.fase) return;
  if (e.fase === 'error' && e.error === 'al-dia') {
    Object.assign(act, { fase: '', info: null });
    if (act.el && act.el.isConnected) act.el.cerrar();
    if (vista && vista.refrescar === refrescarInicio) refrescarInicio();
    aviso(ERRORES_ACT['al-dia']);
    return;
  }
  act.fase = e.fase;
  if (e.fase === 'descargando') { act.hecho = Number(e.hecho) || 0; act.total = Number(e.total) || 0; }
  if (e.fase === 'error') act.error = e.error || '';
  if (e.fase === 'instalando' && act.info) act.info.listo = true;
  // Si la ventana estaba cerrada y la persona tiene que hacer algo, se vuelve a abrir.
  if ((e.fase === 'permiso' || e.fase === 'error') && !(act.el && act.el.isConnected)) hojaActualizacion();
  pintarAct();
};

// ============================================================
// Arranque
// ============================================================
if (!enAndroid && 'serviceWorker' in navigator && location.protocol === 'https:') {
  navigator.serviceWorker.register('sw.js').catch(() => { /* sin modo sin conexión */ });
}
document.documentElement.classList.toggle('android', enAndroid);
mostrar();
iniciar(alCambiarDatos, (msg) => aviso(msg));
if (enAndroid && window.AndroidApp.listo) window.AndroidApp.listo();
if (puedeActualizar()) {
  setTimeout(() => revisarActualizacion(false), 2500);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') revisarActualizacion(false); });
}
