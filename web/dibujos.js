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

class Lapiz {
  constructor(ctx, hervor, grosor = 1, escala = 1) { Object.assign(this, { ctx, hervor, grosor, n: 0, malla: Math.min(4 / escala, 11) }); }

  llenar(p, color) {
    const c = this.ctx;
    c.fillStyle = color;
    c.beginPath();
    p.forEach((q, i) => (i ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1])));
    c.fill();
  }
  linea(p, w = 4, color = TINTA, op = {}) {
    this.llenar(pincelada(p, { w: w * this.grosor * 1.25, semilla: ++this.n, hervor: this.hervor, malla: this.malla, ...op }), color);
  }
  mancha(p, color, dx = 2.2, dy = -1.6, recto = false) {
    const q = temblar(densificar(p, true, recto, this.malla), ++this.n, this.hervor, 1.1);
    this.llenar(q.map(([x, y]) => [x + dx, y + dy]), color);
  }
  // Color con sombra abajo y brillo arriba, recortados a la forma.
  volumen(p, color, s = 7, recto = false) {
    const c = this.ctx, q = temblar(densificar(p, true, recto, this.malla), ++this.n, this.hervor, 1.1);
    c.save();
    this.llenar(q, mezclar(color, TINTA, 0.38));
    c.clip();
    this.llenar(q.map(([x, y]) => [x - s * 0.7, y - s]), color);
    c.restore();
  }
  figura(p, color, w = 4, op = {}) {
    if (op.dx === undefined && !op.plano) this.volumen(p, color, op.s ?? w * 1.2, op.recto);
    else this.mancha(p, color, op.dx, op.dy, op.recto);
    this.linea(p, w, TINTA, { cerrado: true, ...op });
  }
  // Extremidad: tinta gruesa por debajo y color encima.
  pata(p, color, w = 6) {
    const s = this.n + 1;
    this.linea(p, w + 6 / this.grosor ** 0.3, TINTA, { semilla: s });
    this.linea(p, w * 0.8, color, { semilla: s });
  }
  girado(x, y, a, f) {
    const c = this.ctx;
    c.save(); c.translate(x, y); c.rotate(a); f(); c.restore();
  }
}

const aro = (x, y, rx, ry = rx, n = 8, giro = 0.3) =>
  Array.from({ length: n }, (_, i) => { const a = giro + (i / n) * Math.PI * 2; return [x + Math.cos(a) * rx, y + Math.sin(a) * ry]; });

function rodilla(a, b, l) {
  const dx = b[0] - a[0], dy = b[1] - a[1], d = Math.min(Math.hypot(dx, dy), l * 2 - 0.5);
  const h = Math.sqrt(l * l - (d * d) / 4), L = Math.hypot(dx, dy) || 1;
  return [(a[0] + b[0]) / 2 - (dy / L) * h, (a[1] + b[1]) / 2 + (dx / L) * h * 0.4];
}
const paso = (f, zancada, alto) => [Math.cos(f) * zancada, -Math.max(0, -Math.sin(f)) * alto];

// ---------------------------------------------------------------- personajes
// Monstruitos de mural: cuerpo en bloque, línea gorda, ojos enormes. Tienen los
// pies en (0, 0). Cada uno se arma con una ficha de rasgos.

const corazon = (x, y, q) => [[x, y + q], [x, y + q], [x - q * 0.95, y + q * 0.02], [x - q * 0.85, y - q * 0.7], [x - q * 0.3, y - q * 0.78], [x, y - q * 0.3], [x, y - q * 0.3], [x + q * 0.4, y - q * 0.8], [x + q * 0.95, y - q * 0.62], [x + q * 0.9, y + q * 0.08]];

function bicho(l, pose, d) {
  const { fase = 0, anda = 0, inclina = 0, mx = 0, my = 0, ala = 0, risa = 0, parpadeo = 0, dormido = false, aire = false, ojos = null } = pose;
  const W = d.w / 2, piel = d.color ? d.color() : '#fffaf0', con = d.base === 'patas';
  const pl = con ? (dormido ? 7 : d.pata || 24) : 0;
  const bote = anda * -Math.abs(Math.sin(fase)) * 7;
  const y0 = -pl + bote, alto = (d.h - (con ? d.pata || 24 : 0)) * (dormido ? 0.84 : 1), top = y0 - alto;

  // Patas en bloque
  if (con) {
    const n = d.n || 2;
    for (let i = 0; i < n; i++) {
      const x = -W * 0.62 + (W * 1.24 * i) / (n - 1), f = fase + i * Math.PI;
      const [px, py] = aire ? [i % 2 ? 11 : -13, -5] : dormido ? [0, 0] : [Math.cos(f) * 17 * anda, -Math.max(0, -Math.sin(f)) * 14 * anda];
      l.pata([[x, y0 - 6], [x + px * 0.35 + 2, (y0 + py) / 2 - 3], [x + px, py - 6], [x + px + 4, py - 4], [x + px + 12, py - 4]], piel, d.n > 2 ? 6 : 9);
    }
  }

  l.girado(0, y0, inclina, () => {
    const m = (p) => p.map(([x, y]) => [x, y - y0]), medio = y0 - alto * 0.45;
    // Brazos: suben con el movimiento
    if (d.brazos) for (const s of [-1, 1]) {
      const a = 0.9 - ala * 2.2 + Math.sin(fase + s) * 0.35 * anda, L = Math.max(d.w * 0.3, 20);
      const c = [s * (W + L * 0.62), medio + Math.sin(a) * L * 0.55 + 6], q = [c[0] + s * L * 0.28 * Math.cos(a), c[1] + Math.sin(a) * L * 0.85 - 3];
      l.pata(m([[s * (W - 6), medio], c, q]), piel, 7);
      for (const k of [-0.75, 0, 0.75]) { const g = Math.atan2(q[1] - c[1], q[0] - c[0]) + k; l.pata(m([q, [q[0] + Math.cos(g) * 10, q[1] + Math.sin(g) * 10]]), piel, 4); }
    }
    // Lo que sale de la cabeza va detrás del cuerpo
    const T = W * (d.t || 0.9), caida = d.s || 0;
    if (d.cabeza === 'cuernos') for (const s of [-1, 1]) l.figura(m([[s * T * 0.9, top + 14], [s * T * 1.02, top - 18], [s * T * 1.02, top - 18], [s * T * 0.42, top + 6]]), d.detalle ? d.detalle() : piel, 5);
    if (d.cabeza === 'orejas') for (const s of [-1, 1]) l.figura(m([[s * T * 0.92, top + 14], [s * T * 1.08, top - 14], [s * T * 0.66, top - 23], [s * T * 0.36, top + 8]]), piel, 5);
    if (d.cabeza === 'antenas') for (const s of [-1, 1]) { const b = Math.sin(fase * 2 + s) * 5 * anda; l.linea(m([[s * T * 0.4, top + 4], [s * T * 0.5, top - 12], [s * T * 0.72 - b, top - 24]]), 5); l.figura(m(aro(s * T * 0.74 - b, top - 27, 7)), NARANJA, 4); }
    if (d.cabeza === 'cresta') for (let i = 0; i < 4; i++) { const y = top + alto * (0.14 + i * 0.2); l.figura(m([[-W * 0.86, y], [-W * 1.32, y + 7], [-W * 1.32, y + 7], [-W * 0.9, y + 19]]), d.detalle ? d.detalle() : piel, 4.4); }

    // Cuerpo
    let c;
    if (d.base === 'nube') {
      const n = 11;
      c = Array.from({ length: n * 2 }, (_, i) => { const a = (i / (n * 2)) * Math.PI * 2, k = i % 2 ? 1.04 : 0.86; return [Math.cos(a) * W * k, (y0 + top) / 2 + (Math.sin(a) * alto * k) / 2]; });
    } else {
      c = [[-W + 3, y0], [-W, y0 - 6], [-W * 0.97, medio], [-T, top + 11], [-T + 3, top + 2], [-T + 11, top], [0, top + caida * 0.5 - 1], [T - 11, top + caida], [T - 3, top + caida + 2], [T, top + caida + 11], [W * 0.98, medio + 4], [W, y0 - 6], [W - 3, y0]];
      const n = Math.max(Math.round(d.w / 17), 3);
      if (d.base === 'picos') for (let i = 0; i <= n * 2; i++) { const q = [W - 2 - ((d.w - 4) * i) / (n * 2), y0 - (i % 2 ? 13 : 0)]; c.push(q, q); }
      if (d.base === 'gotas') for (let i = 0; i < n; i++) { const a = W - 3 - ((d.w - 6) * i) / n, b = (d.w - 6) / n; c.push([a - b * 0.12, y0 - 10], [a - b * 0.5, y0 + 1], [a - b * 0.88, y0 - 10]); }
    }
    if (d.halo && !PUNTO) l.linea(m(c), 14, '#fffaf0', { cerrado: true });
    if (d.color) l.volumen(m(c), piel, 11); else l.mancha(m(c), piel, 0, 0);
    l.linea(m(c), 6.4, TINTA, { cerrado: true });

    // Pelitos en la frente
    if (d.cabeza === 'pelos') for (let i = 0; i < 4; i++) l.linea(m([[-T * 0.1 + i * 7, top - 1 + caida * 0.5], [-T * 0.1 + i * 7 + 1, top + 13 + (i % 2) * 5]]), 3.4);

    // Ojos
    const lx = d.lado || 0, ey = top + alto * (d.ey || 0.33), k = d.ojos || 1;
    const R = Math.min(W * (k === 1 ? 0.52 : k === 2 ? 0.34 : 0.25), alto * 0.24);
    for (let i = 0; i < k; i++) {
      const g = k === 2 && i ? 0.8 : 1, x = lx * W + (i - (k - 1) / 2) * R * 2.25, y = ey + (k === 3 && i === 1 ? -R * 0.5 : 0) + caida * 0.4, q = R * g;
      if (parpadeo || dormido) { l.linea(m([[x - q, y], [x, y + q * 0.45], [x + q, y - 1]]), 5); continue; }
      l.figura(m(aro(x, y, q, q * 1.02, 10)), '#ffffff', 5, { dx: 0, dy: 0 });
      if (ojos) ojos.push([x, y, q]);
      else l.mancha(m(aro(x + mx * q * 0.52, y + my * q * 0.52, q * 0.34, q * 0.36, 7)), TINTA, 0, 0);
      if (d.parpado) l.linea(m([[x - q * 0.95, y - q * 0.3], [x, y - q * 0.44], [x + q * 0.95, y - q * 0.3]]), 4.4);
    }

    // Boca
    const by = Math.min(ey + R * 1.25 + alto * 0.05, y0 - alto * 0.2), bw = W * 0.62, bx = lx * W * 0.5, lengua = ROSA;
    const tipo = aire || risa > 0.5 ? 'risa' : dormido ? 'lengua' : d.boca;
    if (tipo === 'risa') {
      const h = Math.min(alto * 0.27, 34) * (0.8 + risa * 0.3);
      l.mancha(m([[bx - bw, by], [bx - bw, by], [bx, by + 3], [bx + bw, by - 1], [bx + bw, by - 1], [bx + bw * 0.76, by + h * 0.8], [bx, by + h], [bx - bw * 0.8, by + h * 0.75]]), TINTA, 0, 0);
      l.mancha(m([[bx - bw * 0.45, by + h * 0.86], [bx, by + h * 0.52], [bx + bw * 0.5, by + h * 0.84], [bx, by + h * 0.95]]), lengua, 0, 0);
      for (const s of [-0.34, 0.08]) l.mancha(m([[bx + bw * s, by + 1], [bx + bw * (s + 0.34), by + 1], [bx + bw * (s + 0.32), by + h * 0.36], [bx + bw * (s + 0.02), by + h * 0.34]]), '#ffffff', 0, 0, true);
      l.linea(m([[bx - bw * 1.14, by - 4], [bx - bw, by], [bx, by + 3], [bx + bw, by - 1], [bx + bw * 1.14, by - 5]]), 5);
    } else if (tipo === 'dientes') {
      const n = 5;
      for (let i = 0; i < n; i++) { const a = bx - bw * 0.9 + (bw * 1.8 * i) / n, b = (bw * 1.8) / n, q = by + Math.sin(((i + 0.5) / n) * Math.PI) * 5; l.figura(m([[a, q], [a + b * 0.12, q + 9], [a + b * 0.5, q + 13], [a + b * 0.88, q + 9], [a + b, q]]), '#ffffff', 3.6, { dx: 0, dy: 0 }); }
      l.linea(m([[bx - bw * 1.1, by - 5], [bx - bw * 0.6, by + 3], [bx, by + 6], [bx + bw * 0.6, by + 3], [bx + bw * 1.1, by - 5]]), 5);
    } else if (tipo === 'lengua') {
      l.figura(m([[bx + bw * 0.1, by + 3], [bx + bw * 0.12, by + 14], [bx + bw * 0.36, by + 18], [bx + bw * 0.58, by + 12], [bx + bw * 0.6, by + 1]]), lengua, 4, { dx: 0, dy: 0 });
      l.linea(m([[bx - bw, by - 4], [bx - bw * 0.4, by + 4], [bx + bw * 0.4, by + 3], [bx + bw, by - 6]]), 5);
    } else if (tipo === 'colmillos') {
      l.linea(m([[bx - bw, by + 6], [bx - bw * 0.3, by + 2], [bx + bw * 0.4, by + 3], [bx + bw, by + 7]]), 5);
      for (const s of [-0.62, 0.36]) l.figura(m([[bx + bw * s, by + 3], [bx + bw * (s + 0.13), by - 11], [bx + bw * (s + 0.13), by - 11], [bx + bw * (s + 0.28), by + 3]]), '#ffffff', 3.6, { dx: 0, dy: 0 });
    } else {
      const z = [];
      for (let i = 0; i <= 8; i++) { const q = [bx - bw + (bw * 2 * i) / 8, by + (i % 2 ? 8 : 0)]; z.push(q, q); }
      l.linea(m(z), 4.6);
    }

    // Marcas de la panza
    const py = y0 - Math.max(alto * 0.12, 11);
    if (d.marca === 'corazon') l.figura(m(corazon(-W * 0.5, py + 1, 6.5)), NARANJA, 3.4, { dx: 0, dy: 0 });
    if (d.marca === 'rayas') for (const x of [0.45, 0.62, 0.78]) l.linea(m([[W * x, py - 9], [W * x - 3, py + 2]]), 3.6);
    if (d.marca === 'puntos') for (const [x, y] of [[-0.6, 0], [-0.38, -6], [-0.42, 6]]) l.mancha(m(aro(W * x, py + y, 2.7, 2.7, 6)), TINTA, 0, 0);
    if (d.marca === 'mas') { l.linea(m([[W * 0.4, py], [W * 0.4 + 12, py - 1]]), 3.6); l.linea(m([[W * 0.4 + 6, py - 6], [W * 0.4 + 6, py + 6]]), 3.6); }
    if (d.marca === 'espiral') l.linea(m(Array.from({ length: 9 }, (_, i) => [W * 0.45 + Math.cos(i * 0.95) * (10 - i), py - 3 + Math.sin(i * 0.95) * (10 - i)])), 3.2);
  });
}

const HEROE = { w: 96, h: 146, base: 'patas', brazos: true, cabeza: 'cuernos', detalle: () => HUESO, boca: 'dientes', ojos: 1, ey: 0.36, marca: 'corazon', color: () => CUERPO, halo: true };
const con = (ficha) => (l, p) => bicho(l, p, ficha);
const ELENCO = [
  { d: con({ w: 92, h: 122, base: 'patas', brazos: true, cabeza: 'antenas', boca: 'risa', ojos: 2, marca: 'puntos' }), vel: 46 },
  { d: con({ w: 74, h: 156, base: 'patas', cabeza: 'pelos', boca: 'colmillos', ojos: 1, marca: 'rayas', color: () => NARANJA }), vel: 38 },
  { d: con({ w: 128, h: 92, base: 'patas', n: 4, pata: 20, cabeza: 'cresta', detalle: () => NARANJA, boca: 'lengua', ojos: 1, lado: 0.35, marca: 'espiral' }), vel: 60 },
  { d: con({ w: 84, h: 128, base: 'patas', brazos: true, cabeza: 'orejas', boca: 'dientes', ojos: 1, marca: 'mas', color: () => CIAN }), vel: 52 },
  { d: con({ w: 90, h: 112, base: 'patas', cabeza: 'cuernos', detalle: () => AMARILLO, boca: 'sierra', ojos: 3, marca: 'corazon' }), vel: 44 },
];

// Ficha al azar, pero siempre la misma para la misma semilla.
function ficha(s, w, h) {
  const de = (k, lista) => lista[Math.floor(azar(s * 3.7 + k) * lista.length)];
  const ancho = w > h * 1.25, base = w > 60 && Math.abs(w - h) < 26 ? de(1, ['nube', 'patas']) : de(1, ['patas', 'patas', 'picos', 'gotas']);
  return {
    w, h, base, n: ancho ? 4 : de(2, [2, 3]), pata: 15, t: 0.84 + azar(s + 5) * 0.16, s: (azar(s + 6) - 0.5) * 12,
    cabeza: base === 'nube' ? 'cuernos' : de(3, ['pelos', 'cuernos', 'cresta', 'orejas', 'nada', 'pelos']),
    boca: de(4, ['dientes', 'risa', 'lengua', 'colmillos', 'sierra', 'dientes']), ojos: ancho ? de(7, [1, 2, 3]) : de(7, [1, 1, 2]),
    lado: ancho ? (azar(s + 8) - 0.5) * 0.7 : 0, marca: de(9, ['corazon', 'rayas', 'puntos', 'mas', 'espiral']), brazos: azar(s + 10) > 0.6 && !ancho, parpado: azar(s + 12) > 0.8,
  };
}

// ---------------------------------------------------------------- lienzo

let turno = 0;
class Lienzo {
  constructor(lienzo, medida) {
    this.lienzo = lienzo;
    this.medida = medida;
    this.ctx = lienzo.getContext('2d', { willReadFrequently: true });
    this.n = 0;
    this.vivo = true;
    this.rehacer = () => { this.medir(); this.redibujar(); };
    lectores.add(this.rehacer);
    let previo = performance.now() + (turno++ % 2) * (CUADRO / 2);
    const ciclo = () => {
      if (!this.vivo) return;
      const t = performance.now();
      const dt = Math.min((t - previo) / 1000, 0.2);
      if (dt * 1000 >= CUADRO - 4 && this.W && !quieto.matches && !this.ocupado) {
        previo = t;
        this.n++;
        this.avanzar(dt);
        this.redibujar();
      }
      requestAnimationFrame(ciclo);
    };
    requestAnimationFrame(ciclo);
  }
  ajustar(medida) {
    const m = this.medida;
    if (m.W === medida.W && m.H === medida.H && m.dpr === medida.dpr && m.alto === medida.alto) return;
    this.medida = medida;
    this.rehacer();
  }
  quitar() {
    this.vivo = false;
    lectores.delete(this.rehacer);
  }
  medir() {
    const { W, H, alto, dpr } = this.medida;
    this.dpr = PUNTO ? 1 / (this.punto || PUNTO) : dpr;
    Object.assign(this, { W, H, alto });
    this.lienzo.width = Math.round(W * this.dpr);
    this.lienzo.height = Math.round(H * this.dpr);
  }
  // El trazo cambia cada dos cuadros, como en la animación "a doses".
  get hervor() { return PUNTO ? 0 : (this.n >> 1) % 4; }
  redibujar() {
    if (this.W < 24 || this.H < 24) return;
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this.ctx.clearRect(0, 0, this.W, this.H);
    this.pintar(this.ctx);
    if (PUNTO) {
      const d = this.ctx.getImageData(0, 0, this.lienzo.width, this.lienzo.height);
      aPaleta(d.data);
      this.ctx.putImageData(d, 0, 0);
    }
    this.alPintar?.();
  }
  personaje(dibujo, x, y, escala, dir, pose, grosor = 1, sx = 1, sy = 1, giro = 0) {
    const c = this.ctx;
    c.save();
    c.translate(x, y);
    c.scale(escala * dir * sx, escala * sy);
    if (giro) { c.translate(0, -75); c.rotate(giro); c.translate(0, 75); }
    dibujo(new Lapiz(c, this.hervor, grosor, PUNTO ? escala / 2 : escala), pose);
    c.restore();
  }
}

// ---------------------------------------------------------------- paisaje con el protagonista

const ESCENA_INICIAL = () => ({ x: 0, mx: 0, my: 0, ox: 0, oy: 0, dir: 1, fase: 0, anda: 0, y: 0, vy: 0, golpe: 0, giro: 0, suelo: 0, t: 0, dormido: false, motas: [], ojos: [] });
export class Escena extends Lienzo {
  constructor(lienzo, medida, { corre = false, vacia = false, horizonte = 0.74, sol = 0.5 } = {}) {
    super(lienzo, medida);
    Object.assign(this, ESCENA_INICIAL(), { corre, vacia, horizonte, sol });
    this.medir();
    this.redibujar();
  }

  mirar(x, y) { this.ox = x; this.oy = y; }
  dormir(si) { this.dormido = si; }
  saltar() {
    if (this.dormido || quieto.matches) return;
    this.vy = this.impulso(500);
    this.corazones(5);
  }
  // Se aplasta contra el borde de la pantalla.
  chocar() { if (!this.dormido) this.golpe = 1.1; }
  girar() {
    if (this.dormido || quieto.matches) return;
    this.vy = this.impulso(420);
    this.giro = 0.001;
  }
  corazones(n) {
    for (let i = 0; i < n; i++) this.motas.push({ x: (Math.random() - 0.5) * 60, y: 90 + Math.random() * 40, vx: (Math.random() - 0.5) * 190, vy: 70 + Math.random() * 90, v: 1, a: (Math.random() - 0.5) * 0.7, s: i });
  }
  // Impulso para no salirse del cuadro.
  impulso(max) {
    const e = this.escala(), aire = (this.H * this.horizonte) / e - 160;
    return Math.min(max, Math.sqrt(3500 * Math.max(aire, 26)));
  }
  escala() { return Math.min((this.H * 0.68) / 175, (this.W * 0.6) / 175); }

  avanzar(dt) {
    this.t += dt;
    const ox = this.corre ? 0.75 : this.ox, oy = this.corre ? Math.sin(this.t) * 0.3 : this.oy;
    this.mx += (Math.abs(ox) - this.mx) * 0.55;
    this.my += (oy - this.my) * 0.55;
    if (Math.abs(ox) > 0.12) this.dir = Math.sign(ox);
    const fuerza = this.dormido ? 0 : Math.min(Math.hypot(ox, oy) * 1.5, 1);
    this.anda += (fuerza - this.anda) * 0.5;
    if (this.anda < 0.06) this.anda = 0;
    this.fase += dt * (5 + this.anda * 13);
    this.suelo -= this.dir * this.anda * dt * 190;
    if (this.vy || this.y > 0) {
      this.y += this.vy * dt;
      this.vy -= 1750 * dt;
      if (this.y <= 0) { this.y = this.vy = 0; this.golpe = 1; }
    } else this.golpe *= 0.35;
    if (this.giro) { this.giro += dt * 14; if (this.giro > Math.PI * 2) this.giro = 0; }
    for (const m of this.motas) { m.x += m.vx * dt; m.y += m.vy * dt; m.vx *= 0.88; m.vy = m.vy * 0.86 - 9; m.v -= dt * 0.9; }
    this.motas = this.motas.filter((m) => m.v > 0);
  }

  medir() {
    super.medir();
    this.fondos = [];
    this.ojos = [];
  }

  // El fondo se pinta una vez en tres versiones y se alternan.
  fondo(k) {
    if (this.fondos[k]) return this.fondos[k];
    const { W, H } = this, h = H * this.horizonte;
    const lienzo = nuevoLienzo(this.lienzo.width, this.lienzo.height);
    // En memoria, igual que el lienzo visible: mezclarlo con la gráfica es lento
    // y puede dejar cuadros vacíos.
    const c = lienzo.getContext('2d', { willReadFrequently: true });
    c.scale(this.dpr, this.dpr);
    const l = new Lapiz(c, k);
    if (PUNTO) this.cieloRetro(c, l, W, H, h);
    else { c.fillStyle = '#fffaf0'; c.fillRect(0, 0, W, H); }
    this.mural(c, k, W, h);
    return (this.fondos[k] = lienzo);
  }

  // Noche cuadriculada con sol a franjas, como póster synthwave.
  cieloRetro(c, l, W, H, h) {
    c.fillStyle = '#101040';
    c.fillRect(0, 0, W, H);
    c.fillStyle = '#251a63';
    for (let x = 12; x < W; x += 24) c.fillRect(x, 0, 3, H);
    for (let y = 12; y < H; y += 24) c.fillRect(0, y, W, 3);
    const r = Math.min(W * 0.36, h * 0.6), cx = W * this.sol, cy = h - r * 0.55;
    // Estallido con trama de puntos
    const picos = Array.from({ length: 26 }, (_, i) => { const a = (i / 26) * Math.PI * 2, q = r * (i % 2 ? 1.08 : 1.42 + azar(i) * 0.2); return [cx + Math.cos(a) * q, cy + Math.sin(a) * q]; });
    l.llenar(picos, '#5b3aa6');
    c.save(); c.clip(); c.fillStyle = '#3b2483';
    for (let y = 0; y < h; y += 6) for (let x = (y % 12 ? 6 : 0); x < W; x += 12) c.fillRect(x, y, 3, 3);
    c.restore();
    c.save();
    c.beginPath(); c.arc(cx, cy, r, 0, 7); c.clip();
    c.fillStyle = '#f7b538'; c.fillRect(0, 0, W, cy - r * 0.35);
    c.fillStyle = '#ffa65c'; c.fillRect(0, cy - r * 0.35, W, r * 0.35);
    c.fillStyle = '#f47a2c'; c.fillRect(0, cy, W, h);
    c.fillStyle = '#3b2483';
    for (let i = 0; i < 5; i++) c.fillRect(0, cy - r * 0.12 + i * r * 0.19, W, 3 + i * 3);
    c.restore();
    for (let i = 0; i < 8; i++) {
      const x = Math.round((W * (azar(i + 11) * 0.8 + i)) / 8 / 3) * 3, y = Math.round((h * (0.05 + azar(i + 71) * 0.42)) / 3) * 3, t = i % 3 ? 3 : 6;
      if (Math.hypot(x - cx, y - cy) < r * 1.5) continue;
      c.fillStyle = i % 2 ? '#f3dfb3' : '#f7b538';
      c.fillRect(x - t, y, t * 2 + 3, 3); c.fillRect(x, y - t, 3, t * 2 + 3);
    }
  }

  // El protagonista corre sobre un teclado beige gigante.
  teclado(c, l, W, H, h) {
    c.fillStyle = '#0a0a24'; c.fillRect(0, h - 3, W, H - h + 3);
    c.fillStyle = '#d3bd8c'; c.fillRect(0, h, W, H - h);
    c.fillStyle = '#f3dfb3'; c.fillRect(0, h, W, 3);
    const alto = Math.max(H - h, 30), t = Math.max(Math.round((alto * 0.5) / 3) * 3, 18), s = Math.round(this.suelo / 3) * 3;
    for (let f = 0; f < 3; f++) {
      const y = h + 9 + f * (t + 3);
      for (let i = -1; i < W / (t + 6) + 1; i++) {
        const x = i * (t + 6) + (((s + f * 9) % (t + 6)) + t + 6) % (t + 6);
        c.fillStyle = '#0a0a24'; c.fillRect(x - 3, y - 3, t + 6, t + 3);
        c.fillStyle = '#a8926a'; c.fillRect(x, y, t, t - 3);
        c.fillStyle = '#f3dfb3'; c.fillRect(x, y, t - 3, t - 9);
      }
    }
  }

  // Mural de monstruitos encajados. Cada versión los dibuja en otra pose, así
  // todo el muro baila; las pupilas se pintan aparte porque te siguen.
  mural(c, k, W, h) {
    const filas = PUNTO ? 1 : Math.max(Math.round(h / 74), 2), alto = PUNTO ? Math.min(h * 0.46, 105) : h / filas, ojos = (this.ojos[k] = []);
    for (let f = 0; f < filas; f++) {
      const piso = PUNTO ? h : h - (filas - 1 - f) * alto + 3;
      let x = -14 - azar(f + 2) * 24;
      for (let i = 0; x < W + 10; i++) {
        const s = f * 31 + i * 7 + 4, a = alto * (0.62 + azar(s) * 0.62), e = alto / 118;
        const baile = Math.sin((k / 4) * Math.PI * 2 + i * 1.7 + f), d = ficha(s, a / e - 13, 106 - (f % 2 ? azar(s + 1) * 8 : 0));
        if (PUNTO) { const color = [CIAN, NARANJA, '#7a4fd0', HUESO, AMARILLO][(i * 2 + f) % 5]; d.color = () => color; }
        const local = [];
        c.save();
        c.translate(x + a / 2, piso);
        c.scale(e, e * (1 + baile * 0.035));
        bicho(new Lapiz(c, k, PUNTO ? 1 : 0.95, e), { ojos: local, ala: 0.5 + baile * 0.4, inclina: baile * 0.025, fase: 0 }, d);
        c.restore();
        for (const o of local) ojos.push([x + a / 2 + o[0] * e, piso + o[1] * e * (1 + baile * 0.035), o[2] * e, s]);
        x += a;
      }
    }
  }

  // Suelo de rocas negras talladas.
  rocas(c, l, W, H, h) {
    const ancho = Math.max(W / 5, 60), n = Math.ceil(W / ancho) + 2, base = Math.floor(this.suelo / ancho), resto = this.suelo - base * ancho;
    for (let i = -1; i < n; i++) {
      const s = ((i - base) % 40) + 60, x = i * ancho + resto, a = (H - h) * (0.25 + azar(s) * 0.75);
      l.n = 300 + ((s * 7) % 90);
      l.llenar([[x - 12, H], [x - 6, h + 3], [x + ancho * 0.22, h - a * 0.55], [x + ancho * 0.52, h - a * 0.3], [x + ancho * 0.74, h - a * 0.75 * azar(s + 5)], [x + ancho + 10, h + 4], [x + ancho + 12, H]], TINTA);
      l.linea([[x + ancho * 0.22, h - a * 0.5], [x + ancho * 0.34, h + 6], [x + ancho * 0.2, h + (H - h) * 0.55]], 2.6, '#5d5650', { recto: true });
      l.linea([[x + ancho * 0.52, h - a * 0.25], [x + ancho * 0.66, h + 9], [x + ancho * 0.9, h + 15]], 2.2, '#5d5650', { recto: true });
    }
  }

  pintar(c) {
    if (!this.motas) return;
    const { W, H } = this, h = H * this.horizonte, l = new Lapiz(c, this.hervor);
    const k = (this.n >> 1) % 4;
    c.drawImage(this.fondo(k), 0, 0, W, H);
    for (const [x, y, q, s] of this.ojos[k]) {
      if (this.dormido || (this.t + s * 0.37) % 4.3 < 0.17) { // ojo cerrado
        l.mancha(aro(x, y, q * 0.98, q, 9), PUNTO ? '#d3bd8c' : '#e8dfcc', 0, 0);
        l.linea([[x - q * 0.9, y], [x, y + q * 0.3], [x + q * 0.9, y]], 3);
      } else l.mancha(aro(x + this.dir * this.mx * q * 0.55, y + this.my * q * 0.55, q * 0.36, q * 0.38, 7), TINTA, 0, 0);
    }

    (PUNTO ? this.teclado : this.rocas).call(this, c, l, W, H, h);
    if (this.vacia) return;

    const e = this.escala();
    const destino = this.corre ? 0 : this.dir * this.mx * W * 0.13;
    this.x += (destino - this.x) * 0.4;
    const px = W / 2 - 6 * this.dir * e + this.x, base = h + (H - h) * (PUNTO ? 0.5 : 0.34);
    const aire = this.y > 2;
    const sombra = 48 * e * (1 - Math.min(this.y / 260, 0.6));
    l.mancha(aro(px, base + 1, sombra, 7 * e, 9), PUNTO ? '#a8926a' : '#38332f', 0, 0);

    const golpe = this.golpe > 0.05 ? this.golpe : 0;
    const aliento = this.dormido ? Math.sin(this.t * 2.4) * 0.035 : this.anda ? 0 : Math.sin(this.t * 3.4) * 0.014;
    const ciclo = this.t % 3.7;
    this.personaje(con(HEROE), px, base - this.y * e, e, this.dir, {
      fase: this.fase,
      anda: this.anda,
      inclina: this.dormido ? 0 : this.anda * 0.13,
      mx: this.mx,
      my: this.my,
      ala: aire ? 0.95 : this.dormido ? -0.2 : this.anda * 0.8,
      risa: aire || this.anda > 0.75 ? 1 : 0,
      parpadeo: ciclo < 0.16 || (ciclo > 0.32 && ciclo < 0.44) ? 1 : 0,
      dormido: this.dormido,
      aire,
    }, 1, 1 + golpe * 0.2 - aliento * 0.5, 1 - golpe * 0.24 + aliento, this.giro);

    if (this.dormido) for (let i = 0; i < 3; i++) {
      const v = (this.t * 0.45 + i / 3) % 1, t = (6 + v * 11) * e * 1.2, x = px + this.dir * (50 + v * 32 + Math.sin(v * 9) * 5) * e, y = base - (112 + v * 66) * e;
      const z = [[x - t, y - t], [x + t, y - t], [x - t, y + t], [x + t, y + t]];
      l.linea(z, PUNTO ? 9 : 13, PUNTO ? TINTA : '#fffaf0', { recto: true, amp: 0.7 });
      l.linea(z, 4, PUNTO ? HUESO : TINTA, { recto: true, amp: 0.7 });
    }
    if (this.golpe > 0.3) for (const s of [-1, 1]) for (const k of [0, 1]) l.linea([[px + s * (58 + k * 6) * e, base - (4 + k * 15) * e], [px + s * (82 + k * 4) * e, base - (10 + k * 25) * e]], 4, HUESO);
    for (const m of this.motas) l.girado(px + m.x * e * 1.6, base - (m.y + this.y * 0.4) * e, m.a, () => l.figura(corazon(0, 0, (8 + (m.s % 3) * 3) * e * (0.6 + m.v * 0.6)), '#ff3b4e', 3.4, { dx: 0, dy: 0 }));
  }
}

// Miniatura de una skin para el selector, sin cambiar la que está puesta.
export function muestra(nombre, W = 150, H = 84) {
  const antes = actual, lienzo = document.createElement('canvas');
  usarColores(nombre);
  const dpr = PUNTO ? 1 / 2 : 2;
  lienzo.width = W * dpr;
  lienzo.height = H * dpr;
  const e = Object.assign(Object.create(Escena.prototype), ESCENA_INICIAL(), {
    lienzo, ctx: lienzo.getContext('2d', { willReadFrequently: true }), W, H, dpr, n: 0, t: 1, fondos: [], horizonte: 0.8, sol: 0.5, mx: 0.5, anda: 0.5, fase: 1,
  });
  e.redibujar();
  usarColores(antes);
  return lienzo.toDataURL();
}

// ---------------------------------------------------------------- desfile

export class Desfile extends Lienzo {
  constructor(lienzo, medida, cantidad, { fiesta = false } = {}) {
    super(lienzo, medida);
    this.punto = 2;
    this.fiesta = fiesta;
    this.t = 0;
    this.gente = Array.from({ length: cantidad }, (_, i) => ({
      ...ELENCO[i % ELENCO.length], u: (i + 0.5) / cantidad, y: 0, vy: 0, dir: i % 2 ? -1 : 1, fase: i * 2, anda: 1, pausa: 0, golpe: 0, reloj: i * 1.3,
    }));
    this.medir();
    this.redibujar();
  }

  avanzar(dt) {
    const { alto } = this;
    this.t += dt;
    for (const g of this.gente) {
      g.reloj += dt;
      if (g.y > 0 || g.vy > 0) {
        g.y += g.vy * dt;
        g.vy -= alto * 17 * dt;
        if (g.y <= 0) { g.y = g.vy = 0; g.golpe = 1; }
      } else {
        g.golpe *= 0.3;
        if (Math.random() < dt * (this.fiesta ? 1.1 : 0.14)) this.brincar(g);
      }
      if (g.pausa > 0) { g.pausa -= dt; g.anda = 0; } else {
        g.anda = 1;
        g.fase += dt * (g.bajo ? 6 : 6 + g.vel * 0.09);
        g.u += (g.dir * g.vel * (alto / 64) * (g.prisa > 0 ? 2.6 : 1) * dt) / this.W;
        if (Math.random() < dt * 0.13) g.pausa = 0.7 + Math.random() * 2;
        else if (Math.random() < dt * 0.05) g.dir *= -1;
      }
      if (g.prisa > 0) g.prisa -= dt;
      const m = (alto * 0.42) / this.W;
      if (g.u < m) { g.u = m; g.dir = 1; }
      if (g.u > 1 - m) { g.u = 1 - m; g.dir = -1; }
    }
  }
  festejar(si) { this.fiesta = si; }
  brincar(g, f = 1) {
    if (g.y === 0) g.vy = this.alto * (g.bajo ? 2.4 : 4.2) * f * (0.8 + Math.random() * 0.3);
  }
  saltar() { if (!quieto.matches) this.gente.forEach((g) => this.brincar(g, 1.1)); }
  correr(dir) { for (const g of this.gente) { g.dir = dir; g.pausa = 0; g.prisa = 0.5; } }

  pintar() {
    if (!this.gente) return;
    const { alto } = this, e = alto / 186;
    for (const g of this.gente) {
      const golpe = g.golpe > 0.05 ? g.golpe : 0, ciclo = g.reloj % 4.1, aire = g.y > 1;
      this.personaje(g.d, g.u * this.W, this.H - 3 - g.y, e * (g.escala || 1), g.dir, {
        fase: g.fase, anda: aire ? 0 : g.anda, inclina: g.anda * 0.06, mx: 0.35, my: g.anda ? 0 : Math.sin(g.reloj * 2) * 0.5,
        ala: aire ? 0.95 : 0.25, parpadeo: ciclo < 0.18 ? 1 : 0, aire,
      }, PUNTO ? 0.95 : e < 0.5 ? 1.45 : 1.1, 1 + golpe * 0.2, 1 - golpe * 0.24);
    }
  }
}

// ---------------------------------------------------------------- logo

// Letras talladas a mano en una caja de 100 x 140, con su hueco.
const LETRAS = {
  Z: [[[0, 0], [100, 0], [100, 36], [46, 104], [100, 104], [100, 140], [0, 140], [0, 104], [54, 36], [0, 36]]],
  A: [[[28, 0], [72, 0], [102, 140], [67, 140], [62, 114], [38, 114], [33, 140], [-2, 140]], [[43, 84], [50, 46], [57, 84]]],
  R: [[[0, 0], [72, 0], [98, 22], [98, 64], [78, 84], [102, 140], [65, 140], [48, 96], [35, 96], [35, 140], [0, 140]], [[35, 32], [60, 32], [62, 62], [35, 64]]],
  P: [[[0, 0], [74, 0], [100, 24], [100, 72], [74, 98], [35, 98], [35, 140], [0, 140]], [[35, 32], [62, 32], [64, 64], [35, 66]]],
};

// El nombre en grande: las letras caen, y los monstruitos rebotan sobre ellas.
export class Logo extends Lienzo {
  constructor(lienzo, medida, texto = 'ZARPA') {
    super(lienzo, medida);
    this.t = 0;
    this.letras = [...texto].map((l, i) => ({ l, y: -1.6 - i * 0.55, vy: 0, golpe: 0, cae: true, hunde: 0, vh: 0, giro: (azar(i + 3) - 0.5) * 0.12 }));
    const n = this.letras.length;
    this.gente = [con(HEROE), ...ELENCO.map((g) => g.d)].slice(0, n).map((d, i) => ({ d, en: i, a: i, k: 1, dura: 0.7, alto: 1, espera: 1.5 + i * 0.22, golpe: 0, dir: i % 2 ? -1 : 1, vuelta: 0, visto: false }));
    this.chispas = [];
    this.medir();
    this.redibujar();
  }
  saltar() { for (const g of this.gente) if (g.k >= 1) g.espera = Math.min(g.espera, Math.random() * 0.15); }

  medir() {
    super.medir();
    this.fondo = null;
    const n = this.letras?.length || 5;
    this.e = Math.min((this.W * 0.92) / (n * 112), (this.H * 0.47) / 140, 2.6); // tamaño de letra
    this.x0 = (this.W - (n * 112 - 12) * this.e) / 2;
    this.piso = this.H * 0.92 - Math.max(this.H * 0.36 - 150 * this.e, 0) * 0.5;
  }
  chispear(x, y) {
    for (let i = 0; i < 7; i++) this.chispas.push({ x, y, a: Math.PI * (1.05 + (0.9 * i) / 6), v: 1, s: i });
  }

  avanzar(dt) {
    this.t += dt;
    for (const q of this.letras) {
      if (q.cae) {
        q.vy += 9.5 * dt;
        q.y += q.vy * dt;
        if (q.y >= 0) {
          q.y = 0;
          q.vh = Math.min(q.vy, 4) * 1.5;
          q.vy *= -0.3;
          if (q.vy > -0.6) { q.cae = false; q.vy = 0; }
        }
      }
      // resorte: se hunde al recibir a alguien y vuelve temblando
      for (let i = 0; i < 3; i++) { q.vh += (-q.hunde * 260 - q.vh * 9) * (dt / 3); q.hunde += q.vh * (dt / 3); }
    }
    for (const g of this.gente) {
      g.golpe *= 0.45;
      if (g.k < 1) {
        g.k += dt / g.dura;
        if (g.k >= 1) {
          g.k = 1;
          g.en = g.a;
          g.golpe = 1;
          g.vuelta = 0;
          this.letras[g.en].vh = 2.4 + g.alto;
          this.chispear(this.centro(g.en), this.cima(g.en));
          g.espera = Math.random() < 0.3 ? 0.35 + Math.random() * 0.5 : 0.05;
        }
      } else if ((g.espera -= dt) <= 0) {
        // A una letra vecina si está libre; si no, rebota en la suya.
        const tomadas = new Set(this.gente.filter((o) => o !== g).map((o) => o.a));
        const libres = this.letras.map((_, i) => i).filter((i) => i !== g.en && !tomadas.has(i) && Math.abs(i - g.en) <= 3);
        // Dos vecinos también pueden cambiar de sitio cruzándose en el aire.
        const vecino = this.gente.find((o) => o !== g && o.k >= 1 && Math.abs(o.en - g.en) === 1 && o.visto && g.visto);
        g.a = libres.length ? libres[Math.floor(Math.random() * libres.length)] : g.en;
        g.alto = 0.75 + Math.random() * 0.55;
        if (!libres.length && vecino && Math.random() < 0.55) {
          [g.a, vecino.a] = [vecino.en, g.en];
          vecino.k = 0; vecino.alto = 0.6; vecino.dura = 0.62; vecino.dir = Math.sign(vecino.a - vecino.en);
          g.alto = 1.35;
        }
        g.k = 0;
        g.dura = 0.5 + g.alto * 0.22;
        if (g.a !== g.en) g.dir = Math.sign(g.a - g.en);
        g.gira = g.visto && g.alto > 1.12;
        g.visto = true;
      }
    }
    for (const c of this.chispas) c.v -= dt * 3.4;
    this.chispas = this.chispas.filter((c) => c.v > 0);
  }

  centro(i) { return this.x0 + (i * 112 + 50) * this.e; }
  cima(i) { const q = this.letras[i]; return this.piso - 140 * this.e * (1 - q.hunde * 0.5) + Math.min(q.y, 0) * this.H; }

  pintar(c) {
    if (!this.gente) return;
    const { W, H, e } = this, l = new Lapiz(c, this.hervor, PUNTO ? 1 : 1.1);
    if (PUNTO) {
      if (!this.fondo) {
        this.fondo = nuevoLienzo(this.lienzo.width, this.lienzo.height);
        const f = this.fondo.getContext('2d', { willReadFrequently: true });
        f.scale(this.dpr, this.dpr);
        this.sol = 0.5;
        Escena.prototype.cieloRetro.call(this, f, new Lapiz(f, 0), W, H, H * 0.62);
      }
      c.drawImage(this.fondo, 0, 0, W, H);
    } else {
      // Estallido que gira detrás, recortado a mano.
      const R = Math.hypot(W, H), cx = W / 2, cy = H * 0.62;
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * Math.PI * 2 + this.t * 0.16;
        l.llenar([[cx, cy], [cx + Math.cos(a) * R, cy + Math.sin(a) * R], [cx + Math.cos(a + 0.21) * R, cy + Math.sin(a + 0.21) * R]], '#2b2420');
      }
    }
    const colores = [CUERPO, NARANJA, HUESO, PUNTO ? AMARILLO : CUERPO, NARANJA];
    this.letras.forEach((q, i) => {
      const [forma, hueco] = LETRAS[q.l] ?? LETRAS.A;
      c.save();
      c.translate(this.centro(i), this.piso + Math.min(q.y, 0) * H);
      c.rotate(q.giro + (q.cae ? q.y * 0.25 : Math.sin(this.t * 2.2 + i) * 0.012));
      c.scale(e * (1 + q.hunde * 0.28), e * (1 - q.hunde * 0.5));
      c.translate(-50, -140);
      const g = new Lapiz(c, this.hervor, PUNTO ? 1.5 : 1.25, e);
      if (!PUNTO) g.linea(forma, 19, '#fffaf0', { cerrado: true, recto: true });
      else g.linea(forma, 13, TINTA, { cerrado: true, recto: true });
      g.figura(forma, colores[i % 5], 8, { recto: true, s: 11 });
      if (hueco) g.llenar(hueco, TINTA);
      c.restore();
    });
    const tam = (e * 118) / 150;
    const orden = [...this.gente].sort((a, b) => (b.k < 1) - (a.k < 1));
    for (const g of orden.reverse()) {
      if (!g.visto) continue;
      const k = Math.min(g.k, 1), arco = 4 * k * (1 - k) * g.alto * Math.min(this.H * 0.2, 170 * e);
      const entra = g.k < 1 && g.en === g.a && !g.llego;
      const x = this.centro(g.en) + (this.centro(g.a) - this.centro(g.en)) * k;
      let y = this.cima(g.en) + (this.cima(g.a) - this.cima(g.en)) * k - arco;
      if (entra) y = this.cima(g.a) - (1 - k) * (1 - k) * H; // la primera vez caen del cielo
      if (g.k >= 1) g.llego = true;
      const aire = g.k < 1, golpe = g.golpe > 0.05 ? g.golpe : 0, sube = aire ? 1 - 2 * k : 0;
      this.personaje(g.d, x, y + 5 * e, tam, g.dir, {
        fase: this.t * 9, anda: 0, inclina: 0, mx: 0.35, my: -sube * 0.6, ala: aire ? 0.95 : 0.35 + Math.sin(this.t * 14 + g.a) * 0.3, risa: aire ? 1 : 0, parpadeo: 0, aire,
      }, PUNTO ? 1 : tam < 0.5 ? 1.4 : 1.1, 1 + golpe * 0.28 - Math.abs(sube) * 0.07, 1 - golpe * 0.32 + Math.abs(sube) * 0.1, g.gira && aire ? k * Math.PI * 2 : 0);
    }
    for (const s of this.chispas) {
      const r = (20 + (1 - s.v) * 46) * e * 1.2, r2 = r + 15 * e * s.v * 1.4;
      l.linea([[s.x + Math.cos(s.a) * r, s.y + Math.sin(s.a) * r], [s.x + Math.cos(s.a) * r2, s.y + Math.sin(s.a) * r2]], 4.5, s.s % 2 ? AMARILLO : HUESO, { recto: true });
    }
  }
}

// ---------------------------------------------------------------- interfaz

const camino = (p) => `M${p.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join('L')}Z`;

// Papel rasgado detrás de botones y paneles (solo se ve en el tema monstruos).
function rasgar(w, h, s, orilla) {
  const p = densificar([[orilla, orilla], [w - orilla, orilla], [w - orilla, h - orilla], [orilla, h - orilla]], true, true);
  let largo = 0;
  return p.map((q, i) => {
    if (i) largo += Math.hypot(q[0] - p[i - 1][0], q[1] - p[i - 1][1]);
    const d = (k) => ruido(largo / 23, s + k) * 1.7 + ruido(largo / 4.5, s + k + 3) * 1.5;
    return [q[0] + d(1), q[1] + d(2)];
  });
}

export function entintar() {
  let semilla = 200;
  const papeles = [];
  for (const el of document.querySelectorAll('[data-tinta]')) {
    const s = (semilla += 13);
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('class', 'papel');
    svg.setAttribute('aria-hidden', 'true');
    svg.innerHTML = '<path class="orilla"/><path class="cara"/><path class="gasto"/>';
    el.prepend(svg);
    const trazar = () => {
      const w = el.offsetWidth, h = el.offsetHeight;
      if (!w || !h || PUNTO) return;
      svg.children[0].setAttribute('d', camino(rasgar(w, h, s, 1)));
      svg.children[1].setAttribute('d', camino(rasgar(w, h, s + 40, 4.5)));
      // Desgaste de imprenta, más fuerte cerca de los bordes
      let d = '';
      for (let i = 0, n = Math.min(12 + (w * h) / 900, 90); i < n; i++) {
        const a = azar(s + i) * w, borde = azar(s + i + 100) ** 5 * h * 0.5, y = i % 2 ? borde : h - borde, g = 0.4 + azar(s + i + 200) ** 2 * 2.2;
        d += `M${a.toFixed(1)} ${y.toFixed(1)}l${(g * 1.5).toFixed(1)} ${(-g * 0.4).toFixed(1)}l${(g * 0.3).toFixed(1)} ${g.toFixed(1)}l${(-g).toFixed(1)} ${(g * 0.4).toFixed(1)}Z`;
      }
      svg.children[2].setAttribute('d', d);
    };
    new ResizeObserver(trazar).observe(el);
    papeles.push(trazar);
  }

  // Íconos: en retro se pasan a píxeles; en monstruos, a pincel.
  const iconos = [...document.querySelectorAll('svg[data-icono]')].map((svg) => {
    const s = (semilla += 13);
    return () => {
      const trazos = [...document.querySelectorAll(`#${svg.dataset.icono} > *`)].flatMap((f) => {
        const total = f.getTotalLength(), partes = [[]];
        for (let i = 0, n = Math.ceil(total / 0.8); i <= n; i++) {
          const q = f.getPointAtLength((total * i) / n), p = partes[partes.length - 1], u = p[p.length - 1];
          if (u && Math.hypot(q.x - u[0], q.y - u[1]) > 1.8) partes.push([[q.x, q.y]]);
          else p.push([q.x, q.y]);
        }
        return partes.filter((a) => a.length > 1);
      });
      if (PUNTO) {
        const celdas = new Set(trazos.flat().map(([x, y]) => `M${Math.round((x - 1) / 2) * 2} ${Math.round((y - 1) / 2) * 2}h2v2h-2z`));
        svg.innerHTML = `<path shape-rendering="crispEdges" d="${[...celdas].join('')}"/>`;
      } else {
        svg.innerHTML = trazos.map((a, k) => `<path d="${camino(pincelada(a, { w: 3.1, recto: true, amp: 0.4, romo: 0.8, semilla: s + k }))}"/>`).join('');
      }
    };
  });

  // Grano para gastar los títulos.
  const g = document.createElement('canvas');
  g.width = g.height = 220;
  const c = g.getContext('2d');
  c.fillRect(0, 0, 220, 220);
  c.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 1100; i++) { const q = azar(i + 5) ** 4 * 2.5 + 0.35; c.beginPath(); c.ellipse(azar(i) * 220, azar(i + 700) * 220, q * 1.5, q * 0.7, azar(i + 90) * 3, 0, 7); c.fill(); }
  document.documentElement.style.setProperty('--grano', `url(${g.toDataURL()})`);

  const todo = () => [...papeles, ...iconos].forEach((f) => f());
  lectores.add(todo);
  todo();
}
