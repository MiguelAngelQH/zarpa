// Coloca los dibujos en la página y los manda pintar en otro hilo. Si el
// navegador no puede, se pintan aquí mismo.
import * as local from './dibujos.js';

const aparte = 'OffscreenCanvas' in window && 'transferToImageBitmap' in OffscreenCanvas.prototype;
const pintor = aparte ? new Worker('pintor.js', { type: 'module' }) : null;
const calma = matchMedia('(prefers-reduced-motion: reduce)');
let siguiente = 1;
const puestos = new Map();
if (pintor) pintor.onmessage = ({ data: { id, cuadro } }) => {
  puestos.get(id)?.mostrar(cuadro);
  cuadro.close();
  pintor.postMessage({ id, visto: true });
};

export function ponerSkin(nombre) {
  local.ponerTema(nombre);
  document.documentElement.dataset.tema = local.temaPuesto();
  pintor?.postMessage({ tema: local.temaPuesto() });
}

function avisarCalma() {
  local.quieto.matches = calma.matches;
  pintor?.postMessage({ quieto: calma.matches });
}
calma.addEventListener('change', avisarCalma);
avisarCalma();

class Dibujo {
  constructor(tipo, clase, lugar, ...args) {
    this.id = siguiente++;
    this.lugar = lugar;
    this.lienzo = document.createElement('canvas');
    this.lienzo.className = clase;
    this.lienzo.setAttribute('aria-hidden', 'true');
    lugar.append(this.lienzo);
    const medida = this.medir();
    if (pintor) {
      this.pincel = this.lienzo.getContext('2d');
      puestos.set(this.id, this);
      // Si Android borra el lienzo por falta de memoria, se pide otra vez.
      this.lienzo.addEventListener('contextrestored', () => this.hacer('redibujar'));
      pintor.postMessage({ crear: tipo, id: this.id, medida, args });
    } else {
      this.obra = new { escena: local.Escena, desfile: local.Desfile, logo: local.Logo }[tipo](this.lienzo, medida, ...args);
    }
    this.vista = new ResizeObserver(() => this.hacer('ajustar', this.medir()));
    this.vista.observe(this.lienzo);
  }
  medir() {
    return { W: this.lienzo.clientWidth, H: this.lienzo.clientHeight, alto: this.lugar.clientHeight, dpr: Math.min(devicePixelRatio || 1, 2) };
  }
  // Cambia de tamaño y pinta en el mismo paso: nunca se ve vacío.
  mostrar(cuadro) {
    const { lienzo, pincel } = this;
    if (lienzo.width !== cuadro.width || lienzo.height !== cuadro.height) {
      lienzo.width = cuadro.width;
      lienzo.height = cuadro.height;
    } else pincel.clearRect(0, 0, cuadro.width, cuadro.height);
    pincel.drawImage(cuadro, 0, 0);
  }
  hacer(accion, ...args) {
    if (pintor) pintor.postMessage({ hacer: accion, id: this.id, args });
    else this.obra[accion](...args);
  }
  quitar() {
    this.vista.disconnect();
    puestos.delete(this.id);
    this.hacer('quitar');
  }
}

export const crearEscena = (lugar, opciones = {}) => new Dibujo('escena', 'paisaje', lugar, opciones);
export const crearDesfile = (lugar, cantidad, opciones = {}) => new Dibujo('desfile', 'tira', lugar, cantidad, opciones);
export const crearLogo = (lugar) => new Dibujo('logo', 'paisaje', lugar);
export { entintar, muestra } from './dibujos.js';
