// Bienvenida animada. Se muestra la primera vez y se puede repetir.
//
// Cada paso tiene un gesto del protagonista y una demostración en movimiento.
import { crearDesfile, crearEscena, crearLogo } from './animacion.js';

const CEL = '<rect class="g-cel" x="-17" y="-30" width="34" height="60" rx="5"/><rect class="g-uno" x="-11" y="-21" width="22" height="34"/><circle class="g-tinta" cy="22" r="3"/>';
const LAP = '<rect class="g-cel" x="-52" y="-38" width="104" height="66" rx="4"/><rect class="g-noche" x="-45" y="-31" width="90" height="52"/><path class="g-cel" d="M-64 28H64L56 40H-56Z"/>';
const FLECHA = '<path class="g-flecha" d="M0 0V17L4 13.2 6.6 19.2 9.3 18 6.8 12.2H12.2Z"/>';
const dibujo = (contenido) => `<svg viewBox="0 0 280 120" aria-hidden="true">${contenido}</svg>`;
const en = (x, y, contenido, clase = '') => `<g transform="translate(${x} ${y})"><g class="${clase}">${contenido}</g></g>`;

const DEMOS = {
  mover: dibujo(en(62, 60, CEL, 'g-girar') + en(192, 56, LAP + `<g class="g-pasear">${FLECHA}</g>`)),
  clic: dibujo(
    en(66, 60, '<rect class="g-uno" x="-34" y="-34" width="68" height="68"/>', 'g-hundir')
    + en(140, 60, '<rect class="g-cel" x="-13" y="-34" width="26" height="68"/><path class="g-raya g-rodar" d="M-7 -22H7M-7 -11H7M-7 0H7M-7 11H7M-7 22H7"/>')
    + en(214, 60, '<rect class="g-dos" x="-34" y="-34" width="68" height="68"/>', 'g-hundir g-luego'),
  ),
  pantalla: dibujo(en(140, 60, '<rect class="g-cel" x="-84" y="-48" width="168" height="96" rx="8"/><rect class="g-noche" x="-72" y="-40" width="144" height="80"/><rect class="g-uno" x="-60" y="-30" width="54" height="34"/><rect class="g-dos" x="4" y="-30" width="54" height="34"/><path class="g-clara" d="M-60 16H58M-60 28H20"/>')
    + en(166, 48, '<circle class="g-onda" r="22"/><circle class="g-dedo" r="10"/>', 'g-tocar')),
  teclado: dibujo([...'ZARPA'].map((l, i) => `<g transform="translate(${36 + i * 52} 60)"><g class="g-tecla" style="animation-delay:${i * 0.16}s"><rect class="${i % 2 ? 'g-dos' : 'g-uno'}" x="-22" y="-24" width="44" height="48" rx="4"/><text y="10">${l}</text></g></g>`).join('')),
  atajos: dibujo([0, 1, 2, 3, 4, 5, 6].map((i) => `<rect class="${['g-uno', 'g-dos', 'g-tres'][i % 3]} g-barra" x="${30 + i * 32}" y="16" width="24" height="88" style="animation-delay:${-i * 0.23}s"/>`).join('')),
  vibra: dibujo(en(140, 60, CEL, 'g-vibrar') + '<path class="g-raya g-latir" d="M94 34Q82 60 94 86M76 24Q58 60 76 96M186 34Q198 60 186 86M204 24Q222 60 204 96"/>'),
  qr: dibujo(en(88, 60, '<rect class="g-cel" x="-42" y="-42" width="84" height="84"/><path class="g-tinta" d="M-32-32h24v24h-24zM8-32h24v24h-24zM-32 8h24v24h-24zM6 6h9v9h-9zM21 6h11v9h-11zM6 21h9v11h-9zM21 21h11v11h-11z"/><path class="g-laser" d="M-46 0H46"/>') + en(196, 60, CEL, 'g-asomar')),
  aviso: dibujo(en(140, 60, '<rect class="g-cel" x="-92" y="-46" width="184" height="92" rx="6"/><path class="g-dos" d="M-58-26-32 20H-84Z"/><path class="g-raya" d="M-58-10V4M-58 11V12"/><path class="g-raya" d="M-14-20H70M-14-4H46"/><rect class="g-uno g-hundir" x="-14" y="14" width="84" height="22"/>') + en(196, 86, FLECHA, 'g-llegar')),
  todo: dibujo(en(140, 56, LAP) + en(140, 52, '<path class="g-uno" d="M0-24 22-15V2C22 16 11 23 0 28-11 23-22 16-22 2V-15Z"/><path class="g-raya" d="M-9 1-2 9 11-7"/>', 'g-brincar')),
  reloj: dibujo('<rect class="g-noche" x="14" y="70" width="252" height="34"/><rect class="g-uno" x="26" y="78" width="18" height="18"/><rect class="g-dos" x="52" y="78" width="18" height="18"/><text class="g-hora" x="236" y="93">8:45</text>' + en(192, 86, '<rect class="g-uno" x="-12" y="-14" width="24" height="26"/><circle class="g-blanco" r="7" cy="-2"/><circle class="g-tinta" r="3" cx="1" cy="-2"/>', 'g-brincar')),
};

const caja = document.createElement('section');
caja.className = 'tour';
caja.hidden = true;
caja.setAttribute('role', 'dialog');
caja.setAttribute('aria-modal', 'true');
caja.setAttribute('aria-labelledby', 'tour-titulo');
caja.innerHTML = `
  <div class="tour-escena"></div>
  <div class="tour-desfile desfile"></div>
  <div class="tour-tarjeta" data-tinta>
    <div class="tour-paso" aria-live="polite"><div class="tour-demo"></div><h2 id="tour-titulo"></h2><p></p></div>
    <div class="tour-avance" role="img"></div>
    <div class="tour-pie"><button class="tour-saltar">Saltar</button><button class="tour-seguir" data-tinta><span></span></button></div>
  </div>`;
document.body.append(caja);
const uno = (s) => caja.querySelector(s);

let cerrar = null;

// pasos: [{ titulo, texto, demo, gesto, mira }]
export function abrirGuia(pasos, { alCambiar, alTerminar } = {}) {
  if (cerrar) return;
  const antes = document.activeElement;
  caja.hidden = false;
  document.body.classList.add('en-guia');
  let escena = null, conLogo = null;
  // El primer paso abre con el logo; el resto, con el protagonista.
  const montar = (logo) => {
    if (logo === conLogo) return;
    conLogo = logo;
    escena?.quitar();
    uno('.tour-escena').replaceChildren();
    escena = logo ? crearLogo(uno('.tour-escena')) : crearEscena(uno('.tour-escena'), { horizonte: 0.84 });
    caja.classList.toggle('con-logo', logo);
  };
  const desfile = crearDesfile(uno('.tour-desfile'), 5);
  uno('.tour-avance').innerHTML = pasos.map(() => '<i></i>').join('');
  let n = -1, reloj = 0;

  // El protagonista no se queda quieto: repite el gesto del paso y mira alrededor.
  const actuar = () => {
    const { gesto = 'saltar', mira } = pasos[n];
    if (conLogo) { escena.hacer('saltar'); return; }
    escena.hacer(gesto);
    if (gesto !== 'saltar') desfile.hacer('saltar');
    const angulo = Math.random() * Math.PI * 2;
    escena.hacer('mirar', mira ?? Math.cos(angulo) * 0.5, Math.sin(angulo) * 0.6);
  };
  const poner = (i) => {
    n = i;
    montar(!!pasos[i].logo);
    const { titulo, texto, demo } = pasos[i], paso = uno('.tour-paso');
    uno('.tour-demo').innerHTML = DEMOS[demo] ?? '';
    uno('.tour-demo').hidden = !DEMOS[demo];
    uno('h2').textContent = titulo;
    uno('p').textContent = texto;
    [...uno('.tour-avance').children].forEach((c, k) => c.classList.toggle('listo', k <= i));
    uno('.tour-avance').setAttribute('aria-label', `Paso ${i + 1} de ${pasos.length}`);
    uno('.tour-seguir span').textContent = i === pasos.length - 1 ? 'A jugar' : 'Siguiente';
    uno('.tour-saltar').hidden = i === pasos.length - 1;
    paso.classList.remove('entra');
    void paso.offsetWidth; // reinicia la animación de entrada
    paso.classList.add('entra');
    desfile.hacer('correr', i % 2 ? -1 : 1);
    clearInterval(reloj);
    reloj = setInterval(actuar, 2100);
    actuar();
    alCambiar?.(pasos[i]);
  };
  cerrar = () => {
    cerrar = null;
    clearInterval(reloj);
    escena.quitar();
    desfile.quitar();
    uno('.tour-escena').replaceChildren();
    uno('.tour-desfile').replaceChildren();
    caja.hidden = true;
    document.body.classList.remove('en-guia');
    antes?.focus?.({ preventScroll: true });
    alTerminar?.();
  };
  uno('.tour-seguir').onclick = () => (n < pasos.length - 1 ? poner(n + 1) : cerrar?.());
  uno('.tour-saltar').onclick = () => cerrar?.();
  caja.onkeydown = (e) => { if (e.key === 'Escape') cerrar?.(); };
  poner(0);
  uno('.tour-seguir').focus({ preventScroll: true });
}
