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
  { titulo: 'Todo listo', texto: 'No compartas el código QR: quien lo tenga y esté en tu WiFi puede manejar esta computadora.' },
];
function mostrarGuia() {
  abrirGuia(PASOS.filter((p) => !p.ventana || conVentana), { alTerminar: () => pedir('guia') });
}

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

const pedir = (ruta) => fetch(ruta, { method: 'POST', headers: { 'X-Panel': '1' } });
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
