import { crearDesfile, crearEscena, entintar, muestra, ponerSkin } from './animacion.js';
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

function leerClave() {
  const enlace = new URLSearchParams(location.hash.slice(1)).get('k');
  try {
    if (enlace) localStorage.setItem('clave', enlace);
    return enlace || localStorage.getItem('clave') || '';
  } catch {
    return enlace || '';
  }
}
let clave = leerClave();
addEventListener('hashchange', () => { clave = leerClave(); if (iniciado) conectar(); else pedirClave(); });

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
  ws.onopen = () => ws.send(JSON.stringify({ k: clave }));
  ws.onmessage = (e) => {
    ultimaSenal = performance.now();
    const d = JSON.parse(e.data);
    if (d.t === 'v') reaccionar(d.e);
    if (d.t === 'adios') olvidar('Celular desvinculado. Para volver a entrar, escanea el código QR de la laptop.');
    if (d.t !== 'hola') return;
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
      estado('Vuelve a escanear el código QR de la laptop');
      return;
    }
    if (cuerpo.classList.contains('conectado')) vibrar('desconecta');
    estado(intentos > 4 ? 'Revisa que la app siga abierta en la laptop' : 'Reconectando');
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

// Lo que pasa en la laptop se siente en la mano y lo actúan los monstruitos.
function reaccionar(suceso) {
  if (suceso === 'escribir') { if (verPantalla) abrirTeclado(); return; }
  vibrar(suceso);
  if (suceso === 'borde') heroe.hacer('chocar');
  else if (suceso === 'abre' || suceso === 'aviso') celebrar();
  else if (suceso === 'cierra' || suceso === 'minimiza') { heroe.hacer('chocar'); desfile.hacer('correr', -1); }
  else if (suceso === 'cambio' || suceso === 'maximiza' || suceso === 'restaura') desfile.hacer('saltar');
}
function celebrar() { heroe.hacer('saltar'); desfile.hacer('saltar'); }
