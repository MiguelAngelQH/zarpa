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
