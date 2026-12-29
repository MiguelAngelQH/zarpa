import { crearDesfile, crearEscena, entintar, muestra, ponerSkin } from './animacion.js';
import { abrirGuia } from './guia.js';
import { Movimiento } from './movimiento.js';
import { FUERZAS, vibrar as sentir } from './vibracion.js';

const $ = (id) => document.getElementById(id);
const todos = (s) => [...document.querySelectorAll(s)];
const cuerpo = document.body;
const marcar = (lista, si) => lista.forEach((b) => b.setAttribute('aria-pressed', si(b)));

// ---------------------------------------------------------------- ajustes

const ajustes = { sensibilidad: 28, calidad: 'rapida', fuerza: 'fuerte', modo: 'movimiento', tema: 'retro' };
try { Object.assign(ajustes, JSON.parse(localStorage.getItem('ajustes')) || {}); } catch { /* sin ajustes */ }
if (!(ajustes.fuerza in FUERZAS)) ajustes.fuerza = 'fuerte';
const guardar = () => { try { localStorage.setItem('ajustes', JSON.stringify(ajustes)); } catch { /* modo privado */ } };
const vibrar = (nombre) => sentir(nombre, ajustes.fuerza);

ponerSkin(ajustes.tema);
entintar();

// El código del QR sirve una vez: se cambia por una llave que es solo de este celular.
const leerCodigo = () => new URLSearchParams(location.hash.slice(1)).get('k') || '';
let codigo = leerCodigo();
let llave = '';
try { llave = localStorage.getItem('llave') || ''; localStorage.removeItem('clave'); } catch { /* modo privado */ }
addEventListener('hashchange', () => { codigo = leerCodigo(); if (iniciado) conectar(); else pedirClave(); });

// Con qué nombre aparece este celular en la computadora.
let apodo = /iPhone/.test(navigator.userAgent) ? 'iPhone' : /iPad/.test(navigator.userAgent) ? 'iPad' : /Android/.test(navigator.userAgent) ? 'Android' : 'Navegador';
navigator.userAgentData?.getHighEntropyValues?.(['model']).then((d) => { if (d.model) apodo = d.model; }).catch(() => {});

// ---------------------------------------------------------------- conexión

const direccion = (ruta) => `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/${ruta}`;
let canal = null;
let reintento = 0;
let intentos = 0;
let iniciado = false;
let ultimaSenal = 0;
let altoLaptop = 1080;
let pausado = false;
let verPantalla = false;

function estado(texto, listo = false) {
  $('estado').textContent = texto;
  cuerpo.classList.toggle('conectado', listo);
}

function conectar() {
  clearTimeout(reintento);
  if (canal) { canal.onclose = canal.onmessage = null; canal.close(); }
  ultimaSenal = performance.now();
  if (!cuerpo.classList.contains('conectado')) estado('Conectando');
  const ws = new WebSocket(direccion('control'));
  canal = ws;
  ws.onopen = () => ws.send(JSON.stringify({ d: llave, k: codigo, n: apodo }));
  ws.onmessage = (e) => {
    ultimaSenal = performance.now();
    const d = JSON.parse(e.data);
    if (d.t === 'v') reaccionar(d.e);
    if (d.t === 'llave') {
      llave = d.d;
      try { localStorage.setItem('llave', llave); } catch { /* modo privado: dura hasta cerrar la página */ }
    }
    if (d.t === 'adios') {
      olvidar(d.por === 'computadora'
        ? 'Desconectaron este celular desde la computadora. Para volver a entrar, escanea el código QR.'
        : 'Celular desvinculado. Para volver a entrar, escanea el código QR de la computadora.');
      return;
    }
    if (d.t !== 'hola') return;
    codigo = '';
    if (location.hash) history.replaceState(null, '', location.pathname);
    $('nombre').textContent = d.nombre;
    altoLaptop = d.alto || altoLaptop;
    if (!cuerpo.classList.contains('conectado')) vibrar('conecta');
    intentos = 0;
    estado('Conectada', true);
    enviar({ t: 's', s: ajustes.tema });
    if (verPantalla) abrirPantalla();
  };
  ws.onclose = (e) => {
    soltarTodo();
    if (e.code === 4001) {
      olvidar(llave
        ? 'Este celular ya no tiene permiso. Para volver a entrar, escanea el código QR de la computadora.'
        : 'Ese código QR venció o ya se usó. Escanea el que aparece ahora en la computadora.');
      return;
    }
    if (cuerpo.classList.contains('conectado')) vibrar('desconecta');
    estado(intentos > 4 ? 'Revisa que la app siga abierta en la computadora' : 'Reconectando');
    reintento = setTimeout(conectar, Math.min(250 * 1.6 ** intentos++, 3000));
  };
}

function enviar(datos) {
  if (canal?.readyState === WebSocket.OPEN) canal.send(JSON.stringify(datos));
}

// Guardián: si la conexión o el sensor se cuelgan sin avisar, los revive.
setInterval(() => {
  if (!iniciado || document.hidden) return;
  movimiento.revisar();
  if (canal?.readyState === WebSocket.CLOSED) return; // ya hay un reintento en marcha
  if (performance.now() - ultimaSenal > 3500) conectar();
  else enviar({ t: 'e' });
}, 1000);

// Lo que pasa en la computadora se siente en la mano y lo actúan los monstruitos.
function reaccionar(suceso) {
  if (suceso === 'escribir') { if (verPantalla) abrirTeclado(); return; }
  vibrar(suceso);
  if (suceso === 'borde') heroe.hacer('chocar');
  else if (suceso === 'abre' || suceso === 'aviso') celebrar();
  else if (suceso === 'cierra' || suceso === 'minimiza') { heroe.hacer('chocar'); desfile.hacer('correr', -1); }
  else if (suceso === 'cambio' || suceso === 'maximiza' || suceso === 'restaura') desfile.hacer('saltar');
}
function celebrar() { heroe.hacer('saltar'); desfile.hacer('saltar'); }

// ---------------------------------------------------------------- cursor

let pendX = 0, pendY = 0, ultimoEnvio = 0;

function empujar(dx, dy) {
  pendX += dx;
  pendY += dy;
  const ahora = performance.now();
  if (ahora - ultimoEnvio < 7) return;
  if (canal?.readyState !== WebSocket.OPEN) { pendX = pendY = 0; return; }
  if (canal.bufferedAmount > 1500 || Math.hypot(pendX, pendY) < 0.05) return;
  enviar({ t: 'm', x: +pendX.toFixed(2), y: +pendY.toFixed(2) });
  pendX = pendY = 0;
  ultimoEnvio = ahora;
}

// Al tocar un botón el celular siempre se sacude un poco. El cursor queda
// anclado hasta que haya un movimiento claro, así el clic cae donde apuntas y
// el arrastre sigue funcionando.
const ancla = { activa: false, x: 0, y: 0, vence: Infinity };
function anclar(vence = Infinity) { Object.assign(ancla, { activa: true, x: 0, y: 0, vence }); }

const botones = new Map(); // dedo -> botón presionado

// Mientras arrastras algo se siente el roce, un toque cada cierto tramo.
let roce = 0, ultimoRoce = 0;
function texturaDeArrastre(dx, dy) {
  if (!botones.size) { roce = 0; return; }
  roce += Math.hypot(dx, dy);
  const ahora = performance.now();
  if (roce > 90 && ahora - ultimoRoce > 70) { roce = 0; ultimoRoce = ahora; vibrar('arrastre'); }
}

let miraX = 0, miraY = 0;
let tocandoHasta = 0; // mientras tocas la pantalla en vivo, el giro no estorba

const movimiento = new Movimiento((gx, gy) => {
  if (ajustes.modo !== 'movimiento' || pausado || performance.now() < tocandoHasta) return;
  const dx = gx * ajustes.sensibilidad, dy = gy * ajustes.sensibilidad;
  miraX += dx * 0.35;
  miraY += dy * 0.35;
  if (ancla.activa) {
    ancla.x += dx;
    ancla.y += dy;
    if (performance.now() < ancla.vence && Math.hypot(ancla.x, ancla.y) < 16) return;
    ancla.activa = false;
  }
  empujar(dx, dy);
  texturaDeArrastre(dx, dy);
});

const heroe = crearEscena($('escena'));
const desfile = crearDesfile($('desfile'), 4);
let heroeQuieto = false;
function animarHeroe() {
  miraX *= 0.88;
  miraY *= 0.88;
  const d = Math.hypot(miraX, miraY);
  if (d > 0.1 || !heroeQuieto) {
    const f = 1 / Math.max(d, 62);
    heroe.hacer('mirar', miraX * f, miraY * f);
    heroeQuieto = d <= 0.1;
  }
  requestAnimationFrame(animarHeroe);
}

// ---------------------------------------------------------------- botones del mouse

function presionar(el, boton, id) {
  if ([...botones.values()].includes(boton)) return;
  botones.set(id, boton);
  el.classList.add('presionado');
  anclar();
  enviar({ t: 'b', b: boton, d: 1 });
  vibrar(boton === 'l' ? 'izquierdo' : 'derecho');
  heroe.hacer(boton === 'l' ? 'saltar' : 'girar');
  desfile.hacer('saltar');
}
function soltar(el, id) {
  const boton = botones.get(id);
  if (!boton) return;
  botones.delete(id);
  el.classList.remove('presionado');
  anclar(performance.now() + 350);
  vibrar('soltar');
  enviar({ t: 'b', b: boton, d: 0 });
}
function soltarTodo() {
  botones.clear();
  ancla.activa = false;
  todos('.presionado').forEach((e) => e.classList.remove('presionado'));
}
for (const el of todos('[data-boton]')) {
  el.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    el.setPointerCapture(e.pointerId);
    presionar(el, el.dataset.boton, e.pointerId);
  });
  for (const fin of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(fin, (e) => soltar(el, e.pointerId));
}
addEventListener('contextmenu', (e) => e.preventDefault());

// ---------------------------------------------------------------- desplazar

const giroRueda = { resto: 0, muesca: 0, vel: 0, t: 0, inercia: 0 };
function rodar(cantidad) {
  giroRueda.resto += cantidad;
  const entero = Math.trunc(giroRueda.resto / 12) * 12;
  if (!entero) return;
  enviar({ t: 'w', d: entero });
  giroRueda.resto -= entero;
  giroRueda.muesca += Math.abs(entero);
  if (giroRueda.muesca >= 120) { giroRueda.muesca %= 120; vibrar('rueda'); }
}
function arrastrarRueda(cantidad) {
  const ahora = performance.now(), dt = Math.max(ahora - giroRueda.t, 4);
  giroRueda.vel = giroRueda.vel * 0.6 + (cantidad / dt) * 0.4;
  giroRueda.t = ahora;
  rodar(cantidad);
}
function frenarRueda() { cancelAnimationFrame(giroRueda.inercia); giroRueda.vel = giroRueda.resto = 0; }
// Al soltar con impulso la página sigue deslizándose, como en el celular.
function lanzarRueda() {
  if (performance.now() - giroRueda.t > 60) giroRueda.vel = 0;
  let previo = performance.now();
  const seguir = (t) => {
    const dt = Math.min(Math.max(t - previo, 0), 40);
    previo = t;
    giroRueda.vel *= 0.996 ** dt;
    if (Math.abs(giroRueda.vel) < 0.06) return;
    rodar(giroRueda.vel * dt);
    giroRueda.inercia = requestAnimationFrame(seguir);
  };
  giroRueda.inercia = requestAnimationFrame(seguir);
}
{
  const rueda = $('rueda');
  let y = null, giro = 0;
  rueda.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    rueda.setPointerCapture(e.pointerId);
    frenarRueda();
    y = e.clientY;
  });
  rueda.addEventListener('pointermove', (e) => {
    if (y === null) return;
    const d = e.clientY - y;
    y = e.clientY;
    rueda.style.setProperty('--giro', `${(giro += d)}px`);
    arrastrarRueda(-d * 5);
    if (Math.abs(d) > 3) desfile.hacer('correr', d > 0 ? 1 : -1);
  });
  for (const fin of ['pointerup', 'pointercancel']) rueda.addEventListener(fin, () => { if (y !== null) lanzarRueda(); y = null; });
}

// ---------------------------------------------------------------- visor

function pintarModo() {
  const tactil = ajustes.modo === 'tactil', quieto = pausado || tactil;
  cuerpo.classList.toggle('tactil', tactil);
  cuerpo.classList.toggle('moviendo', !quieto);
  marcar(todos('[data-modo]'), (b) => b.dataset.modo === ajustes.modo);
  $('mover').setAttribute('aria-pressed', !quieto);
  heroe.hacer('dormir', pausado && !tactil);
  $('pausa').textContent = tactil
    ? 'Un dedo mueve, dos desplazan. Dos toques juntos: clic derecho.'
    : pausado ? 'En pausa. Toca aquí para seguir.' : 'Mueve el celular. Toca aquí para pausar.';
}
function pausar(si) { pausado = si; pintarModo(); }
function cambiarModo(modo) {
  ajustes.modo = modo;
  guardar();
  pausar(false);
}
for (const b of todos('[data-modo]')) b.addEventListener('click', () => cambiarModo(b.dataset.modo));
$('pausa').addEventListener('click', () => {
  if (ajustes.modo === 'tactil') return;
  pausar(!pausado);
  vibrar('toque');
});

// En modo táctil el visor es el panel de una computadora. En modo movimiento, tocarlo
// solo hace saltar al monstruito: así no se pausa sin querer al agarrar el celular.
{
  const visor = $('escena'), dedos = new Map();
  let inicio = 0, recorrido = 0, maximo = 0;
  visor.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    visor.setPointerCapture(e.pointerId);
    if (!dedos.size) { inicio = performance.now(); recorrido = maximo = 0; frenarRueda(); }
    dedos.set(e.pointerId, [e.clientX, e.clientY]);
    maximo = Math.max(maximo, dedos.size);
  });
  visor.addEventListener('pointermove', (e) => {
    const p = dedos.get(e.pointerId);
    if (!p) return;
    const dx = e.clientX - p[0], dy = e.clientY - p[1];
    p[0] = e.clientX;
    p[1] = e.clientY;
    recorrido += Math.hypot(dx, dy);
    if (ajustes.modo !== 'tactil' || recorrido < 5) return;
    if (dedos.size > 1) { arrastrarRueda((dy / dedos.size) * 4); return; }
    if (maximo > 1) return;
    const k = (ajustes.sensibilidad / 28) * (1.3 + Math.min(Math.hypot(dx, dy) / 12, 1.4));
    empujar(dx * k, dy * k);
    texturaDeArrastre(dx * k, dy * k);
    miraX += dx * 1.4;
    miraY += dy * 1.4;
  });
  const fin = (e) => {
    if (!dedos.delete(e.pointerId) || dedos.size) return;
    if (maximo > 1 && recorrido > 14 && ajustes.modo === 'tactil') { lanzarRueda(); return; }
    if (e.type !== 'pointerup' || recorrido > 14 || performance.now() - inicio > 350) return;
    if (ajustes.modo !== 'tactil') { vibrar('toque'); if (!pausado) heroe.hacer('saltar'); return; }
    const b = maximo > 1 ? 'r' : 'l';
    vibrar(b === 'l' ? 'izquierdo' : 'derecho');
    enviar({ t: 'b', b, d: 1 });
    enviar({ t: 'b', b, d: 0 });
    if (b === 'l') celebrar(); else heroe.hacer('girar');
  };
  visor.addEventListener('pointerup', fin);
  visor.addEventListener('pointercancel', fin);
}

// ---------------------------------------------------------------- pantalla de la computadora

const lienzo = $('lienzo');
const pincel = lienzo.getContext('2d');
const flecha = new Path2D('M0 0 L0 17 L4 13.2 L6.6 19.2 L9.3 18 L6.8 12.2 L12.2 12.2 Z');
let video = null;
let cuadro = null;
let cursor = [0.5, 0.5];
let centro = [0.5, 0.5]; // punto de la computadora que queda al medio al acercar
let zoom = 1;
let lugar = { x: 0, y: 0, w: 1, h: 1 }; // dónde quedó la imagen, en px del celular
let onda = null;
let pedido = 0;
const limitar = (v, a = 0, b = 1) => Math.min(Math.max(v, a), b);

function dibujar() { if (!pedido) pedido = requestAnimationFrame(pintarPantalla); }

function pintarPantalla(t) {
  pedido = 0;
  if (!cuadro) return;
  const dpr = Math.min(devicePixelRatio || 1, 2), W = lienzo.clientWidth, H = lienzo.clientHeight;
  if (!W || !H) return;
  if (lienzo.width !== Math.round(W * dpr) || lienzo.height !== Math.round(H * dpr)) { lienzo.width = Math.round(W * dpr); lienzo.height = Math.round(H * dpr); }
  const escala = Math.min(W / cuadro.width, H / cuadro.height) * zoom, w = cuadro.width * escala, h = cuadro.height * escala;
  const lado = (total, largo, c) => (largo <= total ? (total - largo) / 2 : limitar(total / 2 - c * largo, total - largo, 0));
  lugar = { x: lado(W, w, centro[0]), y: lado(H, h, centro[1]), w, h };
  pincel.setTransform(dpr, 0, 0, dpr, 0, 0);
  pincel.clearRect(0, 0, W, H);
  pincel.imageSmoothingQuality = 'medium';
  pincel.drawImage(cuadro, lugar.x, lugar.y, w, h);
  if (onda) { // marca de dónde tocaste
    const v = (t - onda.t) / 320;
    if (v < 1) {
      pincel.beginPath();
      pincel.arc(lugar.x + onda.x * w, lugar.y + onda.y * h, 6 + Math.max(v, 0) * 24, 0, 7);
      pincel.lineWidth = 5 * (1 - v) + 1;
      pincel.strokeStyle = onda.color;
      pincel.stroke();
      dibujar();
    } else onda = null;
  }
  pincel.save();
  pincel.translate(lugar.x + cursor[0] * w, lugar.y + cursor[1] * h);
  pincel.lineJoin = 'round';
  pincel.lineWidth = 2.4;
  pincel.strokeStyle = '#111111';
  pincel.fillStyle = '#ffffff';
  pincel.stroke(flecha);
  pincel.fill(flecha);
  pincel.restore();
}

// Si Android borra el lienzo o la imagen por falta de memoria, se rehacen con el
// último cuadro recibido. La computadora no manda otro mientras nada cambie.
let ultimaImagen = null;
async function rehacerImagen() {
  const imagen = ultimaImagen;
  if (!imagen) return;
  try {
    const nuevo = await createImageBitmap(imagen);
    if (imagen !== ultimaImagen) { nuevo.close(); return; }
    cuadro?.close();
    cuadro = nuevo;
    dibujar();
  } catch { /* llegará otro cuadro */ }
}
lienzo.addEventListener('contextrestored', rehacerImagen);

function abrirPantalla() {
  cerrarPantalla();
  const ws = new WebSocket(direccion('pantalla'));
  ws.binaryType = 'arraybuffer';
  video = ws;
  let recibidos = 0, puesto = 0;
  ws.onopen = () => { ws.send(JSON.stringify({ d: llave })); ws.send(ajustes.calidad); };
  ws.onmessage = async (e) => {
    const vista = new DataView(e.data);
    cursor = [vista.getFloat32(0, true), vista.getFloat32(4, true)];
    if (performance.now() > tocandoHasta) centro = cursor;
    if (e.data.byteLength > 8) {
      const orden = ++recibidos;
      try {
        const imagen = new Blob([new Uint8Array(e.data, 8)], { type: 'image/jpeg' });
        const nuevo = await createImageBitmap(imagen);
        if (orden < puesto || video !== ws) { nuevo.close(); return; }
        puesto = orden;
        ultimaImagen = imagen;
        cuadro?.close();
        cuadro = nuevo;
        lienzo.parentElement.style.setProperty('--proporcion', nuevo.width / nuevo.height);
        cuerpo.classList.add('con-imagen');
      } finally {
        if (ws.readyState === WebSocket.OPEN) ws.send('ok');
      }
    }
    dibujar();
  };
  ws.onclose = (e) => {
    if (video !== ws) return;
    video = null;
    if (e.code === 4002) {
      if (verPantalla) $('pantalla').click();
      avisar('Ya hay 4 celulares viendo la pantalla. Cuando uno la cierre podrás verla tú.');
      return;
    }
    if (verPantalla && canal?.readyState === WebSocket.OPEN) setTimeout(() => { if (verPantalla && !video) abrirPantalla(); }, 1000);
  };
}
function cerrarPantalla() {
  const ws = video;
  video = null;
  ws?.close();
}

$('pantalla').addEventListener('click', () => {
  verPantalla = !verPantalla;
  cuerpo.classList.toggle('viendo', verPantalla);
  $('pantalla').setAttribute('aria-pressed', verPantalla);
  if (verPantalla) abrirPantalla();
  else { cerrarPantalla(); ampliar(false); cuerpo.classList.remove('con-imagen'); }
});

function acercar(valor, c = cursor) {
  zoom = limitar(valor, 1, 5);
  centro = c;
  $('zoom-texto').textContent = `${zoom < 1.05 ? 1 : +zoom.toFixed(1)}x`;
  dibujar();
}
$('zoom').addEventListener('click', () => acercar(zoom < 1.5 ? 2 : zoom < 2.5 ? 3 : 1));

// Tocar la pantalla en vivo como si fuera táctil:
//   un toque: clic            mantener: clic derecho      mantener y mover: arrastrar
//   deslizar: desplazar       dos dedos: acercar y mover la vista
{
  const dedos = new Map();
  let modo = '', inicio = null, reloj = 0, pinza = null;
  const aLaptop = (x, y) => {
    const r = lienzo.getBoundingClientRect();
    return { x: +limitar((x - r.left - lugar.x) / lugar.w).toFixed(4), y: +limitar((y - r.top - lugar.y) / lugar.h).toFixed(4) };
  };
  const marca = (p, color) => { onda = { ...p, color, t: performance.now() }; dibujar(); };
  const medirPinza = () => {
    const [a, b] = [...dedos.values()];
    return { d: Math.hypot(a[0] - b[0], a[1] - b[1]) || 1, x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2 };
  };
  const retener = () => { tocandoHasta = performance.now() + 1500; };

  lienzo.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    if (!cuadro) return;
    lienzo.setPointerCapture(e.pointerId);
    retener();
    dedos.set(e.pointerId, [e.clientX, e.clientY]);
    clearTimeout(reloj);
    if (dedos.size === 1) {
      frenarRueda();
      modo = 'toque';
      inicio = { cx: e.clientX, cy: e.clientY, p: aLaptop(e.clientX, e.clientY) };
      reloj = setTimeout(() => {
        modo = 'largo';
        vibrar('derecho');
        marca(inicio.p, '#ff6b1a');
      }, 420);
    } else if (dedos.size === 2 && modo !== 'arrastre') {
      modo = 'pinza';
      pinza = { ...medirPinza(), zoom, centro: [(lienzo.clientWidth / 2 - lugar.x) / lugar.w, (lienzo.clientHeight / 2 - lugar.y) / lugar.h] };
    }
  });
  lienzo.addEventListener('pointermove', (e) => {
    const p = dedos.get(e.pointerId);
    if (!p) return;
    const dy = e.clientY - p[1];
    p[0] = e.clientX;
    p[1] = e.clientY;
    retener();
    const lejos = Math.hypot(e.clientX - inicio.cx, e.clientY - inicio.cy);
    if (modo === 'toque' && lejos > 9) {
      clearTimeout(reloj);
      modo = 'desliza';
      enviar({ t: 'i', ...inicio.p });
    } else if (modo === 'largo' && lejos > 9) {
      modo = 'arrastre';
      enviar({ t: 'i', ...inicio.p });
      enviar({ t: 'b', b: 'l', d: 1 });
      botones.set('pantalla', 'l');
      vibrar('izquierdo');
    }
    // La página de la computadora queda pegada al dedo.
    if (modo === 'desliza') arrastrarRueda((dy / lugar.h) * altoLaptop * 1.2);
    else if (modo === 'arrastre') {
      enviar({ t: 'i', s: 1, ...aLaptop(e.clientX, e.clientY) });
      texturaDeArrastre(0, Math.abs(dy) * 2);
    } else if (modo === 'pinza' && dedos.size === 2) {
      const m = medirPinza(), z = limitar((pinza.zoom * m.d) / pinza.d, 1, 5), f = z / zoom;
      acercar(z, [
        limitar(pinza.centro[0] - (m.x - pinza.x) / (lugar.w * f)),
        limitar(pinza.centro[1] - (m.y - pinza.y) / (lugar.h * f)),
      ]);
    }
  });
  const fin = (e) => {
    if (!dedos.delete(e.pointerId)) return;
    clearTimeout(reloj);
    retener();
    const bien = e.type === 'pointerup';
    if (modo === 'toque' && bien) {
      enviar({ t: 'q', b: 'l', ...inicio.p });
      vibrar('izquierdo');
      marca(inicio.p, '#a8e000');
      celebrar();
    } else if (modo === 'largo' && bien) enviar({ t: 'q', b: 'r', ...inicio.p });
    else if (modo === 'desliza') lanzarRueda();
    if (modo === 'arrastre') {
      enviar({ t: 'i', ...aLaptop(e.clientX, e.clientY) });
      enviar({ t: 'b', b: 'l', d: 0 });
      botones.delete('pantalla');
      vibrar('soltar');
    }
    modo = dedos.size ? 'espera' : '';
  };
  lienzo.addEventListener('pointerup', fin);
  lienzo.addEventListener('pointercancel', fin);
}

let pausaPrevia = false;
async function ampliar(si) {
  if (si === cuerpo.classList.contains('ampliado')) return;
  cuerpo.classList.toggle('ampliado', si);
  $('ampliar').setAttribute('aria-pressed', si);
  // En grande se usa con los dedos; el botón de mover vuelve a activar el giro.
  if (si) pausaPrevia = pausado;
  pausar(si ? true : pausaPrevia);
  try {
    if (si) {
      if (!document.fullscreenElement) await document.documentElement.requestFullscreen?.();
      await screen.orientation?.lock?.('landscape');
    } else screen.orientation?.unlock?.();
  } catch { /* si no se puede girar por código, se gira a mano */ }
}
$('ampliar').addEventListener('click', () => ampliar(!cuerpo.classList.contains('ampliado')));
$('mover').addEventListener('click', () => {
  vibrar('toque');
  if (ajustes.modo === 'tactil') cambiarModo('movimiento');
  else pausar(!pausado);
});
new ResizeObserver(dibujar).observe(lienzo);

// ---------------------------------------------------------------- teclado

// El campo guarda unos caracteres invisibles para que la tecla de borrar del
// celular siempre tenga algo que borrar y avise.
const RELLENO = '\u200b'.repeat(8);
const campo = $('campo');
const mods = new Set();
let antes = RELLENO;

function limpiarCampo() {
  campo.value = antes = RELLENO;
  campo.setSelectionRange(RELLENO.length, RELLENO.length);
  cuerpo.classList.remove('escrito');
}
function abrirTeclado() {
  cuerpo.classList.add('escribiendo');
  if (navigator.virtualKeyboard) navigator.virtualKeyboard.overlaysContent = true;
  limpiarCampo();
  campo.focus({ preventScroll: true });
  medirTeclado();
}
function cerrarTeclado() {
  cuerpo.classList.remove('escribiendo');
  campo.blur();
  soltarMods();
  medirTeclado();
}
let altoTeclado = 0;
function medirTeclado() {
  const v = window.visualViewport;
  const nuevo = Math.round(navigator.virtualKeyboard?.boundingRect.height || (v ? Math.max(innerHeight - v.height - v.offsetTop, 0) : 0));
  document.documentElement.style.setProperty('--teclado', `${cuerpo.classList.contains('escribiendo') ? nuevo : 0}px`);
  // Si el teclado se cerró con el botón atrás, se cierra también la barra.
  if (altoTeclado > 80 && nuevo < 40 && cuerpo.classList.contains('escribiendo')) { altoTeclado = 0; cerrarTeclado(); return; }
  altoTeclado = nuevo;
}
navigator.virtualKeyboard?.addEventListener('geometrychange', medirTeclado);
window.visualViewport?.addEventListener('resize', medirTeclado);

function soltarMods() { mods.clear(); marcar(todos('[data-mod]'), () => false); }
function pulsar(tecla) {
  enviar({ t: 'k', k: tecla, m: [...mods] });
  if (mods.size) soltarMods();
}

campo.addEventListener('input', (e) => {
  const ahora = campo.value;
  let i = 0;
  while (i < ahora.length && i < antes.length && ahora[i] === antes[i]) i++;
  const borrar = [...antes.slice(i)].length, texto = ahora.slice(i).replaceAll('\u200b', '');
  antes = ahora;
  if (mods.size && /^[a-z0-9]$/i.test(texto)) { // Ctrl + letra, Win + letra...
    pulsar(texto.toLowerCase());
    limpiarCampo();
    return;
  }
  if (borrar || texto) enviar({ t: 'x', b: borrar, s: texto });
  cuerpo.classList.toggle('escrito', ahora.replaceAll('\u200b', '') !== '');
  if (texto.includes('\n') || (!e.isComposing && (ahora.length < RELLENO.length || ahora.length > 400))) limpiarCampo();
});
// Mover el punto de escritura dentro del campo desordenaría el texto.
campo.addEventListener('pointerup', () => { const n = campo.value.length; campo.setSelectionRange(n, n); });

for (const b of todos('[data-teclado]')) b.addEventListener('click', () => {
  vibrar('toque');
  if (cuerpo.classList.contains('escribiendo')) cerrarTeclado(); else abrirTeclado();
});
$('listo').addEventListener('click', cerrarTeclado);
$('escritura').addEventListener('mousedown', (e) => { if (e.target !== campo) e.preventDefault(); }); // no perder el foco
for (const b of todos('[data-mod]')) b.addEventListener('click', () => {
  const m = b.dataset.mod;
  if (!mods.delete(m)) mods.add(m);
  b.setAttribute('aria-pressed', mods.has(m));
  vibrar('toque');
});

// Botones que repiten mientras se mantienen apretados (flechas, volumen...).
function alPulsar(b, accion, repite) {
  let espera = 0, repeticion = 0;
  const parar = () => { clearTimeout(espera); clearInterval(repeticion); };
  b.addEventListener('click', (e) => { if (e.detail === 0 || !repite) hacer(); });
  const hacer = () => { vibrar('toque'); accion(); };
  if (!repite) return;
  b.addEventListener('pointerdown', () => { hacer(); espera = setTimeout(() => { repeticion = setInterval(hacer, 90); }, 380); });
  for (const fin of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(fin, parar);
}
for (const b of todos('[data-tecla]')) alPulsar(b, () => pulsar(b.dataset.tecla), false);

// ---------------------------------------------------------------- atajos

for (const b of todos('[data-atajo]')) {
  const partes = b.dataset.atajo.split('+'), tecla = partes.pop();
  alPulsar(b, () => (tecla === 'centrar' ? enviar({ t: 'c' }) : enviar({ t: 'k', k: tecla, m: partes })), tecla.startsWith('vol'));
}
for (const b of todos('[data-atajos]')) b.addEventListener('click', () => { vibrar('toque'); $('atajos').showModal(); });

// ---------------------------------------------------------------- hojas y ajustes

$('ajustes').addEventListener('click', () => $('hoja').showModal());
for (const hoja of todos('dialog')) {
  hoja.addEventListener('click', (e) => { if (e.target === hoja) hoja.close(); });
  hoja.querySelector('[data-cerrar]').addEventListener('click', () => hoja.close());
}
$('sensibilidad').value = ajustes.sensibilidad;
$('sensibilidad').addEventListener('input', (e) => { ajustes.sensibilidad = +e.target.value; guardar(); });
for (const b of todos('[data-fuerza]')) b.addEventListener('click', () => {
  ajustes.fuerza = b.dataset.fuerza;
  guardar();
  vibrar('abre');
  marcar(todos('[data-fuerza]'), (x) => x === b);
});
marcar(todos('[data-fuerza]'), (b) => b.dataset.fuerza === ajustes.fuerza);
$('nitida').checked = ajustes.calidad === 'nitida';
$('nitida').addEventListener('change', (e) => {
  ajustes.calidad = e.target.checked ? 'nitida' : 'rapida';
  guardar();
  if (video?.readyState === WebSocket.OPEN) video.send(ajustes.calidad);
});

// Desconectar: la computadora anula la llave de este celular y él la olvida.
let yendose = false;
function olvidar(texto) {
  if (yendose) return; // vale el primer motivo
  yendose = true;
  try { localStorage.removeItem('llave'); sessionStorage.setItem('despedida', texto); } catch { /* modo privado */ }
  history.replaceState(null, '', location.pathname);
  location.reload();
}
let seguro = 0;
$('desconectar').addEventListener('click', () => {
  vibrar('toque');
  if (!seguro) {
    $('desconectar-texto').textContent = 'Toca otra vez para confirmar';
    seguro = setTimeout(() => { seguro = 0; $('desconectar-texto').textContent = 'Desconectar'; }, 4000);
    return;
  }
  clearTimeout(seguro);
  $('desconectar-texto').textContent = 'Desconectando';
  enviar({ t: 'z' });
  // Sin respuesta de la computadora solo se puede olvidar la clave aquí.
  setTimeout(() => olvidar('Este celular se desvinculó, pero la computadora no respondió. Sácalo también desde Dispositivos en la computadora.'), 2500);
});

// Selector de skin: aparece al abrir la app y también en Ajustes.
const SKINS = [['retro', 'Retro'], ['monstruos', 'Monstruos']];
const marcarSkin = () => marcar(todos('[data-skin]'), (b) => b.dataset.skin === document.documentElement.dataset.tema);
const muestras = SKINS.map(([id]) => muestra(id));
for (const grupo of todos('[data-skins]')) {
  SKINS.forEach(([id, nombre], i) => {
    const b = document.createElement('button'), img = new Image();
    b.dataset.skin = id;
    img.src = muestras[i];
    img.alt = '';
    b.append(img, nombre);
    b.addEventListener('click', () => {
      ajustes.tema = id;
      guardar();
      ponerSkin(id);
      marcarSkin();
      vibrar('toque');
      enviar({ t: 's', s: id });
    });
    grupo.append(b);
  });
}
marcarSkin();

// ---------------------------------------------------------------- bienvenida

const PASOS = [
  { titulo: 'Hola, soy tu mouse', texto: 'Desde ahora este celular maneja tu computadora. Te muestro todo en menos de un minuto.', logo: true },
  { titulo: 'Gira y apunta', texto: 'Usa el celular como un control remoto: lo giras y el cursor lo sigue. Toca el texto bajo el dibujo para pausarlo.', demo: 'mover', gesto: 'girar' },
  { titulo: 'Haz clic', texto: 'Abajo tienes el clic izquierdo, el derecho y la rueda al medio. Mantén el izquierdo y mueve el celular para arrastrar.', demo: 'clic', gesto: 'chocar' },
  { titulo: 'Toca tu pantalla', texto: 'El botón del monitor muestra tu computadora en vivo. Un toque es clic, mantener es clic derecho, deslizar baja la página y dos dedos acercan.', demo: 'pantalla', gesto: 'saltar' },
  { titulo: 'Escribe desde aquí', texto: 'El botón del teclado escribe en la computadora, con tildes y todo. También tiene Ctrl, Alt, Win y las flechas.', demo: 'teclado', gesto: 'girar' },
  { titulo: 'Música y atajos', texto: 'En el botón del rayo están el volumen, la música, copiar y pegar, cambiar de ventana y pasar diapositivas.', demo: 'atajos', gesto: 'saltar' },
  { titulo: 'Siente todo', texto: 'El celular vibra distinto con cada clic, ventana o aviso de tu computadora. La fuerza se cambia en Ajustes.', demo: 'vibra', gesto: 'chocar', vibra: 'aviso' },
  { titulo: 'Es todo tuyo', texto: 'En Ajustes puedes cambiar la skin y la velocidad, desconectar el celular o repetir esta guía.', gesto: 'saltar', vibra: 'conecta' },
];
function mostrarGuia() {
  const antes = pausado;
  pausar(true); // que el cursor no se mueva mientras lees
  abrirGuia(PASOS, {
    alCambiar: (paso) => vibrar(paso.vibra ?? 'toque'),
    alTerminar: () => {
      pausar(antes);
      try { localStorage.setItem('guia', 'vista'); } catch { /* modo privado */ }
    },
  });
}
$('ver-guia').addEventListener('click', () => { $('hoja').close(); mostrarGuia(); });
function primeraVez() {
  try { return !localStorage.getItem('guia'); } catch { return false; }
}

// ---------------------------------------------------------------- inicio

async function mantenerEncendida() {
  try { await navigator.wakeLock?.request('screen'); } catch { /* batería baja */ }
}

// Al volver a la app todo se rehace: Android pudo haber cortado lo que fuera.
function volver() {
  if (!iniciado || document.hidden) return;
  mantenerEncendida();
  movimiento.revisar();
  if (canal?.readyState !== WebSocket.OPEN || performance.now() - ultimaSenal > 2500) { intentos = 0; conectar(); }
  else if (verPantalla && !video) abrirPantalla();
}
document.addEventListener('visibilitychange', () => {
  if (iniciado && document.hidden) cerrarPantalla();
  volver();
});
for (const suceso of ['pageshow', 'focus', 'online']) addEventListener(suceso, volver);

let tiempoAviso = 0;
function avisar(texto) {
  $('aviso').lastChild.textContent = texto;
  $('aviso').classList.add('visible');
  clearTimeout(tiempoAviso);
  tiempoAviso = setTimeout(() => $('aviso').classList.remove('visible'), 6000);
}

const marcha = crearEscena($('marcha'), { corre: true, horizonte: 0.82 });
$('empezar').addEventListener('click', async () => {
  if (iniciado) return;
  iniciado = true;
  const permiso = Movimiento.permiso(); // primero: necesita el toque recién hecho
  document.documentElement.requestFullscreen?.().catch(() => {});
  const permitido = await permiso;
  cuerpo.classList.remove('inicio');
  marcha.quitar();
  $('bienvenida').remove();
  mantenerEncendida();
  conectar();
  animarHeroe();
  pintarModo();
  if (primeraVez()) mostrarGuia();
  if (!permitido || !(await movimiento.iniciar())) {
    if (ajustes.modo === 'movimiento') cambiarModo('tactil');
    avisar(permitido
      ? 'Este celular no entrega datos de giro. Quedó activado el modo táctil.'
      : 'No diste permiso de movimiento. Quedó activado el modo táctil.');
  }
});

const introInicial = $('intro').textContent;
function pedirClave() {
  $('empezar').disabled = !(codigo || llave);
  let despedida = '';
  try { despedida = sessionStorage.getItem('despedida') || ''; sessionStorage.removeItem('despedida'); } catch { /* modo privado */ }
  $('intro').textContent = codigo || llave ? introInicial : despedida || 'Falta el código. Escanea el código QR que aparece en la computadora.';
}
pedirClave();
pintarModo();
