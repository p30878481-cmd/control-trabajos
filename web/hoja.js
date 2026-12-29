// Control de Trabajos — tu hoja de Google Sheets y tu carpeta de Google Drive.
// Todo vive en el Drive de quien entra: carpeta "Control de Trabajos" con la hoja
// "Control de Trabajos · Datos" (pestañas Grupos y Trabajos) y la subcarpeta "Fotos de listas".
// La app solo puede ver los archivos que ella misma creó (permiso drive.file).
import { api, ErrorGoogle } from './google.js';
import { SECCIONES } from './ajustes.js';
import { sinAcento, seccionDe } from './lista.js';

const DRIVE = 'https://www.googleapis.com/drive/v3/files';
const SUBIR = 'https://www.googleapis.com/upload/drive/v3/files';
const SHEETS = 'https://sheets.googleapis.com/v4/spreadsheets';
const CARPETA = 'Control de Trabajos';
const HOJA = 'Control de Trabajos · Datos';
const FOTOS = 'Fotos de listas';

export const PASOS = [...new Set(SECCIONES.flatMap((s) => s.pasos))];
export const COL_GRUPOS = ['ID', 'Nombre', 'Entrega', 'Entregado', 'Notas', 'Creado', 'Actualizado'];
export const COL_TRABAJOS = ['ID', 'ID grupo', 'Grupo', 'Sección', 'Nombre', 'Color', 'Fotos', 'Estatus', 'Fecha estatus', ...PASOS, 'Notas', 'Creado', 'Orden', 'Actualizado'];
const SEC = Object.fromEntries(SECCIONES.map((s) => [s.id, s]));
const clave = (h) => sinAcento(h).toLowerCase().replace(/\s+/g, ' ').trim();
const enc = encodeURIComponent;

// ---------- Drive ----------
async function buscar(tipo, padre) {
  let q = `appProperties has { key='ctTipo' and value='${tipo}' } and trashed = false`;
  if (padre) q += ` and '${padre}' in parents`;
  const r = await api(`${DRIVE}?q=${enc(q)}&orderBy=modifiedTime%20desc&pageSize=10&spaces=drive&fields=files(id,name,webViewLink,parents)`);
  return (r && r.files && r.files[0]) || null;
}
function crear(meta) {
  return api(`${DRIVE}?fields=id,name,webViewLink,parents`, {
    method: 'POST', headers: { 'Content-Type': 'application/json; charset=UTF-8' }, body: JSON.stringify(meta),
  });
}
async function carpetaPrincipal() {
  return (await buscar('carpeta')) || crear({ name: CARPETA, mimeType: 'application/vnd.google-apps.folder', appProperties: { ctTipo: 'carpeta' } });
}

// Abre la hoja guardada o la busca; si no existe, la crea. Devuelve { id, url, carpetaId, nueva }.
export async function abrirOCrear(guardada) {
  if (guardada && guardada.id) {
    try {
      const f = await api(`${DRIVE}/${enc(guardada.id)}?fields=id,trashed,webViewLink,parents`);
      if (f && !f.trashed) {
        await asegurarEstructura(f.id, false);
        return { id: f.id, url: f.webViewLink || urlHoja(f.id), carpetaId: (f.parents || [])[0] || guardada.carpetaId || '', nueva: false };
      }
    } catch (e) { if (e.tipo !== 'no-existe') throw e; }
  }
  let hoja = await buscar('hoja');
  let nueva = false;
  if (!hoja) {
    const carpeta = await carpetaPrincipal();
    hoja = await crear({ name: HOJA, mimeType: 'application/vnd.google-apps.spreadsheet', parents: [carpeta.id], appProperties: { ctTipo: 'hoja' } });
    nueva = true;
  }
  await asegurarEstructura(hoja.id, nueva);
  return { id: hoja.id, url: hoja.webViewLink || urlHoja(hoja.id), carpetaId: (hoja.parents || [])[0] || '', nueva };
}
const urlHoja = (id) => `https://docs.google.com/spreadsheets/d/${id}/edit`;
export const urlCarpeta = (id) => (id ? `https://drive.google.com/drive/folders/${id}` : 'https://drive.google.com/drive/my-drive');

// Revisa que existan las pestañas "Grupos" y "Trabajos" (las crea o repara si faltan).
async function asegurarEstructura(id, nueva) {
  const s = await api(`${SHEETS}/${enc(id)}?fields=sheets.properties(sheetId,title)`);
  const hojas = ((s && s.sheets) || []).map((x) => x.properties);
  const de = (t) => hojas.find((h) => h.title === t);
  const libre = (n) => { while (hojas.some((h) => h.sheetId === n)) n++; hojas.push({ sheetId: n, title: '' }); return n; };
  const req = [];
  let idG = de('Grupos') ? de('Grupos').sheetId : null;
  let idT = de('Trabajos') ? de('Trabajos').sheetId : null;
  const congelar = { frozenRowCount: 1 };
  if (idG === null) {
    if (nueva && hojas.length === 1 && idT === null) {
      idG = hojas[0].sheetId;
      req.push({ updateSheetProperties: { properties: { sheetId: idG, title: 'Grupos', gridProperties: congelar }, fields: 'title,gridProperties.frozenRowCount' } });
    } else {
      idG = libre(101);
      req.push({ addSheet: { properties: { sheetId: idG, title: 'Grupos', gridProperties: congelar } } });
    }
  }
  if (idT === null) {
    idT = libre(102);
    req.push({ addSheet: { properties: { sheetId: idT, title: 'Trabajos', gridProperties: { ...congelar, columnCount: Math.max(26, COL_TRABAJOS.length + 2) } } } });
  }
  if (!req.length) return;
  [idG, idT].forEach((sheetId) => req.push({
    repeatCell: {
      range: { sheetId, startRowIndex: 0, endRowIndex: 1 },
      cell: { userEnteredFormat: { textFormat: { bold: true }, backgroundColor: { red: 0.93, green: 0.93, blue: 0.92 } } },
      fields: 'userEnteredFormat(textFormat,backgroundColor)',
    },
  }));
  if (nueva) req.push({ updateSpreadsheetProperties: { properties: { locale: 'es_MX' }, fields: 'locale' } });
  await api(`${SHEETS}/${enc(id)}:batchUpdate`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ requests: req }) });
  await api(`${SHEETS}/${enc(id)}/values:batchUpdate`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ valueInputOption: 'RAW', data: [{ range: 'Grupos!A1', values: [COL_GRUPOS] }, { range: 'Trabajos!A1', values: [COL_TRABAJOS] }] }),
  });
}

// ---------- Leer ----------
// Fechas: la app guarda "2026-12-17". Si alguien escribe "17/12/2026" en la hoja, también se entiende.
export function fechaDe(v) {
  const s = String(v ?? '').trim();
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
  m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2}|\d{4})$/);
  if (m) {
    const y = m[3].length === 2 ? '20' + m[3] : m[3];
    const d = Number(m[1]), mes = Number(m[2]);
    if (d >= 1 && d <= 31 && mes >= 1 && mes <= 12) return `${y}-${String(mes).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  }
  return '';
}
const numero = (v) => { const s = String(v ?? '').replace(/[^\d]/g, ''); return s ? Number(s) : ''; };

function objetos(valores) {
  const [cab = [], ...filas] = valores || [];
  const k = cab.map(clave);
  // Si un título está repetido vale el primero: el de la derecha es un resto de cuando la hoja tenía más columnas.
  return filas.map((f, i) => { const o = { _fila: i + 2 }; k.forEach((c, j) => { if (c && !(c in o)) o[c] = f[j] ?? ''; }); return o; })
    .filter((o) => Object.keys(o).some((c) => c !== '_fila' && String(o[c]).trim() !== ''));
}

function grupoDeFila(o) {
  return {
    id: String(o.id || '').trim(), nombre: String(o.nombre || '').trim(), entrega: fechaDe(o.entrega), entregado: fechaDe(o.entregado),
    notas: String(o.notas || ''), creado: fechaDe(o.creado), actualizado: String(o.actualizado || ''),
  };
}
function trabajoDeFila(o) {
  const pasos = {};
  PASOS.forEach((p) => { const f = fechaDe(o[clave(p)]); if (f) pasos[p] = f; });
  return {
    id: String(o.id || '').trim(), grupo: String(o['id grupo'] || '').trim(), grupoNombre: String(o.grupo || '').trim(),
    seccion: seccionDe(o.seccion), nombre: String(o.nombre || '').trim(), color: String(o.color || '').trim(),
    cantidad: numero(o.fotos), pasos, notas: String(o.notas || ''), creado: fechaDe(o.creado),
    orden: Number(o.orden) || 0, actualizado: String(o.actualizado || ''),
  };
}

export async function leer(id) {
  const r = await api(`${SHEETS}/${enc(id)}/values:batchGet?ranges=${enc('Grupos!A1:Z')}&ranges=${enc('Trabajos!A1:AZ')}&valueRenderOption=FORMATTED_VALUE`);
  const [vg, vt] = ((r && r.valueRanges) || []).map((v) => v.values || []);
  const columnas = ((vt || [])[0] || []).map(clave);
  return {
    grupos: objetos(vg).map(grupoDeFila).filter((g) => g.id || g.nombre),
    trabajos: objetos(vt).map(trabajoDeFila).filter((t) => t.nombre && SEC[t.seccion]),
    filasG: (vg || []).length, filasT: (vt || []).length,
    // Secciones a las que les falta alguna columna: la hoja la guardó una versión anterior de la app, que no las conoce.
    desconocidas: SECCIONES.filter((s) => s.pasos.some((p) => !columnas.includes(clave(p)))).map((s) => s.id),
  };
}

// ---------- Escribir ----------
export function estatusDe(t) {
  const s = SEC[t.seccion];
  let i = -1, fecha = '';
  if (s) s.pasos.forEach((p, k) => { if (t.pasos && t.pasos[p]) { i = k; fecha = t.pasos[p]; } });
  return { nombre: i < 0 ? 'Pendiente' : s.pasos[i], fecha, i, total: s ? s.pasos.length : 0 };
}

export async function escribir(id, grupos, trabajos, filasG, filasT) {
  const nombres = new Map(grupos.map((g) => [g.id, g.nombre]));
  const fg = [COL_GRUPOS, ...grupos.map((g) => [g.id, g.nombre, g.entrega, g.entregado, g.notas, g.creado, g.actualizado])];
  const ft = [COL_TRABAJOS, ...trabajos.map((t) => {
    const e = estatusDe(t);
    return [t.id, t.grupo, nombres.get(t.grupo) || '', SEC[t.seccion] ? SEC[t.seccion].titulo : t.seccion, t.nombre, t.color || '',
      t.cantidad === '' || t.cantidad == null ? '' : Number(t.cantidad), e.nombre, e.fecha,
      ...PASOS.map((p) => (t.pasos && t.pasos[p]) || ''), t.notas || '', t.creado || '', t.orden || 0, t.actualizado || ''];
  })];
  // Filas en blanco para borrar lo que sobre de la versión anterior.
  while (fg.length < filasG) fg.push(COL_GRUPOS.map(() => ''));
  while (ft.length < filasT) ft.push(COL_TRABAJOS.map(() => ''));
  const cuerpo = JSON.stringify({ valueInputOption: 'RAW', data: [{ range: 'Grupos!A1', values: fg }, { range: 'Trabajos!A1', values: ft }] });
  const enviar = () => api(`${SHEETS}/${enc(id)}/values:batchUpdate`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: cuerpo });
  try {
    await enviar();
  } catch (e) {
    if (!/exceeds grid limits|grid limits/i.test(e.message)) throw e;
    await agrandar(id, fg.length, ft.length);
    await enviar();
  }
}

// Si la hoja tiene menos filas de las necesarias, le agrega más.
async function agrandar(id, nG, nT) {
  const s = await api(`${SHEETS}/${enc(id)}?fields=sheets.properties(sheetId,title,gridProperties)`);
  const req = [];
  ((s && s.sheets) || []).forEach(({ properties: p }) => {
    const falta = (p.title === 'Grupos' ? nG : p.title === 'Trabajos' ? nT : 0) - ((p.gridProperties && p.gridProperties.rowCount) || 0);
    if (falta > 0) req.push({ appendDimension: { sheetId: p.sheetId, dimension: 'ROWS', length: falta + 500 } });
  });
  if (req.length) await api(`${SHEETS}/${enc(id)}:batchUpdate`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ requests: req }) });
}

// ---------- Fotos de listas (Drive) ----------
export async function subirFoto(blob, nombre, carpetaId) {
  if (!blob) throw new ErrorGoogle('Sin foto.', 'otro');
  let padre = carpetaId || (await carpetaPrincipal()).id;
  const sub = (await buscar('fotos', padre)) || (await crear({ name: FOTOS, mimeType: 'application/vnd.google-apps.folder', parents: [padre], appProperties: { ctTipo: 'fotos' } }));
  padre = sub.id;
  const limite = 'ct' + Math.random().toString(36).slice(2);
  const meta = { name: nombre.replace(/[\\/:*?"<>|]/g, '-'), parents: [padre], mimeType: blob.type || 'image/jpeg' };
  const cuerpo = new Blob([
    `--${limite}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(meta)}\r\n`,
    `--${limite}\r\nContent-Type: ${meta.mimeType}\r\n\r\n`, blob, `\r\n--${limite}--`,
  ]);
  return api(`${SUBIR}?uploadType=multipart&fields=id,webViewLink`, { method: 'POST', headers: { 'Content-Type': `multipart/related; boundary=${limite}` }, body: cuerpo });
}
