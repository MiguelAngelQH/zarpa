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
