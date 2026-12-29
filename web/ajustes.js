// Control de Trabajos — AJUSTES QUE PUEDES CAMBIAR.
// Pasos de cada sección, en orden. Para agregar uno, escríbelo en su lista entre comillas.
// Cada paso es una columna en tu hoja de Google Sheets (pestaña "Trabajos").
export const SECCIONES = [
  { id: 'placas', titulo: 'Placas', singular: 'placa', plural: 'placas', terminado: 'grabadas', pasos: ['Editado', 'Grabado'], usaColor: true, usaCantidad: false },
  { id: 'fotos', titulo: 'Fotos', singular: 'foto', plural: 'fotos', terminado: 'impresas', pasos: ['Editado', 'Impreso'], usaColor: false, usaCantidad: true },
  { id: 'digitales', titulo: 'Digitales', singular: 'digital', plural: 'digitales', terminado: 'entregados', pasos: ['Editado', 'Seleccionado', 'Subido', 'Recepción', 'Entregado'], usaColor: false, usaCantidad: true },
  { id: 'fototramites', titulo: 'Fototrámites', singular: 'fototrámite', plural: 'fototrámites', terminado: 'entregados', pasos: ['Seleccionado', 'Editado', 'Impreso', 'Cortado', 'Entregado'], usaColor: false, usaCantidad: true },
];

// Colores de placa. "c" es el color del punto que se ve en la app.
export const COLORES = [
  { n: 'Negro', c: '#1B1B1D' },
  { n: 'Plata', c: '#C5C8CF' },
  { n: 'Dorado', c: '#C9A23A' },
  { n: 'Tabaco', c: '#7A4A2A' },
];

export const VERSION = '2.2';
