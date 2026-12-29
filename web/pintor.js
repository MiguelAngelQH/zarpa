// Hilo aparte donde se pintan los dibujos, para que nunca frenen al cursor.
// Se pinta en un lienzo propio y se manda cada cuadro ya terminado: mostrar
// directo el lienzo de este hilo deja cuadros en blanco en algunos Android.
import { Desfile, Escena, Logo, ponerTema, quieto } from './dibujos.js';

const TIPOS = { escena: Escena, desfile: Desfile, logo: Logo };
const dibujos = new Map();

function crear({ id, crear: tipo, medida, args }) {
  const obra = new TIPOS[tipo](new OffscreenCanvas(1, 1), medida, ...args);
  obra.alPintar = () => {
    if (obra.W < 24 || obra.H < 24) return;
    const cuadro = obra.lienzo.transferToImageBitmap();
    obra.ocupado = true; // hasta que la página lo muestre
    postMessage({ id, cuadro }, [cuadro]);
  };
  dibujos.set(id, obra);
  obra.redibujar();
}

onmessage = ({ data: d }) => {
  if (d.tema) ponerTema(d.tema);
  if (d.quieto !== undefined) quieto.matches = d.quieto;
  if (d.crear) crear(d);
  const obra = dibujos.get(d.id);
  if (d.visto && obra) obra.ocupado = false;
  if (d.hacer) obra?.[d.hacer](...d.args);
  if (d.hacer === 'quitar') dibujos.delete(d.id);
};
