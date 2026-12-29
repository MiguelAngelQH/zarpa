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

// ---------------------------------------------------------------- pincel

const azar = (n) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
// Ruido precalculado: se consulta miles de veces por cuadro.
const TABLA = Float32Array.from({ length: 4096 }, (_, i) => azar(i + 0.5) * 2 - 1);
function ruido(x, semilla) {
  const i = Math.floor(x), f = x - i, t = f * f * (3 - 2 * f), k = i + ((semilla * 397) | 0);
  const a = TABLA[k & 4095];
  return a + (TABLA[(k + 1) & 4095] - a) * t;
}

// malla: distancia entre puntos. Los dibujos pequeños necesitan menos.
function densificar(p, cerrado, recto, malla = 4) {
  const n = p.length, sal = [], fin = cerrado ? n : n - 1;
  for (let i = 0; i < fin; i++) {
    const a = cerrado ? p[(i - 1 + n) % n] : p[Math.max(i - 1, 0)], b = p[i];
    const c = p[cerrado ? (i + 1) % n : i + 1], d = cerrado ? p[(i + 2) % n] : p[Math.min(i + 2, n - 1)];
    const largo = Math.hypot(c[0] - b[0], c[1] - b[1]);
    if (largo < 0.01) continue;
    const pasos = Math.min(Math.max(Math.ceil(largo / malla), 2), recto ? 200 : 16);
    for (let k = 0; k < pasos; k++) {
      const t = k / pasos;
      if (recto) { sal.push([b[0] + (c[0] - b[0]) * t, b[1] + (c[1] - b[1]) * t]); continue; }
      const t2 = t * t, t3 = t2 * t;
      const wa = (-t + 2 * t2 - t3) / 2, wb = (2 - 5 * t2 + 3 * t3) / 2, wc = (t + 4 * t2 - 3 * t3) / 2, wd = (t3 - t2) / 2;
      sal.push([a[0] * wa + b[0] * wb + c[0] * wc + d[0] * wd, a[1] * wa + b[1] * wb + c[1] * wc + d[1] * wd]);
    }
  }
  if (!cerrado) sal.push(p[n - 1]);
  return sal;
}

function temblar(p, semilla, hervor, amp) {
  let largo = 0;
  return p.map((q, i) => {
    if (i) largo += Math.hypot(q[0] - p[i - 1][0], q[1] - p[i - 1][1]);
    const d = (s) => ruido(largo / 26, semilla + s) * amp + ruido(largo / 11, semilla + s + hervor * 31 + 7) * amp * 0.5;
    return [q[0] + d(1), q[1] + d(2), largo];
  });
}

// Contorno de una pincelada: engorda, adelgaza y termina en punta.
function pincelada(puntos, { w = 4, cerrado = false, recto = false, amp = 0.9, semilla = 1, hervor = 0, romo = 0, malla = 4 } = {}) {
  let p = densificar(puntos, cerrado, recto, malla);
  if (p.length < 2) return []; // forma sin tamaño
  if (cerrado) p = p.concat(p.slice(0, 4)); // al cerrar, la mano se pasa un poco
  p = temblar(p, semilla, hervor, amp);
  const total = p[p.length - 1][2];
  const izq = [], der = [];
  p.forEach((q, i) => {
    const a = p[Math.max(i - 1, 0)], b = p[Math.min(i + 1, p.length - 1)];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const nx = -(b[1] - a[1]) / l, ny = (b[0] - a[0]) / l;
    const punta = Math.max(romo, Math.min(1, ((Math.min(q[2], total - q[2]) + w * 0.4) / (w * 2)) ** 0.6));
    const g = (w / 2) * punta * (0.98 + 0.36 * ruido(q[2] / 34, semilla + 5) + 0.1 * ruido(q[2] / 3.5, semilla + 9 + hervor));
    izq.push([q[0] + nx * g, q[1] + ny * g]);
    der.push([q[0] - nx * g, q[1] - ny * g]);
  });
  return izq.concat(der.reverse());
}
