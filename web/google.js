// Control de Trabajos — conexión con Google: iniciar sesión y llamar a Drive y Sheets.
// En la app de Android, el inicio de sesión lo hace Android (puente "AndroidApp").
// En el navegador, lo hace Google Identity Services con el ID de cliente de config.js.
import { GOOGLE_CLIENT_ID } from './config.js';

export const enAndroid = typeof window.AndroidApp === 'object' && window.AndroidApp !== null;
export const SCOPE_DRIVE = 'https://www.googleapis.com/auth/drive.file';
const SCOPES = [SCOPE_DRIVE, 'openid', 'email', 'profile'].join(' ');

export function configurada() {
  if (enAndroid) return true;
  const id = String(GOOGLE_CLIENT_ID || '').trim();
  return !/PEGA_AQUI/i.test(id) && /\.apps\.googleusercontent\.com$/.test(id);
}

// tipo: sin-red | conectar | cancelado | permiso-drive | config | api-apagada | no-existe | permiso | temporal | otro
export class ErrorGoogle extends Error {
  constructor(mensaje, tipo = 'otro', status = 0) { super(mensaje); this.tipo = tipo; this.status = status; }
}

let token = '';
let vence = 0;
let correo = '';
export const setCorreo = (c) => { correo = c || ''; };
export const hayToken = () => !!token && Date.now() < vence;

// ---------------------------------------------------------------
// Puente con Android: AndroidApp.metodo(id, json) → window.__nativo(id, resultado)
// ---------------------------------------------------------------
const esperando = new Map();
let nId = 0;
window.__nativo = (id, r) => {
  const f = esperando.get(id);
  if (!f) return;
  esperando.delete(id);
  try { f(typeof r === 'string' ? JSON.parse(r) : (r || {})); } catch (e) { f({ error: 'respuesta' }); }
};
export function nativo(metodo, datos) {
  return new Promise((ok) => {
    const id = 'n' + (++nId);
    esperando.set(id, ok);
    try { window.AndroidApp[metodo](id, JSON.stringify(datos || {})); } catch (e) { esperando.delete(id); ok({ error: String((e && e.message) || e) }); }
  });
}

// ---------------------------------------------------------------
// Navegador: Google Identity Services (ventana emergente de Google)
// ---------------------------------------------------------------
let cargaGIS = null;
let cliente = null;
let alResponder = null;
export function precargar() { if (!enAndroid && configurada()) cargarGIS().catch(() => {}); }
function cargarGIS() {
  if (cargaGIS) return cargaGIS;
  cargaGIS = new Promise((ok, mal) => {
    const sc = document.createElement('script');
    sc.src = 'https://accounts.google.com/gsi/client';
    sc.async = true;
    sc.onload = () => {
      try {
        cliente = window.google.accounts.oauth2.initTokenClient({
          client_id: String(GOOGLE_CLIENT_ID).trim(),
          scope: SCOPES,
          callback: (r) => responder(r),
          error_callback: (e) => responder({ error: e && e.type === 'popup_closed' ? 'cancelado' : (e && e.type === 'popup_failed_to_open' ? 'ventana' : 'otro') }),
        });
        ok();
      } catch (e) { cargaGIS = null; mal(new ErrorGoogle('No se pudo preparar el inicio de sesión de Google.', 'otro')); }
    };
    sc.onerror = () => { cargaGIS = null; mal(new ErrorGoogle('No se pudo cargar el inicio de sesión de Google. Revisa tu internet.', 'sin-red')); };
    document.head.append(sc);
  });
  return cargaGIS;
}
function responder(r) { const f = alResponder; alResponder = null; if (f) f(r || {}); }
// Debe llamarse dentro del toque del usuario (sin "await" antes) para que el navegador no bloquee la ventana.
function pedirTokenWeb(opciones) {
  return new Promise((ok) => {
    if (alResponder) responder({ error: 'cancelado' });
    alResponder = ok;
    cliente.requestAccessToken(opciones);
  });
}

function errorDeGoogle(codigo) {
  const c = String(codigo || '');
  if (c === 'cancelado') return new ErrorGoogle('Se canceló el inicio de sesión.', 'cancelado');
  if (c === 'ventana') return new ErrorGoogle('El navegador bloqueó la ventana de Google. Permite ventanas emergentes para esta página e intenta de nuevo.', 'otro');
  if (c === 'sin-red' || /network|7:/i.test(c)) return new ErrorGoogle('Sin internet. Intenta de nuevo cuando tengas señal.', 'sin-red');
  if (c === 'config' || /^10\b|DEVELOPER_ERROR/i.test(c)) return new ErrorGoogle('Google rechazó la app. En Google Cloud › Clientes, revisa que el cliente "Android" tenga el paquete mx.controltrabajos.app y la huella SHA-1 correcta (guía, paso 3).', 'config');
  if (c === 'access_denied') return new ErrorGoogle('No se dio permiso. Para usar la app, acepta el acceso a Google Drive.', 'cancelado');
  if (/idpiframe|origin|redirect_uri|invalid_client/i.test(c)) return new ErrorGoogle('Google no reconoce esta página. En Google Cloud › Clientes › Aplicación web, agrega esta dirección en "Orígenes autorizados de JavaScript" (guía, paso 3).', 'config');
  return new ErrorGoogle('No se pudo entrar con Google (' + c + ').', 'otro');
}

function guardar(r) {
  token = r.access_token || r.token || '';
  vence = Date.now() + Math.max(300, (Number(r.expires_in) || 3600) - 300) * 1000;
}

// Entrar: muestra la lista de cuentas de Google y pide permiso para Drive.
export async function entrar() {
  let r;
  if (enAndroid) r = await nativo('entrar', {});
  else {
    if (!cliente) await cargarGIS();
    r = await pedirTokenWeb({ prompt: 'select_account' });
  }
  if (r.error) throw errorDeGoogle(r.error);
  if (r.scope && !String(r.scope).includes(SCOPE_DRIVE)) {
    throw new ErrorGoogle('Para guardar tus datos, marca la casilla de permiso de Google Drive al entrar.', 'permiso-drive');
  }
  guardar(r);
  const u = await perfil();
  correo = u.correo;
  return u;
}

async function perfil() {
  const u = await api('https://www.googleapis.com/oauth2/v3/userinfo');
  if (!u || !u.email) throw new ErrorGoogle('No se pudo leer tu cuenta de Google.', 'otro');
  return { correo: String(u.email).toLowerCase(), nombre: u.name || u.given_name || '', foto: u.picture || '' };
}

// Token vigente. En Android se renueva solo; en el navegador hace falta un toque ("Conectar").
export async function obtenerToken({ interactivo = false, renovar = false } = {}) {
  if (!renovar && hayToken()) return token;
  if (enAndroid) {
    const r = await nativo('token', { correo, anterior: renovar ? token : '' });
    if (r.error) throw errorDeGoogle(r.error);
    guardar(r);
    return token;
  }
  if (!interactivo) throw new ErrorGoogle('Toca “Conectar” para guardar en tu Google Drive.', 'conectar');
  if (!cliente) await cargarGIS();
  const r = await pedirTokenWeb({ prompt: '', login_hint: correo });
  if (r.error) throw errorDeGoogle(r.error);
  guardar(r);
  return token;
}

export async function salir() {
  const t = token;
  token = ''; vence = 0; correo = '';
  if (enAndroid) await nativo('salir', { token: t });
}

// Llamada a una API de Google con el token. Devuelve JSON (o texto).
export async function api(url, opciones = {}, reintentar = true) {
  if (navigator.onLine === false) throw new ErrorGoogle('Sin internet.', 'sin-red');
  const tk = await obtenerToken();
  let res;
  try {
    res = await fetch(url, { ...opciones, headers: { ...(opciones.headers || {}), Authorization: 'Bearer ' + tk } });
  } catch (e) {
    throw new ErrorGoogle('Sin conexión con Google. Revisa tu internet.', 'sin-red');
  }
  if (res.status === 401 && reintentar) {
    vence = 0;
    if (enAndroid) { await obtenerToken({ renovar: true }); return api(url, opciones, false); }
    token = '';
    throw new ErrorGoogle('La sesión con Google venció. Toca “Conectar”.', 'conectar');
  }
  if (!res.ok) {
    let msg = '';
    try { const j = await res.json(); msg = (j.error && (j.error.message || j.error.status)) || ''; } catch (e) { /* sin detalle */ }
    let tipo = 'otro';
    if (res.status === 401) tipo = 'conectar';
    else if (res.status === 403 && /has not been used|is disabled|SERVICE_DISABLED|not been enabled|accessNotConfigured/i.test(msg)) {
      tipo = 'api-apagada';
      msg = 'Falta activar la API de Google ' + (/sheets/i.test(url) ? 'Sheets' : 'Drive') + ' en Google Cloud (guía, paso 2).';
    } else if (res.status === 403 && /insufficient|scope/i.test(msg)) {
      tipo = 'permiso-drive';
      msg = 'Falta el permiso de Google Drive. Cierra sesión y vuelve a entrar marcando la casilla de Drive.';
    } else if (res.status === 404) tipo = 'no-existe';
    else if (res.status === 403) tipo = 'permiso';
    else if (res.status === 429 || res.status >= 500) { tipo = 'temporal'; msg = 'Google está ocupado. Se reintentará en un momento.'; }
    throw new ErrorGoogle(msg || ('Error ' + res.status), tipo, res.status);
  }
  if (res.status === 204) return null;
  const ct = res.headers.get('content-type') || '';
  return ct.includes('json') ? res.json() : res.text();
}
