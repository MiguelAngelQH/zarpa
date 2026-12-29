"""Zarpa como app de escritorio: ventana propia e ícono junto al reloj."""

import argparse
import asyncio
import ctypes
import sys
import threading
from ctypes import wintypes
from pathlib import Path

AQUI = Path(__file__).resolve().parent
sys.path.insert(0, str(AQUI.parent))

import pystray  # noqa: E402
import webview  # noqa: E402
from PIL import Image  # noqa: E402

import servidor  # noqa: E402

NOMBRE = "Zarpa"
RECURSOS = Path(getattr(sys, "_MEIPASS", AQUI))
ESPERA = """<body style="margin:0;height:100vh;display:grid;place-items:center;text-align:center;
background:#15120f;color:#f5ead0;font:20px Segoe UI"><p>Conectando con tu red WiFi.<br>
Si tarda, revisa que la computadora esté conectada.<br><br>
<button onclick="pywebview.api.cerrar()" style="font:inherit;padding:8px 20px;border:0;
background:#ff6b1a;cursor:pointer">Cerrar</button></p>"""


def al_centro(ancho, alto):
    """Dónde abrir la ventana para que quede centrada y no tape la barra de tareas."""
    r = wintypes.RECT()
    ctypes.windll.user32.SystemParametersInfoW(0x0030, 0, ctypes.byref(r), 0)
    escala = ctypes.windll.user32.GetDpiForSystem() / 96
    x = (r.left + r.right) / escala / 2 - ancho / 2
    y = (r.top + r.bottom) / escala / 2 - alto / 2
    return {"x": max(int(x), 0), "y": max(int(y), 0), "width": ancho, "height": alto}


class MONITORINFO(ctypes.Structure):
    _fields_ = [
        ("cbSize", wintypes.DWORD), ("rcMonitor", wintypes.RECT),
        ("rcWork", wintypes.RECT), ("dwFlags", wintypes.DWORD),
    ]


class Marco:
    """Lo que piden los botones de la barra, que dibuja la propia página."""

    MINIMO = (420, 560)

    def __init__(self, app):
        self._app = app
        self._antes = None

    def _ventana(self):
        user32 = ctypes.windll.user32
        user32.FindWindowW.restype = wintypes.HWND
        return user32, wintypes.HWND(user32.FindWindowW(None, NOMBRE))

    def _poner(self, x, y, ancho, alto, flags=0x0014):
        user32, ventana = self._ventana()
        user32.SetWindowPos(ventana, None, int(x), int(y), int(ancho), int(alto), flags)

    def _lugar(self):
        user32, ventana = self._ventana()
        r = wintypes.RECT()
        user32.GetWindowRect(ventana, ctypes.byref(r))
        return r.left, r.top, r.right - r.left, r.bottom - r.top

    def minimizar(self):
        self._app.ventana.minimize()

    def agrandar(self):
        """Llena la pantalla sin tapar la barra de tareas, o vuelve a como estaba."""
        if self._antes:
            self._poner(*self._antes)
            self._antes = None
            return False
        self._antes = self._lugar()
        user32, ventana = self._ventana()
        user32.MonitorFromWindow.restype = wintypes.HMONITOR
        info = MONITORINFO(cbSize=ctypes.sizeof(MONITORINFO))
        user32.GetMonitorInfoW(wintypes.HMONITOR(user32.MonitorFromWindow(ventana, 2)), ctypes.byref(info))
        r = info.rcWork
        self._poner(r.left, r.top, r.right - r.left, r.bottom - r.top)
        return True

    def estirar(self, ancho, alto):
        self._antes = None
        self._poner(0, 0, max(ancho, self.MINIMO[0]), max(alto, self.MINIMO[1]), 0x0016)

    def cerrar(self):
        self._app.esconder()


class App:
    def __init__(self, oculta):
        self.saliendo = False
        self.ventana = webview.create_window(
            NOMBRE, html=ESPERA, **al_centro(1104, 700), min_size=Marco.MINIMO,
            background_color="#15120f", hidden=oculta, frameless=True, easy_drag=False, js_api=Marco(self),
        )
        self.ventana.events.closing += self.al_cerrar
        self.icono = pystray.Icon(
            "Zarpa",
            Image.open(RECURSOS / "icono.png").resize((64, 64), Image.LANCZOS),
            NOMBRE,
            pystray.Menu(
                pystray.MenuItem("Abrir", lambda: self.mostrar(), default=True),
                pystray.MenuItem("Apagar y salir", lambda: servidor.pedir_al_panel("apagar") or self.salir()),
            ),
        )

    def al_cerrar(self):
        """Cerrar la ventana no corta el control: queda junto al reloj."""
        if self.saliendo:
            return True
        # Fuera del evento, para no bloquear la ventana mientras se cierra.
        threading.Thread(target=self.esconder, daemon=True).start()
        return False

    def esconder(self):
        self.ventana.hide()
        aviso = servidor.DATOS / "aviso.txt"
        if not aviso.exists():
            aviso.write_text("visto", "ascii")
            self.icono.notify("Sigue encendida aquí. Para apagarla, clic derecho y Apagar y salir.", NOMBRE)

    def mostrar(self):
        self.ventana.show()
        self.ventana.restore()
        ventana = servidor.user32.FindWindowW(None, NOMBRE)
        if ventana:
            servidor.user32.SetForegroundWindow(ventana)

    def salir(self):
        self.saliendo = True
        self.icono.stop()
        self.ventana.destroy()

    def al_encender(self):
        self.ventana.load_url(servidor.enlace_del_panel("&ventana"))

    def al_vincular(self, nombre):
        self.icono.notify(f"Entró un celular nuevo: {nombre}. Si no eres tú, sácalo desde Dispositivos.", NOMBRE)

    def servir(self):
        """Corre el servidor. Termina cuando se apaga desde el panel o el menú."""
        opciones = argparse.Namespace(
            ip=None, sin_panel=True, prueba=False,
            al_encender=self.al_encender,
            al_vincular=self.al_vincular,
            al_mostrar=lambda: threading.Thread(target=self.mostrar, daemon=True).start(),
        )
        try:
            asyncio.run(servidor.principal(opciones))
        finally:
            self.salir()

    def abrir(self):
        self.icono.run_detached()
        webview.start(lambda: threading.Thread(target=self.servir, daemon=True).start(), icon=str(RECURSOS / "icono.ico"))


def main():
    parser = argparse.ArgumentParser(description=NOMBRE)
    parser.add_argument("--sin-panel", action="store_true", help="empezar escondida junto al reloj")
    parser.add_argument("--relevo", action="store_true", help=argparse.SUPPRESS)
    parser.add_argument("--cerrar", action="store_true", help="cerrar la app abierta")
    opciones = parser.parse_args()

    servidor.DATOS.mkdir(parents=True, exist_ok=True)
    if opciones.cerrar:
        servidor.pedir_al_panel("apagar")
        servidor.esperar_cierre()
        return
    if opciones.relevo:
        servidor.esperar_cierre()
    if servidor.ya_encendido():
        if opciones.sin_panel:
            return
        ctypes.windll.user32.AllowSetForegroundWindow(-1)
        if servidor.pedir_al_panel("mostrar").get("ventana"):
            return
        servidor.pedir_al_panel("apagar")  # era la versión sin ventana
        servidor.esperar_cierre()

    servidor.PROGRAMA = [sys.executable] if servidor.INSTALADA else [sys.executable, str(AQUI / "app.py")]
    servidor.AL_RELEVAR = ["--relevo"]
    servidor.activar_dpi()
    ctypes.windll.shell32.SetCurrentProcessExplicitAppUserModelID("MiguelAngelQH.Zarpa")
    servidor.preparar()
    App(opciones.sin_panel).abrir()


if __name__ == "__main__":
    main()
