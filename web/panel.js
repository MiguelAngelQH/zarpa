import { crearDesfile, entintar, ponerSkin } from './animacion.js';
import { abrirGuia } from './guia.js';

document.body.classList.toggle('con-marco', location.search === '?ventana');
ponerSkin('retro');
entintar();
const $ = (id) => document.getElementById(id);
const desfile = crearDesfile($('desfile'), 7);
let skin = 'retro';
let pidiendo = false;
let codigo = '';
let conVentana = false;
let guiaVista = false;

const PASOS = [
  { titulo: 'Tu celular manda', texto: 'Voy a convertir tu celular en el control de esta computadora. Sin cables y sin instalar nada en el celular.', logo: true },
  { titulo: 'Escanea el código', texto: 'Con el celular en el mismo WiFi, abre la cámara, apunta al código QR y toca el enlace.', demo: 'qr', gesto: 'girar' },
  { titulo: 'Chrome va a dudar', texto: 'Dirá que la conexión no es privada, porque el certificado lo creó tu propia computadora. Toca Configuración avanzada y luego Continuar.', demo: 'aviso', gesto: 'chocar' },
  { titulo: 'Muévelo', texto: 'Toca Empezar en el celular y gíralo. El cursor lo sigue, y el celular te enseña el resto.', demo: 'mover' },
  { titulo: 'Controla todo', texto: 'Este botón le da permiso de administrador, para manejar también el Administrador de tareas y los instaladores. Windows te preguntará primero.', demo: 'todo', gesto: 'girar' },
  { titulo: 'Siempre cerca', texto: 'Si cierras la ventana, sigo encendido junto al reloj. Para apagarme, haz clic derecho en mi ícono.', demo: 'reloj', ventana: true },
  { titulo: 'Todo listo', texto: 'Cada código QR sirve para un solo celular. En Dispositivos ves cuáles entraron y los sacas cuando quieras.' },
];
function mostrarGuia() {
  abrirGuia(PASOS.filter((p) => !p.ventana || conVentana), { alTerminar: () => pedir('guia') });
}

// ---------------------------------------------------------------- dispositivos

const cuando = (t) => {
  const f = new Date(t * 1000), hora = f.toLocaleTimeString('es', { hour: 'numeric', minute: '2-digit' });
  return f.toDateString() === new Date().toDateString() ? `Hoy a las ${hora}` : `El ${f.toLocaleDateString('es', { day: 'numeric', month: 'long' })}`;
};
let listado = '';
function listar(lista) {
  $('dispositivos-texto').textContent = lista.length ? `Dispositivos: ${lista.length}` : 'Dispositivos';
  $('sin-aparatos').hidden = lista.length > 0;
  $('quitar-todos').hidden = lista.length < 2;
  // Solo se rehace si algo cambió, para no quitarle el foco a un botón.
  const ahora = JSON.stringify(lista.map((a) => [a.id, a.nombre, a.conectado, a.conectado || cuando(a.visto)]));
  if (ahora === listado) return;
  listado = ahora;
  $('aparatos').replaceChildren(...lista.map((a) => {
    const fila = document.createElement('li'), datos = document.createElement('div');
    const nombre = document.createElement('strong'), visto = document.createElement('span'), quitar = document.createElement('button');
    nombre.textContent = a.nombre;
    visto.textContent = a.conectado ? 'Conectado ahora' : cuando(a.visto);
    quitar.textContent = 'Desconectar';
    quitar.className = 'aparato-quitar';
    quitar.setAttribute('aria-label', `Desconectar ${a.nombre}`);
    confirmar(quitar, () => ({ id: a.id }));
    fila.classList.toggle('activo', a.conectado);
    fila.innerHTML = '<svg class="aparato-cara" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 2h12v20H6z"/><circle cx="12" cy="10" r="3.4"/><path d="M10 18h4"/></svg>';
    datos.append(nombre, visto);
    fila.append(datos, quitar);
    return fila;
  }));
}
// El primer toque pregunta y el segundo desconecta.
function confirmar(boton, datos) {
  const texto = boton.textContent;
  let espera = 0;
  boton.addEventListener('click', async () => {
    if (!espera) {
      boton.textContent = '¿Seguro?';
      espera = setTimeout(() => { espera = 0; boton.textContent = texto; }, 4000);
      return;
    }
    clearTimeout(espera);
    espera = 0;
    boton.textContent = texto;
    boton.disabled = true;
    try { mostrar(await (await pedir('quitar', datos())).json()); } finally { boton.disabled = false; }
  });
}
confirmar($('quitar-todos'), () => ({ todos: true }));
$('ver-dispositivos').addEventListener('click', () => $('dispositivos').showModal());
$('cerrar-dispositivos').addEventListener('click', () => $('dispositivos').close());
$('dispositivos').addEventListener('click', (e) => { if (e.target === $('dispositivos')) $('dispositivos').close(); });

function mostrar(d) {
  conVentana = d.ventana;
  // Al desvincular un celular cambia la clave, y con ella el código.
  if (codigo && d.codigo !== codigo) $('qr').src = `qr.svg?${d.codigo}`;
  codigo = d.codigo;
  if (d.skin !== skin) ponerSkin((skin = d.skin)); // la misma que eligió el celular
  if (!d.guia && !guiaVista) mostrarGuia();
  guiaVista = true;
  desfile.hacer('festejar', d.conectados > 0);
  document.body.classList.toggle('conectado', d.conectados > 0);
  $('admin').setAttribute('aria-pressed', d.admin);
  if (!pidiendo) $('admin-texto').textContent = d.admin ? 'Control total activo' : 'Controlar todo';
  $('arranque').setAttribute('aria-pressed', d.arranque);
  $('arranque-texto').textContent = d.arranque ? 'Se inicia con Windows' : 'Iniciar con Windows';
  listar(d.dispositivos);
  const texto = d.conectados === 0 ? 'Esperando al celular'
    : d.conectados === 1 ? 'Celular conectado'
      : `${d.conectados} celulares conectados`;
  if ($('situacion-texto').textContent !== texto) $('situacion-texto').textContent = texto;
}

async function revisar() {
  try {
    mostrar(await (await fetch('estado')).json());
  } catch {
    document.body.classList.remove('conectado');
    $('situacion-texto').textContent = 'Zarpa está apagada';
  }
  setTimeout(revisar, 1500);
}
revisar();

const pedir = (ruta, datos) => fetch(ruta, { method: 'POST', headers: { 'X-Panel': '1' }, body: datos && JSON.stringify(datos) });
$('arranque').addEventListener('click', async () => mostrar(await (await pedir('arranque')).json()));
// Windows pregunta en la computadora; al aceptar, la app se reinicia con permisos.
$('admin').addEventListener('click', async () => {
  if (pidiendo || $('admin').getAttribute('aria-pressed') === 'true') return;
  pidiendo = true;
  $('admin-texto').textContent = 'Acepta el aviso de Windows';
  try {
    const { aceptado } = await (await pedir('admin')).json();
    $('admin-texto').textContent = aceptado ? 'Reiniciando' : 'No se dio el permiso';
  } catch { /* se está reiniciando */ }
  setTimeout(() => { pidiendo = false; }, 3000);
});
// La app de escritorio no usa el marco de Windows: esta barra hace su trabajo.
const marco = (accion, ...datos) => window.pywebview?.api?.[accion]?.(...datos);
for (const accion of ['minimizar', 'agrandar', 'cerrar']) {
  // Que apretar un botón no empiece a arrastrar la ventana.
  $(accion).addEventListener('mousedown', (e) => e.stopPropagation());
  $(accion).addEventListener('click', () => marco(accion));
}
$('marco').addEventListener('dblclick', (e) => { if (!e.target.closest('button')) marco('agrandar'); });
$('estirar').addEventListener('pointerdown', (e) => {
  const borde = $('estirar'), dx = innerWidth - e.clientX, dy = innerHeight - e.clientY;
  borde.setPointerCapture(e.pointerId);
  borde.onpointermove = (m) => marco('estirar', (m.clientX + dx) * devicePixelRatio, (m.clientY + dy) * devicePixelRatio);
  borde.onlostpointercapture = () => { borde.onpointermove = null; };
});

$('ver-guia').addEventListener('click', mostrarGuia);
$('apagar').addEventListener('click', () => pedir('apagar'));
