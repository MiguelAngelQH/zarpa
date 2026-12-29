<p align="center">
  <img src="docs/logo-retro.gif" width="720" alt="Zarpa: cinco monstruitos saltan sobre las letras del nombre">
</p>

<h1 align="center">Zarpa</h1>

<p align="center">
  Mueve el celular en el aire y el cursor de tu computadora lo sigue.<br>
  Clics, teclado, pantalla en vivo y vibración, todo por WiFi y sin instalar nada en el celular.
</p>

<p align="center">
  <a href="https://github.com/MiguelAngelQH/zarpa/releases/latest/download/Zarpa-Instalador.exe"><b>Descargar para Windows</b></a>
  &nbsp;·&nbsp; <a href="#cómo-se-usa">Cómo se usa</a>
  &nbsp;·&nbsp; <a href="#seguridad">Seguridad</a>
</p>

<p align="center">
  <img src="docs/celular-monstruos.png" width="840" alt="Zarpa en el celular con la skin Monstruos: control, pantalla en vivo y atajos">
</p>

## Qué hace

- **Apunta como con un control remoto.** Giras el celular y el cursor se mueve, fluido y sin cables.
- **Muestra tu computadora en vivo.** Tócala en el celular: un toque es clic, mantener es clic derecho, deslizar desplaza y dos dedos acercan.
- **Escribe desde el celular.** Teclado completo, con Ctrl, Alt, Shift y Win.
- **Atajos a un toque.** Música, volumen, copiar y pegar, ventanas y presentaciones.
- **Se siente.** En Android, cada clic, ventana y aviso vibra distinto.
- **Dos skins dibujadas a mano.** Retro y Monstruos, con personajes que caminan, saltan y te miran.

<p align="center">
  <img src="docs/pantalla.png" width="760" alt="La pantalla de la computadora en vivo dentro del celular, en horizontal">
</p>

## Instalación

1. Descarga [Zarpa-Instalador.exe](https://github.com/MiguelAngelQH/zarpa/releases/latest/download/Zarpa-Instalador.exe) y ábrelo.
2. El instalador no tiene firma digital, así que Windows puede mostrar un aviso azul. Toca **Más información** y luego **Ejecutar de todas formas**.
3. Abre Zarpa desde el escritorio y escanea el código QR con el celular, conectado al mismo WiFi.
4. El navegador del celular avisará que la conexión no es privada. Es normal: el certificado lo creó tu propia computadora. Toca **Avanzado** y luego **Continuar**.

Funciona en Windows 10 y 11 de 64 bits. En el celular solo hace falta un navegador; la vibración es solo para Android.

<p align="center">
  <img src="docs/escritorio.png" width="760" alt="La app de escritorio con el código QR para conectar el celular">
</p>

## Cómo se usa

| Quiero | Hago |
| --- | --- |
| Mover el cursor | Girar el celular. Tocar el texto bajo el dibujo lo pausa |
| Arrastrar | Mantener Clic izquierdo y mover |
| Desplazar | Deslizar en la franja entre los dos clics |
| Usarlo como panel táctil | Elegir Táctil. Dos dedos desplazan y dos toques juntos hacen clic derecho |
| Ver la computadora | Botón del monitor. La lupa acerca y el otro botón amplía |
| Escribir | Botón del teclado |
| Cambiar skin, velocidad o vibración | Ajustes |
| Ver qué celulares pueden entrar | Dispositivos, en la app de la computadora |
| Sacar un celular | Dispositivos, Desconectar. O en el mismo celular: Ajustes, Desconectar |

Cerrar la ventana en la computadora no corta el control: Zarpa queda junto al reloj. Para apagarla, clic derecho en su ícono y **Apagar y salir**.

<p align="center">
  <img src="docs/celular-retro.png" width="840" alt="Zarpa en el celular con la skin Retro">
</p>

## Seguridad

- Todo ocurre dentro de tu red local. No hay cuentas, servidores externos ni estadísticas.
- La conexión va cifrada y el firewall solo acepta equipos de tu misma red.
- **Cada código QR sirve una sola vez** y vence a los diez minutos. Una foto vieja del código no abre nada.
- **Cada celular tiene su propia llave.** La computadora guarda solo una huella de ella, y te avisa cuando entra un celular nuevo.
- **Dispositivos** muestra quién puede entrar. Al desconectar uno se corta en el momento y su llave deja de servir; los demás siguen igual.
- Quien falla varias veces seguidas queda bloqueado un rato, y quien manda mensajes de más se frena solo, sin afectar a los demás.
- Hasta cuatro celulares pueden ver la pantalla a la vez.
- **Los secretos se guardan cifrados** con tu cuenta de Windows, en una carpeta que otros usuarios de la computadora no pueden abrir.
- Las librerías están fijadas con su versión y su huella, y GitHub las revisa cada semana en busca de fallas conocidas.
- El panel de la computadora no se abre desde el celular ni desde otras páginas web.

El certificado lo crea tu propia computadora, por eso el navegador avisa la primera vez. Acéptalo solo en tu red, justo después de escanear el código. Si el aviso vuelve a salir sin que hayas cambiado de red ni reinstalado Zarpa, no lo aceptes.

Las pruebas de seguridad están en `pruebas/` y se corren con `python -m unittest discover pruebas`.

<p align="center">
  <img src="docs/dispositivos.png" width="760" alt="Lista de celulares conectados, con un botón para desconectar cada uno">
</p>

## Si algo falla

- **El enlace no abre.** Revisa que ambos estén en el mismo WiFi. Las redes de invitados suelen impedir que los equipos se vean entre sí.
- **Cambiaste de WiFi.** Escanea el código nuevo; la app se pasa sola a la red actual.
- **El cursor no se mueve en ciertas ventanas.** Son programas abiertos como administrador. Toca **Controlar todo** en la computadora. Los avisos de permiso de Windows y la pantalla de bloqueo solo se manejan desde la computadora.
- **No vibra.** Activa la vibración táctil en Android y apaga el ahorro de batería.

## Desde el código

Con Python 3.12 o superior, ejecuta `permitir-red.bat` una vez y después `iniciar.bat`. Esa versión abre el panel en el navegador.

Las librerías se declaran en `requirements.in`; los `requirements.txt` con versiones y huellas se generan con `pip-compile --generate-hashes`.

Para armar la app y el instalador:

```powershell
pip install --require-hashes -r escritorio/requirements.txt
pyinstaller escritorio/zarpa.spec
ISCC escritorio\zarpa.iss
```

## Apoya el proyecto

Si Zarpa te sacó una sonrisa o te ahorró levantarte del sillón, déjale una estrella al repositorio. Ayuda a que más gente la encuentre.

## Créditos

by **ZAYNOK**
