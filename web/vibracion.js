// Vibración con patrones distintos para cada cosa, al estilo de un mando.
//
// El navegador solo controla tiempos (vibra, pausa, vibra...), no la fuerza. Por
// eso las cosas suaves son toques cortos y las fuertes son largas o repetidas.

// nombre: [prioridad, patrón en milisegundos]
const PATRONES = {
  // Botones
  izquierdo: [3, [20]],
  derecho: [3, [14, 40, 14]],
  soltar: [2, [9]],
  toque: [2, [12]],
  // Texturas al mover
  arrastre: [1, [8]],
  rueda: [1, [11]],
  borde: [2, [34, 24, 16]],
  // Lo que hay debajo del cursor
  enlace: [1, [10]],
  texto: [1, [7, 26, 7]],
  espera: [1, [16, 60, 16, 60, 16]],
  // Ventanas de la computadora
  menu: [2, [11, 22, 11]],
  cambio: [2, [18, 34, 10]],
  abre: [3, [10, 28, 18, 28, 38]],
  cierra: [3, [38, 28, 18, 28, 10]],
  minimiza: [3, [28, 24, 16, 24, 8]],
  maximiza: [3, [12, 18, 55]],
  restaura: [3, [32, 26, 12]],
  aviso: [4, [70, 60, 70, 60, 110]],
  // Conexión
  conecta: [4, [18, 50, 18, 50, 60]],
  desconecta: [4, [160]],
};
export const FUERZAS = { no: 0, suave: 0.75, fuerte: 1.5 };

let ocupada = 0;
let nivel = 0;

export function vibrar(nombre, fuerza) {
  const k = FUERZAS[fuerza] ?? 1;
  const [prioridad, patron] = PATRONES[nombre];
  const ahora = performance.now();
  // Un toque leve no interrumpe a uno importante que sigue sonando.
  if (!k || !navigator.vibrate || (ahora < ocupada && prioridad < nivel)) return;
  const ajustado = patron.map((ms, i) => (i % 2 ? ms : Math.max(Math.round(ms * k), 6)));
  navigator.vibrate(ajustado);
  nivel = prioridad;
  ocupada = ahora + ajustado.reduce((a, b) => a + b, 0);
}
