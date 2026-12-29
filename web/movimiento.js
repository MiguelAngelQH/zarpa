// Convierte el giro del celular en movimiento del cursor.
//
// El cursor sigue dos giros: hacia los lados (alrededor de la vertical real) y
// arriba o abajo (alrededor del eje horizontal de la pantalla del celular). Se
// calculan respecto a la gravedad, así funciona igual con el celular acostado,
// inclinado o casi de pie.

const RAD = Math.PI / 180;
const punto = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

function matriz(alfa, beta, gama) {
  const a = alfa * RAD, b = beta * RAD, g = gama * RAD;
  const cA = Math.cos(a), sA = Math.sin(a);
  const cB = Math.cos(b), sB = Math.sin(b);
  const cG = Math.cos(g), sG = Math.sin(g);
  return [
    [cA * cG - sA * sB * sG, -cB * sA, cA * sG + cG * sA * sB],
    [cG * sA + cA * sB * sG, cA * cB, sA * sG - cA * cG * sB],
    [-cB * sG, sB, cB * cG],
  ];
}

// Giro en grados entre dos orientaciones, en los ejes del celular.
function giroEntre(p, q) {
  const d = (i, j) => p[0][i] * q[0][j] + p[1][i] * q[1][j] + p[2][i] * q[2][j];
  return [
    (d(2, 1) - d(1, 2)) / 2 / RAD,
    (d(0, 2) - d(2, 0)) / 2 / RAD,
    (d(1, 0) - d(0, 1)) / 2 / RAD,
  ];
}

// Suaviza el pulso de la mano cuando casi no hay movimiento y deja pasar los
// movimientos rápidos sin retraso.
class Filtro {
  constructor() { this.valor = 0; }
  paso(x, rapidez, dt) {
    const corte = 2.5 + 0.25 * rapidez;
    const k = 1 / (1 + 1 / (2 * Math.PI * corte * dt));
    this.valor += k * (x - this.valor);
    return this.valor;
  }
}

export class Movimiento {
  // alMover(dx, dy) recibe píxeles antes de aplicar la sensibilidad.
  constructor(alMover) {
    this.alMover = alMover;
    this.arriba = [0, 0, 1];
    this.fx = new Filtro();
    this.fy = new Filtro();
    this.ultimoGiro = 0;
    this.previa = null;
    this.suma = [0, 0, 0];
    this.error = [0, 0];
    this.orden = 0;
    this.activo = false;
  }

  // Debe llamarse dentro de un toque: el iPhone lo exige para pedir permiso.
  static async permiso() {
    const pedidos = [window.DeviceMotionEvent, window.DeviceOrientationEvent]
      .filter((e) => e && typeof e.requestPermission === 'function')
      .map((e) => e.requestPermission());
    try {
      return (await Promise.all(pedidos)).every((r) => r === 'granted');
    } catch {
      return false;
    }
  }

  // Devuelve true si el celular entrega datos de movimiento.
  async iniciar() {
    if (this.activo) return true;
    this.activo = true;
    addEventListener('deviceorientation', (e) => this.orientacion(e));
    if (!this.usarGiroscopio()) this.usarDeviceMotion();
    for (let i = 0; i < 25; i++) {
      await new Promise((r) => setTimeout(r, 100));
      if (this.ultimoGiro) return true;
    }
    return false;
  }

  usarGiroscopio() {
    if (!('Gyroscope' in window)) return false;
    try {
      this.sensor?.stop();
      const sensor = (this.sensor = new window.Gyroscope({ frequency: 60 }));
      let previo = 0;
      sensor.addEventListener('reading', () => {
        const dt = previo ? (sensor.timestamp - previo) / 1000 : 0;
        previo = sensor.timestamp;
        this.girar([sensor.x / RAD, sensor.y / RAD, sensor.z / RAD], dt);
      });
      sensor.addEventListener('error', () => {
        if (sensor !== this.sensor) return;
        sensor.stop();
        this.sensor = null;
        this.usarDeviceMotion();
      });
      sensor.start();
      return true;
    } catch {
      return false;
    }
  }

  // Android a veces apaga el sensor al cambiar de app o bloquear la pantalla.
  revisar() {
    if (this.sensor && performance.now() - this.ultimoGiro > 1200) {
      this.ultimoGiro = performance.now();
      this.usarGiroscopio();
    }
  }

  usarDeviceMotion() {
    if (this.conDeviceMotion) return;
    this.conDeviceMotion = true;
    let previo = 0;
    addEventListener('devicemotion', (e) => {
      const r = e.rotationRate;
      if (!r || r.alpha === null) return;
      const dt = previo ? Math.min((e.timeStamp - previo) / 1000, 0.05) : 0;
      previo = e.timeStamp;
      const v = [r.alpha, r.beta, r.gamma];
      for (let i = 0; i < 3; i++) this.suma[i] += v[i] * dt;
      // Los navegadores no coinciden en qué eje es cada valor (x,y,z o z,x,y).
      this.girar(this.orden ? [v[1], v[2], v[0]] : v, dt);
    });
  }

  orientacion(e) {
    if (e.beta === null || e.gamma === null) return;
    const m = matriz(e.alpha || 0, e.beta, e.gamma);
    this.arriba = m[2];
    if (this.previa) {
      const giro = giroEntre(this.previa.m, m);
      const s = this.suma;
      const lejos = (v) => (v[0] - giro[0]) ** 2 + (v[1] - giro[1]) ** 2 + (v[2] - giro[2]) ** 2;
      this.error[0] = this.error[0] * 0.98 + lejos(s);
      this.error[1] = this.error[1] * 0.98 + lejos([s[1], s[2], s[0]]);
      const actual = this.error[this.orden], otro = this.error[1 - this.orden];
      if (this.conDeviceMotion && actual > 2 && otro < actual * 0.4) this.orden = 1 - this.orden;

      // Celulares sin giroscopio: se usa el cambio de orientación.
      if (performance.now() - this.ultimoGiro > 1000 || this.soloOrientacion) {
        const dt = (e.timeStamp - this.previa.t) / 1000;
        if (dt > 0) {
          this.soloOrientacion = true;
          this.girar(giro.map((g) => g / dt), dt, true);
        }
      }
    }
    this.suma = [0, 0, 0];
    this.previa = { m, t: e.timeStamp };
  }

  girar(w, dt, deOrientacion = false) {
    if (!deOrientacion) this.soloOrientacion = false;
    this.ultimoGiro = performance.now();
    if (!(dt > 0) || dt > 0.25) return;

    const angulo = screen.orientation?.angle ?? window.orientation ?? 0;
    const derecha = { 0: [1, 0, 0], 90: [0, -1, 0], 180: [-1, 0, 0], 270: [0, 1, 0] }[(angulo + 360) % 360] || [1, 0, 0];
    const u = this.arriba;
    const inclinado = punto(derecha, u);
    const plano = derecha.map((c, i) => c - inclinado * u[i]);
    const largo = Math.hypot(...plano);
    const eje = largo > 0.35 ? plano.map((c) => c / largo) : derecha;

    const rapidez = Math.hypot(punto(w, u), punto(w, eje));
    const vx = this.fx.paso(-punto(w, u), rapidez, dt);
    const vy = this.fy.paso(-punto(w, eje), rapidez, dt);

    // Zona muerta suave: con la mano quieta el cursor queda quieto.
    const v = Math.hypot(vx, vy);
    const t = Math.min(Math.max((v - 0.4) / 1.2, 0), 1);
    const ganancia = t * t * (3 - 2 * t) * (0.75 + Math.min(v / 60, 1) * 0.75);
    this.alMover(vx * dt * ganancia, vy * dt * ganancia);
  }
}
