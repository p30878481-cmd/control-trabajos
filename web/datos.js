// Control de Trabajos — dónde viven los datos.
// 1) Al instante, en este dispositivo (así funciona sin señal).
// 2) En la hoja de Google Sheets de TU Google Drive, que se sincroniza sola.
// Cada cuenta de Google tiene su propia hoja: al entrar con otra cuenta solo se ven los datos de esa cuenta.
import * as G from './google.js';
import * as H from './hoja.js';
import { SECCIONES } from './ajustes.js';
import { leerCSV, seccionDe, sinAcento } from './lista.js';

// modo: iniciando | local | entrar | preparando | listo
// sync: ok | pendiente | subiendo | sin-red | conectar | error
export const estado = {
  modo: 'iniciando', usuario: null, grupos: new Map(), error: '',
  sync: 'ok', syncError: '', hoja: null, ultimaSync: '', pendientes: 0,
};

const ULTIMO = 'ct2:ultimo';
const ANTERIOR = 'control-trabajos-datos-v1';
let avisar = () => {};
let alAviso = () => {};
let pend = nuevoPend();
let version = 0;
let hojaLista = false;
let reintentosHoja = 0;

function nuevoPend() { return { g: new Map(), t: new Map(), bg: new Set(), bt: new Set() }; }
const contarPend = () => pend.g.size + pend.t.size + pend.bg.size + pend.bt.size;
const ahora = () => new Date().toISOString();
const pad = (n) => String(n).padStart(2, '0');
const hoy = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const copia = (o) => JSON.parse(JSON.stringify(o));
const norm = (s) => sinAcento(s).toLowerCase().trim();
export const nuevoId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
export const cuenta = () => (estado.usuario ? estado.usuario.correo : 'local');
const claveDatos = () => 'ct2:datos:' + cuenta();
const enNube = () => !!estado.usuario && (estado.modo === 'listo' || estado.modo === 'preparando');
const SEC = Object.fromEntries(SECCIONES.map((s) => [s.id, s]));

function normGrupo(g) {
  return {
    id: String(g.id), nombre: g.nombre || '', entrega: g.entrega || '', entregado: g.entregado || '', notas: g.notas || '',
    creado: g.creado || '', actualizado: g.actualizado || '', trabajos: {},
  };
}
function normTrabajo(t) {
  return {
    id: String(t.id), grupo: String(t.grupo || ''), seccion: t.seccion, nombre: t.nombre || '', color: t.color || '',
    cantidad: t.cantidad === '' || t.cantidad == null || Number.isNaN(Number(t.cantidad)) ? '' : Number(t.cantidad),
    pasos: { ...(t.pasos || {}) }, notas: t.notas || '', creado: t.creado || '', orden: Number(t.orden) || 0, actualizado: t.actualizado || '',
  };
}
const sinTrabajos = (g) => { const { trabajos, ...resto } = g; return resto; };
function indiceTrabajos() {
  const m = new Map();
  estado.grupos.forEach((g) => Object.values(g.trabajos).forEach((t) => m.set(t.id, t)));
  return m;
}

// ---------- Copia en este dispositivo ----------
function guardarCache() {
  const grupos = [], trabajos = [];
  estado.grupos.forEach((g) => { grupos.push(sinTrabajos(g)); Object.values(g.trabajos).forEach((t) => trabajos.push(t)); });
  const d = { v: 2, grupos, trabajos, hoja: estado.hoja, ultimaSync: estado.ultimaSync, pend: { g: [...pend.g], t: [...pend.t], bg: [...pend.bg], bt: [...pend.bt] } };
  try { localStorage.setItem(claveDatos(), JSON.stringify(d)); } catch (e) { alAviso('No se pudo guardar en este dispositivo (sin espacio).'); }
  estado.pendientes = contarPend();
}
function cargarCache() {
  let d = null;
  try { d = JSON.parse(localStorage.getItem(claveDatos()) || 'null'); } catch (e) { d = null; }
  d = d || {};
  const m = new Map();
  (d.grupos || []).forEach((g) => m.set(String(g.id), normGrupo(g)));
  (d.trabajos || []).forEach((t) => { const g = m.get(String(t.grupo)); if (g) g.trabajos[t.id] = normTrabajo(t); });
  estado.grupos = m;
  const p = d.pend || {};
  pend = { g: new Map(p.g || []), t: new Map(p.t || []), bg: new Set(p.bg || []), bt: new Set(p.bt || []) };
  version = Math.max(0, ...pend.g.values(), ...pend.t.values());
  estado.hoja = d.hoja || null;
  estado.ultimaSync = d.ultimaSync || '';
  estado.pendientes = contarPend();
  return !!d.grupos;
}

// ---------- Arranque, entrar y salir ----------
export function iniciar(onCambio, onAviso) {
  avisar = onCambio;
  alAviso = onAviso || (() => {});
  if (!G.configurada()) {
    estado.modo = 'local';
    cargarCache();
    avisar();
    return;
  }
  G.precargar();
  let u = null;
  try { u = JSON.parse(localStorage.getItem(ULTIMO) || 'null'); } catch (e) { u = null; }
  if (u && u.correo) {
    estado.usuario = u;
    G.setCorreo(u.correo);
    cargarCache();
    estado.modo = 'listo';
    estado.sync = G.enAndroid ? 'subiendo' : 'conectar';
    avisar();
    if (G.enAndroid) sincronizar();
  } else {
    estado.modo = 'entrar';
    avisar();
  }
  window.addEventListener('online', () => sincronizarSiToca(true));
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') sincronizarSiToca(false); });
  setInterval(() => { if (document.visibilityState === 'visible') sincronizarSiToca(false); }, 60000);
}

function sincronizarSiToca(forzar) {
  if (!enNube()) return;
  if (!G.enAndroid && !G.hayToken()) return;
  const pasado = Date.now() - (Date.parse(estado.ultimaSync) || 0);
  if (forzar || contarPend() || pasado > 45000) sincronizar();
}

export async function entrar() {
  estado.error = '';
  let u;
  try {
    u = await G.entrar();
  } catch (e) {
    if (e.tipo !== 'cancelado') estado.error = e.message;
    avisar();
    return;
  }
  estado.usuario = u;
  try { localStorage.setItem(ULTIMO, JSON.stringify(u)); } catch (e) { /* sin espacio */ }
  hojaLista = false;
  const habia = cargarCache();
  estado.modo = habia ? 'listo' : 'preparando';
  estado.sync = 'subiendo';
  avisar();
  await sincronizar();
  if (estado.modo === 'preparando') { estado.modo = 'listo'; avisar(); }
}

// En el navegador: abre la ventana de Google dentro del toque del usuario.
export function conectar() {
  const p = G.obtenerToken({ interactivo: true });
  estado.sync = 'subiendo';
  avisar();
  p.then(() => sincronizar()).catch((e) => {
    estado.sync = 'conectar';
    estado.syncError = e.tipo === 'cancelado' ? '' : e.message;
    avisar();
  });
}

export async function salir() {
  const correo = estado.usuario && estado.usuario.correo;
  clearTimeout(tProg);
  try { await G.salir(); } catch (e) { /* nada */ }
  if (correo) {
    const borrar = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && (k === 'ct2:datos:' + correo || k.startsWith('ct2:borrador:' + correo + ':'))) borrar.push(k);
    }
    borrar.forEach((k) => localStorage.removeItem(k));
  }
  localStorage.removeItem(ULTIMO);
  estado.usuario = null; estado.grupos = new Map(); estado.hoja = null; estado.ultimaSync = '';
  estado.sync = 'ok'; estado.syncError = ''; estado.error = ''; estado.pendientes = 0;
  pend = nuevoPend(); hojaLista = false;
  estado.modo = 'entrar';
  avisar();
}

// ---------- Escribir (al instante en el dispositivo, luego en Google) ----------
function marcar(tipo, id) { version++; pend[tipo].set(id, version); }
function cambio() {
  if (!estado.usuario) pend = nuevoPend(); // modo de prueba: no hay nada que subir
  guardarCache();
  if (enNube()) { estado.sync = estado.sync === 'subiendo' ? 'subiendo' : 'pendiente'; programar(); }
  avisar();
}

export function guardarGrupo(datos) {
  const actual = estado.grupos.get(datos.id);
  const g = normGrupo({ ...(actual ? sinTrabajos(actual) : {}), ...datos, actualizado: ahora() });
  g.trabajos = actual ? actual.trabajos : {};
  estado.grupos.set(g.id, g);
  pend.bg.delete(g.id);
  marcar('g', g.id);
  cambio();
}

export function borrarGrupo(id) {
  const g = estado.grupos.get(id);
  if (!g) return;
  Object.keys(g.trabajos).forEach((tid) => { pend.t.delete(tid); pend.bt.add(tid); });
  pend.g.delete(id);
  pend.bg.add(id);
  estado.grupos.delete(id);
  cambio();
}

// Guarda uno o varios trabajos completos de un grupo.
export function guardarTrabajos(gid, lista) {
  const g = estado.grupos.get(gid);
  if (!g || !lista.length) return;
  const t0 = ahora();
  lista.forEach((t) => {
    const n = normTrabajo({ ...copia(t), grupo: gid, actualizado: t0 });
    g.trabajos[n.id] = n;
    pend.bt.delete(n.id);
    marcar('t', n.id);
  });
  cambio();
}

export function borrarTrabajo(gid, tid) {
  const g = estado.grupos.get(gid);
  if (!g || !g.trabajos[tid]) return;
  delete g.trabajos[tid];
  pend.t.delete(tid);
  pend.bt.add(tid);
  cambio();
}

// Deshacer "borrar grupo": lo vuelve a poner con todos sus trabajos.
export function restaurarGrupo(g) {
  guardarGrupo(sinTrabajos(g));
  guardarTrabajos(g.id, Object.values(g.trabajos));
}

// ---------- Sincronizar con Google Sheets ----------
let tProg = null;
let corriendo = false;
let otraVez = false;
function programar(ms = 1500) { clearTimeout(tProg); tProg = setTimeout(() => sincronizar(), ms); }

export async function sincronizar() {
  if (!enNube()) return;
  if (corriendo) { otraVez = true; return; }
  corriendo = true;
  clearTimeout(tProg);
  const correo = estado.usuario.correo;
  const sigue = () => estado.usuario && estado.usuario.correo === correo;
  if (estado.sync !== 'subiendo') { estado.sync = 'subiendo'; avisar(); }
  try {
    if (!hojaLista || !estado.hoja) {
      const h = await H.abrirOCrear(estado.hoja);
      if (!sigue()) return;
      if (h.nueva) marcarTodo(); // hoja nueva (o la anterior se borró): se sube todo lo que hay aquí
      estado.hoja = { id: h.id, url: h.url, carpetaId: h.carpetaId };
      hojaLista = true;
      reintentosHoja = 0;
    }
    const remoto = await H.leer(estado.hoja.id);
    if (!sigue()) return;
    rescatar(remoto);
    const sG = new Map(pend.g), sT = new Map(pend.t), sBG = new Set(pend.bg), sBT = new Set(pend.bt);
    const mg = new Map(), mt = new Map();
    const reparados = reparar(remoto, mg, mt);
    const locT = indiceTrabajos();
    // Lo cambiado aquí gana si es más reciente que lo que hay en la hoja.
    sG.forEach((v, id) => { const l = estado.grupos.get(id); if (!l) return; const r = mg.get(id); if (!r || (l.actualizado || '') >= (r.actualizado || '')) mg.set(id, sinTrabajos(l)); });
    sT.forEach((v, id) => { const l = locT.get(id); if (!l) return; const r = mt.get(id); if (!r || (l.actualizado || '') >= (r.actualizado || '')) mt.set(id, l); });
    sBG.forEach((id) => mg.delete(id));
    sBT.forEach((id) => mt.delete(id));
    if (sG.size || sT.size || sBG.size || sBT.size || reparados) {
      await H.escribir(estado.hoja.id, [...mg.values()], [...mt.values()], remoto.filasG, remoto.filasT);
      if (!sigue()) return;
    }
    sG.forEach((v, id) => { if (pend.g.get(id) === v) pend.g.delete(id); });
    sT.forEach((v, id) => { if (pend.t.get(id) === v) pend.t.delete(id); });
    sBG.forEach((id) => pend.bg.delete(id));
    sBT.forEach((id) => pend.bt.delete(id));
    aplicar(mg, mt);
    estado.ultimaSync = ahora();
    estado.syncError = '';
    estado.sync = contarPend() ? 'pendiente' : 'ok';
    if (contarPend()) otraVez = true;
    guardarCache();
    avisar();
  } catch (e) {
    if (!sigue()) return;
    const tipo = e && e.tipo;
    estado.sync = tipo === 'sin-red' ? 'sin-red' : tipo === 'conectar' ? 'conectar' : 'error';
    estado.syncError = (e && e.message) || 'Error';
    if (tipo === 'no-existe' && reintentosHoja < 1) { reintentosHoja++; hojaLista = false; estado.hoja = null; otraVez = true; }
    if (tipo === 'temporal') programar(20000);
    avisar();
  } finally {
    corriendo = false;
    if (otraVez) { otraVez = false; programar(600); }
  }
}

function marcarTodo() {
  estado.grupos.forEach((g) => { marcar('g', g.id); Object.keys(g.trabajos).forEach((tid) => marcar('t', tid)); });
}

// Un teléfono (o la página) con una versión anterior de la app borra de la hoja, al guardar, las secciones que
// no conoce. Lo que falte de esas secciones se vuelve a subir desde la copia de este dispositivo.
function rescatar(remoto) {
  if (!remoto.desconocidas.length) return;
  const grupos = new Set(remoto.grupos.map((g) => g.id));
  const enHoja = new Set(remoto.trabajos.map((t) => t.id));
  estado.grupos.forEach((g) => {
    if (!grupos.has(g.id)) return;
    Object.values(g.trabajos).forEach((t) => { if (remoto.desconocidas.includes(t.seccion) && !enHoja.has(t.id)) marcar('t', t.id); });
  });
}

// Filas escritas a mano en la hoja: les pone ID y, si traen el nombre del grupo, las acomoda en ese grupo.
function reparar(remoto, mg, mt) {
  let n = 0;
  const porNombre = new Map();
  remoto.grupos.forEach((g) => {
    if (!g.id) { g.id = nuevoId(); g.creado = g.creado || hoy(); g.actualizado = g.actualizado || ahora(); n++; }
    if (mg.has(g.id)) return;
    mg.set(g.id, g);
    if (g.nombre && !porNombre.has(norm(g.nombre))) porNombre.set(norm(g.nombre), g.id);
  });
  remoto.trabajos.forEach((t, k) => {
    if (!t.grupo && t.grupoNombre) {
      let gid = porNombre.get(norm(t.grupoNombre));
      if (!gid) {
        const g = { id: nuevoId() + 'g' + k.toString(36), nombre: t.grupoNombre, entrega: '', entregado: '', notas: '', creado: hoy(), actualizado: ahora() };
        mg.set(g.id, g); porNombre.set(norm(g.nombre), g.id); gid = g.id;
      }
      t.grupo = gid; n++;
    }
    if (!t.id) { t.id = nuevoId() + k.toString(36); t.creado = t.creado || hoy(); t.actualizado = t.actualizado || ahora(); n++; }
    delete t.grupoNombre;
    if (!mt.has(t.id)) mt.set(t.id, t);
  });
  return n;
}

// Pone en pantalla lo que hay en la hoja, sin perder lo que se cambió aquí mientras se sincronizaba.
function aplicar(mg, mt) {
  const locT = indiceTrabajos();
  const nuevo = new Map();
  mg.forEach((g) => nuevo.set(g.id, normGrupo(g)));
  pend.g.forEach((v, id) => { const l = estado.grupos.get(id); if (l) nuevo.set(id, normGrupo(l)); });
  pend.bg.forEach((id) => nuevo.delete(id));
  const poner = (t) => { const g = nuevo.get(String(t.grupo)); if (g) g.trabajos[t.id] = normTrabajo(t); };
  mt.forEach((t) => { if (!pend.t.has(t.id) && !pend.bt.has(t.id)) poner(t); });
  pend.t.forEach((v, id) => { const l = locT.get(id); if (l) poner(l); });
  estado.grupos = nuevo;
}

// ---------- Fotos de listas a Google Drive ----------
export async function guardarFotoEnDrive(blob, nombre) {
  if (!enNube()) return null;
  if (!estado.hoja) await sincronizar();
  return H.subirFoto(blob, nombre, estado.hoja && estado.hoja.carpetaId);
}

// ---------- Importar datos ----------
export function hayDatosAnteriores() {
  try { const d = JSON.parse(localStorage.getItem(ANTERIOR) || 'null'); return !!(d && d.grupos && Object.keys(d.grupos).length); } catch (e) { return false; }
}

// Datos que la versión anterior guardó en este dispositivo ("modo de prueba").
export function importarAnteriores() {
  let d = null;
  try { d = JSON.parse(localStorage.getItem(ANTERIOR) || 'null'); } catch (e) { d = null; }
  const grupos = Object.values((d && d.grupos) || {});
  let nt = 0;
  grupos.forEach((g) => {
    const id = estado.grupos.has(g.id) ? nuevoId() : g.id;
    guardarGrupo({ id, nombre: g.nombre || 'Sin nombre', entrega: g.entrega || '', entregado: g.entregado || '', notas: g.notas || '', creado: g.creado || hoy() });
    const ts = Object.values(g.trabajos || {}).filter((t) => SEC[t.seccion]);
    nt += ts.length;
    if (ts.length) guardarTrabajos(id, ts);
  });
  return { grupos: grupos.length, trabajos: nt };
}

// CSV: el que descargaba la versión anterior ("Descargar todo para Excel") o la pestaña Trabajos de la hoja.
export function importarCSV(texto) {
  const filas = leerCSV(texto);
  const PASOS = [...new Set(SECCIONES.flatMap((s) => s.pasos))];
  const porNombre = new Map([...estado.grupos.values()].map((g) => [norm(g.nombre), g.id]));
  const nuevos = new Map();
  let nt = 0, ng = 0;
  filas.forEach((f, k) => {
    const nombreGrupo = (f.grupo || '').trim();
    if (!nombreGrupo) return;
    let gid = porNombre.get(norm(nombreGrupo));
    if (!gid) {
      gid = nuevoId() + 'i' + k.toString(36);
      guardarGrupo({ id: gid, nombre: nombreGrupo, entrega: H.fechaDe(f['entrega del grupo'] || f.entrega), entregado: H.fechaDe(f['grupo entregado']), notas: '', creado: hoy() });
      porNombre.set(norm(nombreGrupo), gid);
      ng++;
    }
    const sec = seccionDe(f.seccion);
    const nombre = (f.nombre || '').trim();
    if (!sec || !nombre) return;
    const pasos = {};
    PASOS.forEach((p) => { const v = H.fechaDe(f[norm(p)]); if (v) pasos[p] = v; });
    const cant = String(f['numero de fotos'] || f.fotos || '').replace(/[^\d]/g, '');
    if (!nuevos.has(gid)) nuevos.set(gid, []);
    nuevos.get(gid).push({ id: nuevoId() + k.toString(36), seccion: sec, nombre, color: f.color || '', cantidad: cant ? Number(cant) : '', pasos, notas: f.notas || '', creado: hoy(), orden: k });
    nt++;
  });
  nuevos.forEach((lista, gid) => guardarTrabajos(gid, lista));
  return { grupos: ng, trabajos: nt };
}

// ---------- Modo de prueba ----------
export function cargarEjemplo() {
  const d = (n) => { const x = new Date(); x.setDate(x.getDate() + n); return `${x.getFullYear()}-${pad(x.getMonth() + 1)}-${pad(x.getDate())}`; };
  const g1 = nuevoId() + 'a', g2 = nuevoId() + 'b', g3 = nuevoId() + 'c';
  guardarGrupo({ id: g1, nombre: 'UNACH Medicina B', entrega: d(3), creado: d(-7) });
  guardarGrupo({ id: g2, nombre: 'Prepa Hidalgo 6°A', entrega: d(6), creado: d(-4) });
  guardarGrupo({ id: g3, nombre: 'XV años Familia Ruiz', entrega: d(11), creado: d(-9) });
  let o = 0;
  const t = (seccion, nombre, extra, pasos) => ({ id: nuevoId() + (o++).toString(36), seccion, nombre, color: '', cantidad: '', notas: '', creado: d(-6), orden: o, ...extra, pasos });
  const placas = ['GARCIA RAMOS JORGE LUIS', 'ANA PAOLA RUIZ LEAL', 'MENDEZ CRUZ DIEGO', 'SOFIA TORRES VEGA', 'PEREZ LARA ANA', 'LOPEZ HERNANDEZ MARIA FERNANDA'];
  guardarTrabajos(g1, [
    ...placas.map((n, i) => t('placas', n, { color: ['Tabaco', 'Negro', 'Plata', 'Dorado', 'Plata', 'Negro'][i] }, i < 4 ? { Editado: d(-4), Grabado: d(-2) } : { Editado: d(-3) })),
    t('fotos', 'Foto grupal 20×25', { cantidad: 38 }, { Editado: d(-3), Impreso: d(0) }),
    t('fotos', 'Fotos individuales', { cantidad: 12 }, { Editado: d(-1) }),
    t('digitales', 'Ceremonia', { cantidad: 84 }, { Editado: d(-5), Seleccionado: d(-4), Subido: d(-3), 'Recepción': d(-2), Entregado: d(-1) }),
    t('digitales', 'Retratos individuales', { cantidad: 60 }, { Editado: d(-5), Seleccionado: d(-4), Subido: d(-3) }),
    t('digitales', 'Grupal en salón', { cantidad: 12 }, { Editado: d(-5) }),
  ]);
  guardarTrabajos(g2, [
    t('placas', 'ERICK DANIEL PEREZ SOTO', { color: 'Tabaco' }, { Editado: d(-1) }),
    t('fotos', 'Fotos editadas', { cantidad: 24 }, { Editado: d(-1) }),
    t('digitales', 'Sesión exterior', {}, { Editado: d(-2), Seleccionado: d(0) }),
  ]);
  guardarTrabajos(g3, [
    t('placas', 'PEREZ MONTES JOSE LUIS', { color: 'Negro' }, { Editado: d(-3), Grabado: d(-2) }),
    t('fotos', 'Álbum', {}, { Editado: d(-6) }),
    t('digitales', 'Fiesta', {}, { Editado: d(-6) }),
  ]);
}

export function borrarTodoLocal() {
  [...estado.grupos.keys()].forEach((id) => borrarGrupo(id));
  pend = nuevoPend();
  guardarCache();
  avisar();
}
