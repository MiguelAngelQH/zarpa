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
