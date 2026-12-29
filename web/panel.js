import { crearDesfile, entintar, ponerSkin } from './animacion.js';

ponerSkin('retro');
entintar();
const $ = (id) => document.getElementById(id);
const desfile = crearDesfile($('desfile'), 7);
let skin = 'retro';
let pidiendo = false;
let codigo = '';

function mostrar(d) {
  // Al desvincular un celular cambia la clave, y con ella el código.
  if (codigo && d.codigo !== codigo) $('qr').src = `qr.svg?${d.codigo}`;
  codigo = d.codigo;
  if (d.skin !== skin) ponerSkin((skin = d.skin)); // la misma que eligió el celular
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
    $('situacion-texto').textContent = 'Apagado. Abre iniciar.bat para encenderlo.';
  }
  setTimeout(revisar, 1500);
}
revisar();

const pedir = (ruta) => fetch(ruta, { method: 'POST', headers: { 'X-Panel': '1' } });
$('arranque').addEventListener('click', async () => mostrar(await (await pedir('arranque')).json()));
// Windows pregunta en la laptop; al aceptar, la app se reinicia con permisos.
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
$('apagar').addEventListener('click', () => pedir('apagar'));
