// Doodles animados cuadro por cuadro.
//
// Nada usa líneas perfectas: cada trazo es una pincelada con presión variable,
// se redibuja un poco distinto en cada cuadro (la línea "hierve", como en la
// animación hecha a mano) y el color queda corrido respecto a la tinta.

const TEMAS = {
  retro: { tinta: '#0a0a24', hueso: '#f3dfb3', acento: '#7a4fd0', naranja: '#f47a2c', amarillo: '#f7b538', cian: '#1fa79e', violeta: '#3b2483', cuerpo: '#1fa79e', punto: 3 },
  monstruos: { tinta: '#14110f', hueso: '#f6ead0', acento: '#ff6b1a', naranja: '#ff6b1a', amarillo: '#ffc21a', cian: '#2f9a9c', violeta: '#38332f', cuerpo: '#a8e000', punto: 0 },
};
// En retro todo se reduce a esta paleta, como en una computadora de los 90.
const PALETA = ['#0a0a24', '#101040', '#251a63', '#3b2483', '#5b3aa6', '#7a4fd0', '#0f5a60', '#157c7b', '#1fa79e', '#6fd3bd', '#a9431c', '#f47a2c', '#ffa65c', '#c78a22', '#f7b538', '#a8926a', '#d3bd8c', '#f3dfb3', '#fff8e6'];
let TINTA, HUESO, ROSA, NARANJA, AMARILLO, CIAN, VIOLETA, CUERPO, PUNTO;
const lectores = new Set();
let actual = '';
export const temaPuesto = () => actual;
function usarColores(nombre) {
  const c = TEMAS[nombre];
  actual = nombre;
  [TINTA, HUESO, ROSA, NARANJA, AMARILLO, CIAN, VIOLETA, CUERPO, PUNTO] = [c.tinta, c.hueso, c.acento, c.naranja, c.amarillo, c.cian, c.violeta, c.cuerpo, c.punto];
}
export function ponerTema(nombre) {
  const e = TEMAS[nombre] ? nombre : 'retro';
  if (e === actual) return;
  usarColores(e);
  lectores.forEach((f) => f());
}

const rgb = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
function mezclar(a, b, k) {
  const x = rgb(a), y = rgb(b);
  return `#${x.map((v, i) => Math.round(v + (y[i] - v) * k).toString(16).padStart(2, '0')).join('')}`;
}
const cercanos = new Map();
function aPaleta(datos) {
  const pal = PALETA.map(rgb);
  for (let i = 0; i < datos.length; i += 4) {
    if (datos[i + 3] < 120) { datos[i + 3] = 0; continue; }
    const k = ((datos[i] >> 3) << 10) | ((datos[i + 1] >> 3) << 5) | (datos[i + 2] >> 3);
    let q = cercanos.get(k);
    if (!q) {
      let mejor = Infinity;
      for (const c of pal) { const d = (c[0] - datos[i]) ** 2 + (c[1] - datos[i + 1]) ** 2 + (c[2] - datos[i + 2]) ** 2; if (d < mejor) { mejor = d; q = c; } }
      cercanos.set(k, q);
    }
    datos[i] = q[0]; datos[i + 1] = q[1]; datos[i + 2] = q[2]; datos[i + 3] = 255;
  }
}
const CUADRO = 1000 / 12;
export const quieto = { matches: false };
// Sirve igual en la página que en el hilo de pintura.
const nuevoLienzo = (w, h) => ('OffscreenCanvas' in globalThis ? new OffscreenCanvas(w, h) : Object.assign(document.createElement('canvas'), { width: w, height: h }));
