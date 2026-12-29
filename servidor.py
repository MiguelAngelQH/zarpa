"""Zarpa: controla la computadora desde el celular.

Sirve dos cosas:
  * El control, por HTTPS en la red WiFi (el celular exige HTTPS para dar acceso
    a los sensores de movimiento).
  * Un panel con el código QR, solo visible desde la propia computadora.
"""

import argparse
import asyncio
import ctypes
import datetime
import hashlib
import hmac
import io
import ipaddress
import json
import math
import os
import secrets
import socket
import ssl
import struct
import subprocess
import sys
import threading
import time
import urllib.request
import webbrowser
import winreg
from concurrent.futures import ThreadPoolExecutor
from ctypes import wintypes
from pathlib import Path

import mss
import segno
from aiohttp import WSMsgType, web
from cryptography import x509
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import ec
from cryptography.x509.oid import ExtendedKeyUsageOID, NameOID
from PIL import Image

RAIZ = Path(__file__).resolve().parent
WEB = RAIZ / "web"
# Instalada, la app vive en Archivos de programa y ahí no se puede escribir.
INSTALADA = getattr(sys, "frozen", False)
DATOS = Path(os.environ["LOCALAPPDATA"]) / "Zarpa" if INSTALADA else RAIZ / "datos"
# Cómo volver a abrirse, y con qué opciones al pasar a administrador.
PROGRAMA = [str(Path(sys.prefix) / "Scripts" / "pythonw.exe"), str(RAIZ / "servidor.py")]
AL_RELEVAR = ["--sin-panel", "--relevo"]
PUERTO = 8443
PUERTO_PANEL = 8765
SKINS = ("retro", "monstruos")


# ---------------------------------------------------------------- mouse

user32 = ctypes.WinDLL("user32", use_last_error=True)


class MOUSEINPUT(ctypes.Structure):
    _fields_ = [
        ("dx", wintypes.LONG),
        ("dy", wintypes.LONG),
        ("mouseData", wintypes.DWORD),
        ("dwFlags", wintypes.DWORD),
        ("time", wintypes.DWORD),
        ("dwExtraInfo", ctypes.c_size_t),
    ]


class KEYBDINPUT(ctypes.Structure):
    _fields_ = [
        ("wVk", wintypes.WORD),
        ("wScan", wintypes.WORD),
        ("dwFlags", wintypes.DWORD),
        ("time", wintypes.DWORD),
        ("dwExtraInfo", ctypes.c_size_t),
    ]


class _Union(ctypes.Union):
    _fields_ = [("mi", MOUSEINPUT), ("ki", KEYBDINPUT)]


class INPUT(ctypes.Structure):
    _fields_ = [("type", wintypes.DWORD), ("u", _Union)]


user32.SendInput.argtypes = (wintypes.UINT, ctypes.POINTER(INPUT), ctypes.c_int)
user32.SendInput.restype = wintypes.UINT

MOVER, RUEDA = 0x0001, 0x0800
BOTONES = {"l": (0x0002, 0x0004), "r": (0x0008, 0x0010)}


def activar_dpi():
    """Sin esto, Windows daría coordenadas escaladas en pantallas al 125% o 150%."""
    try:
        user32.SetProcessDpiAwarenessContext.argtypes = (ctypes.c_void_p,)
        if user32.SetProcessDpiAwarenessContext(ctypes.c_void_p(-4)):
            return
    except AttributeError:
        pass
    user32.SetProcessDPIAware()


user32.GetForegroundWindow.restype = wintypes.HWND
user32.FindWindowW.restype = wintypes.HWND
user32.FindWindowW.argtypes = (wintypes.LPCWSTR, wintypes.LPCWSTR)
user32.LoadCursorW.restype = wintypes.HANDLE
user32.LoadCursorW.argtypes = (wintypes.HINSTANCE, ctypes.c_void_p)
user32.GetClassNameW.argtypes = (wintypes.HWND, wintypes.LPWSTR, ctypes.c_int)
for _nombre in ("IsWindow", "IsIconic", "IsZoomed", "IsWindowVisible"):
    getattr(user32, _nombre).argtypes = (wintypes.HWND,)
ENUMERAR = ctypes.WINFUNCTYPE(wintypes.BOOL, wintypes.HWND, wintypes.LPARAM)
user32.EnumWindows.argtypes = (ENUMERAR, wintypes.LPARAM)


class CURSORINFO(ctypes.Structure):
    _fields_ = [
        ("cbSize", wintypes.DWORD),
        ("flags", wintypes.DWORD),
        ("hCursor", wintypes.HANDLE),
        ("ptScreenPos", wintypes.POINT),
    ]


class Vigia:
    """Detecta qué pasa en la computadora para que el celular lo haga sentir.

    Solo salen nombres de sucesos ("abre", "enlace"...), nunca títulos ni contenido.
    """

    # Barra de tareas y vistas de paso: no cuentan como ventanas.
    DE_PASO = {
        "Shell_TrayWnd",
        "Shell_SecondaryTrayWnd",
        "ForegroundStaging",
        "MultitaskingViewFrame",
        "XamlExplorerHostIslandWindow",
        "TaskSwitcherWnd",
        "#32768",
    }

    def __init__(self):
        self.formas = {
            user32.LoadCursorW(None, 32649): "enlace",
            user32.LoadCursorW(None, 32513): "texto",
            user32.LoadCursorW(None, 32514): "espera",
        }
        self.empezar()

    def empezar(self):
        self.conocidas = set()

        def anotar(ventana, _):
            if user32.IsWindowVisible(ventana):
                self.conocidas.add(ventana)
            return True

        user32.EnumWindows(ENUMERAR(anotar), 0)
        self.ventana = user32.GetForegroundWindow()
        self.conocidas.add(self.ventana)
        self.grande = bool(user32.IsZoomed(self.ventana))
        self.forma = self._forma()
        self.menu = self._menu()

    def _forma(self):
        info = CURSORINFO(cbSize=ctypes.sizeof(CURSORINFO))
        if not user32.GetCursorInfo(ctypes.byref(info)):
            return None
        return self.formas.get(info.hCursor)

    @staticmethod
    def _menu():
        menu = user32.FindWindowW("#32768", None)
        return bool(menu and user32.IsWindowVisible(menu))

    @staticmethod
    def _clase(ventana):
        texto = ctypes.create_unicode_buffer(128)
        user32.GetClassNameW(ventana, texto, 128)
        return texto.value

    def _cambio_de_ventana(self, nueva):
        clase = self._clase(nueva)
        if clase in self.DE_PASO:
            return None
        previa, self.ventana = self.ventana, nueva
        estrena = nueva not in self.conocidas
        self.conocidas = {v for v in self.conocidas if user32.IsWindow(v)} | {nueva}
        self.grande = bool(user32.IsZoomed(nueva))
        if estrena:
            return "aviso" if clase == "#32770" else "abre"
        if previa and not (user32.IsWindow(previa) and user32.IsWindowVisible(previa)):
            return "cierra"
        if previa and user32.IsIconic(previa):
            return "minimiza"
        return "cambio"

    def revisar(self):
        sucesos = []
        actual = user32.GetForegroundWindow()
        if actual and actual != self.ventana:
            sucesos.append(self._cambio_de_ventana(actual))
        elif actual:
            grande = bool(user32.IsZoomed(actual))
            if grande != self.grande and not user32.IsIconic(actual):
                self.grande = grande
                sucesos.append("maximiza" if grande else "restaura")
        menu = self._menu()
        if menu and not self.menu:
            sucesos.append("menu")
        self.menu = menu
        forma = self._forma()
        if forma != self.forma:
            sucesos.append(forma)
        self.forma = forma
        return [s for s in sucesos if s]


class Mouse:
    """Mueve el cursor de forma continua en su propio hilo.

    Las órdenes del celular llegan por WiFi a ritmo irregular, a veces en tandas.
    Aplicarlas tal cual se ve a tirones, así que cada desplazamiento se reparte en
    pasos de pocos milisegundos según el ritmo con que están llegando.
    """

    PASO = 0.004

    def __init__(self):
        self.x = self.y = 0.0
        self.puesto = None
        self.borde = False
        self.al_chocar = None
        self.falta_x = self.falta_y = 0.0
        self.ritmo = 0.016
        self.llegada = 0.0
        self.despierto = 0.0
        self.candado = threading.RLock()
        self.hay = threading.Event()
        threading.Thread(target=self._animar, daemon=True, name="cursor").start()

    @staticmethod
    def _enviar(flags, dx=0, dy=0, datos=0):
        evento = INPUT(0)
        evento.u.mi = MOUSEINPUT(dx, dy, datos & 0xFFFFFFFF, flags, 0, 0)
        user32.SendInput(1, ctypes.byref(evento), ctypes.sizeof(INPUT))

    @staticmethod
    def posicion():
        p = wintypes.POINT()
        if not user32.GetCursorPos(ctypes.byref(p)):
            return None
        return p.x, p.y

    def _desplazar(self, dx, dy):
        actual = self.posicion()
        if actual is None:
            return
        # Se conserva la fracción de píxel, salvo que alguien haya usado el
        # panel táctil o un mouse: entonces se sigue desde donde lo dejó.
        if actual != self.puesto:
            self.x, self.y = actual
        ex, ey, ancho, alto = [user32.GetSystemMetrics(i) for i in (76, 77, 78, 79)]
        meta = self.x + dx, self.y + dy
        self.x = min(max(meta[0], ex), ex + ancho - 1)
        self.y = min(max(meta[1], ey), ey + alto - 1)
        punto = round(self.x), round(self.y)
        if punto != actual:
            user32.SetCursorPos(*punto)
            ahora = time.monotonic()
            if ahora - self.despierto > 0.25:
                self.despierto = ahora
                self._enviar(MOVER)  # para que Windows no apague la pantalla
        self.puesto = self.posicion()
        # Avisa solo en el momento de chocar, no mientras sigue apoyado.
        choca = abs(meta[0] - self.x) > 0.5 or abs(meta[1] - self.y) > 0.5
        if choca and not self.borde and self.al_chocar:
            self.al_chocar()
        if choca:
            self.falta_x *= meta[0] == self.x
            self.falta_y *= meta[1] == self.y
        if choca or abs(dx) + abs(dy) > 0.5:
            self.borde = choca

    def _animar(self):
        while True:
            self.hay.wait()
            previo = time.perf_counter()
            while self.hay.is_set():
                time.sleep(self.PASO)
                ahora = time.perf_counter()
                with self.candado:
                    suave = min(max(self.ritmo * 0.55, 0.007), 0.06)
                    parte = 1 - math.exp(-(ahora - previo) / suave)
                    if abs(self.falta_x) + abs(self.falta_y) < 0.6:
                        parte = 1
                        self.hay.clear()
                    dx, dy = self.falta_x * parte, self.falta_y * parte
                    self.falta_x -= dx
                    self.falta_y -= dy
                    self._desplazar(dx, dy)
                previo = ahora

    def _llegar(self):
        """Completa de inmediato lo que falte: un clic debe caer en su sitio."""
        dx, dy = self.falta_x, self.falta_y
        self.falta_x = self.falta_y = 0.0
        self.hay.clear()
        if dx or dy:
            self._desplazar(dx, dy)

    def mover(self, dx, dy):
        ahora = time.monotonic()
        with self.candado:
            pausa = ahora - self.llegada
            self.llegada = ahora
            if pausa < 0.25:
                self.ritmo += (pausa - self.ritmo) * 0.2
            self.falta_x += dx
            self.falta_y += dy
            self.hay.set()

    def ir(self, x, y, suave=False):
        with self.candado:
            actual = self.posicion()
            if actual is None:
                return
            if actual != self.puesto:
                self.x, self.y = actual
                self.puesto = actual
            self.falta_x, self.falta_y = x - self.x, y - self.y
            if suave:
                self.ritmo = 0.016
                self.hay.set()
            else:
                self._llegar()

    def centrar(self):
        self.ir(user32.GetSystemMetrics(0) / 2, user32.GetSystemMetrics(1) / 2)

    def boton(self, cual, abajo):
        if user32.GetSystemMetrics(23):  # botones intercambiados (zurdos)
            cual = "r" if cual == "l" else "l"
        with self.candado:
            self._llegar()
            self._enviar(BOTONES[cual][0 if abajo else 1])

    def rueda(self, cantidad):
        self._enviar(RUEDA, datos=cantidad)


# ---------------------------------------------------------------- teclado


class Teclado:
    SOLTAR, UNICODE, EXTENDIDA = 0x0002, 0x0004, 0x0001
    MODIFICADORES = {"ctrl": 0x11, "shift": 0x10, "alt": 0x12, "win": 0x5B}
    TECLAS = {
        "enter": 0x0D, "borrar": 0x08, "tab": 0x09, "esc": 0x1B, "espacio": 0x20,
        "izquierda": 0x25, "arriba": 0x26, "derecha": 0x27, "abajo": 0x28,
        "supr": 0x2E, "inicio": 0x24, "fin": 0x23, "repag": 0x21, "avpag": 0x22,
        "volmas": 0xAF, "volmenos": 0xAE, "silencio": 0xAD,
        "siguiente": 0xB0, "anterior": 0xB1, "reproducir": 0xB3,
        **{f"f{n}": 0x6F + n for n in range(1, 13)},
        **{c: ord(c.upper()) for c in "abcdefghijklmnopqrstuvwxyz0123456789"},
    }
    EXTENDIDAS = {0x5B, 0xAD, 0xAE, 0xAF, 0xB0, 0xB1, 0xB3, *range(0x21, 0x29), 0x2E}

    @staticmethod
    def _enviar(teclas):
        if not teclas:
            return
        eventos = (INPUT * len(teclas))()
        for evento, (vk, scan, flags) in zip(eventos, teclas):
            evento.type = 1
            evento.u.ki = KEYBDINPUT(vk, scan, flags, 0, 0)
        user32.SendInput(len(eventos), eventos, ctypes.sizeof(INPUT))

    def _vk(self, vk, soltar=False):
        flags = (self.SOLTAR if soltar else 0) | (self.EXTENDIDA if vk in self.EXTENDIDAS else 0)
        return vk, user32.MapVirtualKeyW(vk, 0), flags

    def tecla(self, nombre, modificadores=()):
        vk = self.TECLAS.get(nombre)
        if vk is None:
            return
        mods = [self.MODIFICADORES[m] for m in modificadores if m in self.MODIFICADORES]
        self._enviar(
            [self._vk(m) for m in mods]
            + [self._vk(vk), self._vk(vk, True)]
            + [self._vk(m, True) for m in reversed(mods)]
        )

    def escribir(self, texto, borrar=0):
        """Escribe cualquier letra, tilde o emoji sin depender del idioma del teclado."""
        teclas = [self._vk(0x08), self._vk(0x08, True)] * borrar
        for letra in texto:
            if letra == "\n":
                teclas += [self._vk(0x0D), self._vk(0x0D, True)]
            elif letra == "\t":
                teclas += [self._vk(0x09), self._vk(0x09, True)]
            elif letra >= " ":
                crudo = letra.encode("utf-16-le", "surrogatepass")
                for (unidad,) in struct.iter_unpack("<H", crudo):
                    teclas += [(0, unidad, self.UNICODE), (0, unidad, self.UNICODE | self.SOLTAR)]
        self._enviar(teclas)


# ---------------------------------------------------------------- pantalla


class Captura:
    """Captura en un hilo propio, porque mss queda ligado al hilo que lo crea."""

    CALIDADES = {"rapida": (960, 50), "nitida": (1600, 72)}
    FRESCO = 0.02  # segundos que un cuadro sirve para todos

    def __init__(self):
        self.hilo = ThreadPoolExecutor(1, thread_name_prefix="captura")
        self.ultimas = {}  # calidad: (número, momento, cuadro, con qué se compara)
        self.en_curso = {}
        self.cuenta = 0
        self.mss = None
        self.monitor = {"left": 0, "top": 0, "width": 1, "height": 1}

    def cursor(self):
        pos, m = Mouse.posicion() or (0, 0), self.monitor
        return struct.pack(
            "<ff", (pos[0] - m["left"]) / m["width"], (pos[1] - m["top"]) / m["height"]
        )

    def punto(self, x, y):
        """De una fracción de la imagen a píxeles de la computadora."""
        m = self.monitor
        return m["left"] + x * (m["width"] - 1), m["top"] + y * (m["height"] - 1)

    def _tomar(self, calidad, anterior):
        if self.mss is None:
            self.mss = mss.MSS()
        pos = Mouse.posicion() or (0, 0)
        monitores = self.mss.monitors[1:]
        monitor = next(
            (
                m
                for m in monitores
                if m["left"] <= pos[0] < m["left"] + m["width"]
                and m["top"] <= pos[1] < m["top"] + m["height"]
            ),
            monitores[0],
        )
        self.monitor = monitor
        toma = self.mss.grab(monitor)
        crudo = bytes(toma.bgra)
        clave = (calidad, monitor["left"], monitor["top"], crudo)
        if clave == anterior:
            return b"", clave  # nada cambió
        ancho, jpeg = self.CALIDADES[calidad]
        imagen = Image.frombytes("RGB", toma.size, crudo, "raw", "BGRX")
        if imagen.width > ancho:
            alto = round(imagen.height * ancho / imagen.width)
            imagen = imagen.resize((ancho, alto), Image.Resampling.BILINEAR)
        salida = io.BytesIO()
        imagen.save(salida, "JPEG", quality=jpeg)
        return self.cursor() + salida.getvalue(), clave

    def _tomar_seguro(self, calidad, anterior):
        try:
            return self._tomar(calidad, anterior)
        except Exception:
            # Pasa con la computadora bloqueada o con un aviso de administrador.
            self.mss = None
            return None, None

    async def _renovar(self, calidad):
        numero, _, viejo, anterior = self.ultimas.get(calidad, (0, 0, b"", None))
        bucle = asyncio.get_running_loop()
        try:
            cuadro, clave = await bucle.run_in_executor(self.hilo, self._tomar_seguro, calidad, anterior)
            if cuadro is None:
                self.ultimas.pop(calidad, None)
                return
            if cuadro:
                self.cuenta += 1
                numero = self.cuenta
            self.ultimas[calidad] = numero, time.monotonic(), cuadro or viejo, clave
        finally:
            del self.en_curso[calidad]

    async def tomar(self, calidad, visto):
        """El cuadro actual y su número. Todos los que miran comparten la misma captura.

        Vacío si es el que ya vio, None si no se pudo capturar.
        """
        ultima = self.ultimas.get(calidad)
        if not ultima or time.monotonic() - ultima[1] > self.FRESCO:
            if calidad not in self.en_curso:
                self.en_curso[calidad] = asyncio.create_task(self._renovar(calidad))
            await asyncio.shield(self.en_curso[calidad])
            ultima = self.ultimas.get(calidad)
        if not ultima:
            return None, None
        return (b"" if ultima[0] == visto else ultima[2]), ultima[0]


# ---------------------------------------------------------------- red y claves


def ip_local():
    """IP por la que la computadora sale a la red. No envía ningún paquete."""
    with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:
        try:
            s.connect(("192.0.2.1", 9))
            return s.getsockname()[0]
        except OSError:
            return None


class BLOB(ctypes.Structure):
    _fields_ = [("tamano", wintypes.DWORD), ("datos", ctypes.POINTER(ctypes.c_char))]


def _dpapi(funcion, datos):
    """Windows cifra con la cuenta del usuario: copiado a otra parte, no se puede leer."""
    entrada = BLOB(len(datos), ctypes.cast(ctypes.create_string_buffer(datos, len(datos)), ctypes.POINTER(ctypes.c_char)))
    salida = BLOB()
    llamar = getattr(ctypes.WinDLL("crypt32", use_last_error=True), funcion)
    if not llamar(ctypes.byref(entrada), None, None, None, None, 1, ctypes.byref(salida)):
        raise ctypes.WinError(ctypes.get_last_error())
    try:
        return ctypes.string_at(salida.datos, salida.tamano)
    finally:
        ctypes.windll.kernel32.LocalFree(ctypes.cast(salida.datos, ctypes.c_void_p))


def guardar_secreto(nombre, secreto):
    guardar_entero(DATOS / nombre, _dpapi("CryptProtectData", secreto.encode()))


def leer_secreto(nombre):
    """El secreto, o vacío si no está o lo cifró otra cuenta."""
    try:
        return _dpapi("CryptUnprotectData", (DATOS / nombre).read_bytes()).decode()
    except (OSError, ValueError):
        return ""


def cerrar_carpeta():
    """Que solo entren este usuario, los administradores y Windows."""
    sistema = Path(os.environ["SystemRoot"]) / "System32"

    def correr(*orden):
        return subprocess.run(orden, capture_output=True, timeout=10, creationflags=subprocess.CREATE_NO_WINDOW)

    try:
        salida = correr(sistema / "whoami.exe", "/user", "/fo", "csv", "/nh").stdout
        sid = salida.decode("ascii", "ignore").rsplit('"', 2)[1]
        if not sid.startswith("S-1-"):
            return False
        permisos = [f"*{quien}:(OI)(CI)F" for quien in (sid, "S-1-5-18", "S-1-5-32-544")]
        # Todos, usuarios autentificados, usuarios e invitados: por si alguien les dio acceso directo.
        ajenos = ("*S-1-1-0", "*S-1-5-11", "*S-1-5-32-545", "*S-1-5-32-546")
        return correr(sistema / "icacls.exe", DATOS, "/inheritance:r", "/remove", *ajenos, "/grant:r", *permisos).returncode == 0
    except (OSError, IndexError, subprocess.SubprocessError):
        return False  # por ejemplo, un disco que no maneja permisos


def guardar_entero(archivo, datos):
    """Escribe al lado y reemplaza: un corte de luz no deja el archivo a medias."""
    nuevo = archivo.with_suffix(".nuevo")
    nuevo.write_bytes(datos)
    for intento in range(5):
        try:
            return os.replace(nuevo, archivo)
        except PermissionError:  # un antivirus lo está mirando
            if intento == 4:
                raise
            time.sleep(0.02)


def huella(secreto):
    return hashlib.sha256(secreto.encode("utf8", "surrogatepass")).hexdigest()


class Dispositivos:
    """Celulares autorizados.

    El código QR sirve una sola vez y vence. A cambio de él, cada celular recibe su
    propia llave, que se le puede quitar sin afectar a los demás. Aquí solo se guarda
    la huella de cada llave: con el archivo no se puede entrar.
    """

    MAXIMO = 20
    VIGENCIA = 600  # segundos que sirve un código sin usar

    def __init__(self, archivo, reloj=time.time):
        self.archivo = archivo
        self.reloj = reloj
        self.lista = {}
        self.codigos = []  # (código, cuándo se creó), el vigente al final
        try:
            for d in json.loads(archivo.read_text("utf8")):
                if len(d["huella"]) == 64 and isinstance(d["id"], str):
                    self.lista[d["id"]] = {
                        "nombre": self.limpiar(d["nombre"]), "huella": str(d["huella"]), "visto": float(d["visto"]),
                    }
        except FileNotFoundError:
            pass
        except (OSError, ValueError, KeyError, TypeError):
            self.lista = {}  # dañado: mejor pedir el código otra vez que dejar entrar

    @staticmethod
    def limpiar(nombre):
        letras = "".join(c for c in str(nombre)[:200] if c.isprintable())
        return " ".join(letras.split())[:32] or "Celular"

    def guardar(self):
        guardar_entero(
            self.archivo, json.dumps([{"id": i, **d} for i, d in self.lista.items()], ensure_ascii=False).encode("utf8", "replace")
        )

    def codigo(self):
        """El código para mostrar. Cambia a media vida, y el anterior aún sirve un rato."""
        ahora = self.reloj()
        self.codigos = [(c, t) for c, t in self.codigos if 0 <= ahora - t < self.VIGENCIA]
        if not self.codigos or ahora - self.codigos[-1][1] >= self.VIGENCIA / 2:
            self.codigos.append((secrets.token_urlsafe(18), ahora))
        return self.codigos[-1][0]

    def vincular(self, codigo, nombre):
        """Cambia un código vigente por una llave nueva, o devuelve None."""
        ahora = self.reloj()
        buenos = [
            hmac.compare_digest(huella(codigo), huella(c)) for c, t in self.codigos if 0 <= ahora - t < self.VIGENCIA
        ]
        if not any(buenos):
            return None
        self.codigos = []  # usado: ni este ni el anterior vuelven a servir
        while len(self.lista) >= self.MAXIMO:
            del self.lista[min(self.lista, key=lambda i: self.lista[i]["visto"])]
        quien, secreto = secrets.token_hex(6), secrets.token_urlsafe(32)
        self.lista[quien] = {"nombre": self.limpiar(nombre), "huella": huella(secreto), "visto": ahora}
        self.guardar()
        return quien, f"{quien}.{secreto}"

    def entrar(self, llave):
        """De quién es la llave, o None."""
        quien, _, secreto = llave.partition(".")
        d = self.lista.get(quien)
        # Se compara igual aunque no exista, para no delatar cuáles existen.
        bien = hmac.compare_digest(huella(secreto), d["huella"] if d else "0" * 64)
        return quien if d and bien else None

    def anotar(self, quien):
        if quien in self.lista:
            antes, ahora = self.lista[quien]["visto"], self.reloj()
            self.lista[quien]["visto"] = ahora
            if abs(ahora - antes) > 60:  # reconectar sin parar no debe castigar el disco
                self.guardar()

    def quitar(self, quien):
        if self.lista.pop(quien, None):
            self.guardar()


class Freno:
    """Quien falla mucho deja de ser atendido un rato."""

    FALLOS, VENTANA, CASTIGO, ESPERANDO = 8, 60, 120, 6

    def __init__(self, reloj=time.monotonic):
        self.reloj = reloj
        self.fallos = {}
        self.castigos = {}
        self.pendientes = {}

    def permite(self, ip):
        if self.castigos.get(ip, 0) > self.reloj():
            return False
        return self.pendientes.get(ip, 0) < self.ESPERANDO and sum(self.pendientes.values()) < 40

    def fallo(self, ip):
        ahora = self.reloj()
        self.castigos = {i: t for i, t in self.castigos.items() if t > ahora}
        self.fallos = {i: v for i, v in self.fallos.items() if ahora - v[-1] < self.VENTANA}
        recientes = [t for t in self.fallos.get(ip, []) if ahora - t < self.VENTANA] + [ahora]
        self.fallos[ip] = recientes
        if len(recientes) >= self.FALLOS:
            self.castigos[ip] = ahora + self.CASTIGO
            del self.fallos[ip]

    def esperar(self, ip, cuantos):
        n = self.pendientes.get(ip, 0) + cuantos
        self.pendientes.pop(ip, None)
        if n > 0:
            self.pendientes[ip] = n


def cargar_certificado(ip):
    """Certificado, llave y la contraseña con que está cifrada la llave."""
    cert_pem, llave_pem = DATOS / "cert.pem", DATOS / "llave.pem"

    def guardar_llave(llave):
        contrasena = secrets.token_urlsafe(32)
        guardar_secreto("llave.dat", contrasena)
        cifrado = serialization.BestAvailableEncryption(contrasena.encode())
        guardar_entero(
            llave_pem, llave.private_bytes(serialization.Encoding.PEM, serialization.PrivateFormat.PKCS8, cifrado)
        )
        return contrasena

    ahora = datetime.datetime.now(datetime.timezone.utc)
    if cert_pem.exists() and llave_pem.exists():
        try:
            cert = x509.load_pem_x509_certificate(cert_pem.read_bytes())
            nombres = cert.extensions.get_extension_for_class(x509.SubjectAlternativeName).value
            ips = nombres.get_values_for_type(x509.IPAddress)
            vence = cert.not_valid_after_utc
            if ipaddress.ip_address(ip) in ips and vence > ahora + datetime.timedelta(days=7):
                crudo, contrasena = llave_pem.read_bytes(), leer_secreto("llave.dat")
                cifrada = b"ENCRYPTED" in crudo
                llave = serialization.load_pem_private_key(crudo, contrasena.encode() if cifrada else None)
                if llave.public_key() == cert.public_key():
                    # La llave sin cifrar de versiones anteriores se cifra sin cambiar el certificado.
                    return cert_pem, llave_pem, contrasena if cifrada else guardar_llave(llave)
        except (OSError, ValueError, TypeError, x509.ExtensionNotFound):
            pass

    llave = ec.generate_private_key(ec.SECP256R1())
    nombre = x509.Name([x509.NameAttribute(NameOID.COMMON_NAME, "Zarpa")])
    cert = (
        x509.CertificateBuilder()
        .subject_name(nombre)
        .issuer_name(nombre)
        .public_key(llave.public_key())
        .serial_number(x509.random_serial_number())
        .not_valid_before(ahora - datetime.timedelta(days=1))
        .not_valid_after(ahora + datetime.timedelta(days=800))
        .add_extension(x509.SubjectAlternativeName([x509.IPAddress(ipaddress.ip_address(ip))]), False)
        .add_extension(x509.BasicConstraints(ca=False, path_length=None), True)
        .add_extension(x509.ExtendedKeyUsage([ExtendedKeyUsageOID.SERVER_AUTH]), False)
        .sign(llave, hashes.SHA256())
    )
    contrasena = guardar_llave(llave)
    guardar_entero(cert_pem, cert.public_bytes(serialization.Encoding.PEM))
    return cert_pem, llave_pem, contrasena


# ---------------------------------------------------------------- servidor


def numero(valor, limite):
    if isinstance(valor, bool) or not isinstance(valor, (int, float)) or valor != valor:
        return 0.0
    return float(max(-limite, min(limite, valor)))


def leer_mensaje(texto):
    """Lo que manda el celular, o un mensaje vacío si no se entiende."""
    try:
        datos = json.loads(texto)
    except (ValueError, RecursionError):
        return {}
    return datos if isinstance(datos, dict) else {}


class Arranque:
    """Iniciar con Windows, solo si el usuario lo activa en el panel."""

    CLAVE = r"Software\Microsoft\Windows\CurrentVersion\Run"
    NOMBRE = "Zarpa"

    @classmethod
    def activo(cls):
        try:
            with winreg.OpenKey(winreg.HKEY_CURRENT_USER, cls.CLAVE) as clave:
                winreg.QueryValueEx(clave, cls.NOMBRE)
            return True
        except OSError:
            return False

    @classmethod
    def poner(cls, si):
        with winreg.OpenKey(winreg.HKEY_CURRENT_USER, cls.CLAVE, 0, winreg.KEY_SET_VALUE) as clave:
            if si:
                orden = " ".join(f'"{parte}"' for parte in PROGRAMA) + " --sin-panel"
                winreg.SetValueEx(clave, cls.NOMBRE, 0, winreg.REG_SZ, orden)
            else:
                winreg.DeleteValue(clave, cls.NOMBRE)


def es_admin():
    return bool(ctypes.windll.shell32.IsUserAnAdmin())


def abrir_como_admin():
    """Abre otra copia con permisos de administrador. Windows le pregunta al usuario.

    Sin ellos, Windows ignora los clics y teclas que van a programas de administrador.
    """
    orden = subprocess.list2cmdline([*PROGRAMA[1:], *sys.argv[1:], *AL_RELEVAR])
    abrir = ctypes.WinDLL("shell32").ShellExecuteW
    abrir.argtypes = [wintypes.HWND] + [wintypes.LPCWSTR] * 4 + [ctypes.c_int]
    abrir.restype = ctypes.c_size_t
    return abrir(None, "runas", PROGRAMA[0], orden, str(RAIZ), 0) > 32


class Ritmo:
    """Frena al que manda de más, para que los otros celulares sigan fluidos."""

    POR_SEGUNDO = 400  # el movimiento usa unos 120

    def __init__(self):
        self.desde, self.van = time.monotonic(), 0

    async def paso(self):
        self.van += 1
        pasado = time.monotonic() - self.desde
        if pasado >= 1:
            self.desde, self.van = time.monotonic(), 1
        elif self.van > self.POR_SEGUNDO:
            await asyncio.sleep(1 - pasado)
        elif self.van % 20 == 0:
            await asyncio.sleep(0)  # deja pasar a los demás


class Servidor:
    MIRANDO = 4  # celulares que pueden ver la pantalla a la vez
    POR_CELULAR = 4  # conexiones a la vez: control y pantalla, con margen al reconectar

    def __init__(self, direccion, dispositivos, pase, mouse=None, teclado=None):
        self.direccion = direccion
        self.dispositivos = dispositivos
        self.pase = pase
        self.freno = Freno()
        self.abiertos = {}  # conexión: (id del celular, pedido)
        self.miran = {}  # id del celular: su conexión de pantalla
        self.al_vincular = None
        self.mouse = mouse or Mouse()
        self.teclado = teclado or Teclado()
        self.apagar = asyncio.Event()
        self.pidiendo = False
        self.al_mostrar = None
        self.captura = Captura()
        self.canales = set()
        self.vigia = Vigia()
        self.tarea_vigia = None
        self.skin = "retro"
        if (DATOS / "skin.txt").exists():
            self.poner_skin((DATOS / "skin.txt").read_text("ascii").strip())

    def poner_skin(self, skin):
        if skin in SKINS and skin != self.skin:
            self.skin = skin
            (DATOS / "skin.txt").write_text(skin, "ascii")

    async def vigilar(self):
        self.vigia.empezar()
        while self.canales:
            for suceso in self.vigia.revisar():
                await asyncio.gather(
                    *(self._avisar(ws, suceso) for ws in list(self.canales)),
                )
            await asyncio.sleep(0.05)

    @staticmethod
    async def _mandar(ws, datos):
        try:
            await ws.send_json(datos)
        except (ConnectionError, RuntimeError):
            pass  # se está desconectando

    async def _avisar(self, ws, suceso):
        await self._mandar(ws, {"t": "v", "e": suceso})

    def _oir_choques(self):
        """El choque ocurre en el hilo del cursor; el aviso sale desde el de red."""
        bucle = asyncio.get_running_loop()

        async def avisar():
            await asyncio.gather(*(self._avisar(ws, "borde") for ws in list(self.canales)))

        self.mouse.al_chocar = lambda: asyncio.run_coroutine_threadsafe(avisar(), bucle)

    def _punto(self, d):
        x, y = (min(max(numero(d.get(k), 1), 0), 1) for k in ("x", "y"))
        return self.captura.punto(x, y)

    async def _ofrecer_teclado(self, ws):
        # Si donde tocó se puede escribir, el celular abre su teclado.
        await asyncio.sleep(0.12)
        if self.vigia._forma() == "texto":
            await self._avisar(ws, "escribir")

    async def _abrir(self, request, vincular=False):
        """Acepta el WebSocket solo desde nuestra página y con una llave o un código válidos."""
        ip = request.remote or "?"
        if request.headers.get("Origin", "") + "/" != self.direccion:
            raise web.HTTPForbidden()
        if not self.freno.permite(ip):
            raise web.HTTPTooManyRequests()
        ws = web.WebSocketResponse(heartbeat=12, max_msg_size=4096, compress=False, timeout=1)
        self.freno.esperar(ip, 1)
        try:
            await ws.prepare(request)
            msg = await ws.receive(timeout=6)
        except asyncio.TimeoutError:
            msg = None
        finally:
            self.freno.esperar(ip, -1)
        datos = leer_mensaje(msg.data) if msg and msg.type == WSMsgType.TEXT else {}
        quien, llave = self.dispositivos.entrar(str(datos.get("d", ""))), None
        if quien is None and vincular and datos.get("k"):
            nuevo = self.dispositivos.vincular(str(datos["k"]), datos.get("n", ""))
            if nuevo:
                quien, llave = nuevo
        if quien is None:
            self.freno.fallo(ip)
            await self._cortar(ws, request)
            return None
        propias = [w for w, (otro, _) in self.abiertos.items() if otro == quien]
        for vieja in propias[: max(0, len(propias) + 1 - self.POR_CELULAR)]:
            asyncio.ensure_future(self._cortar(vieja, self.abiertos.pop(vieja)[1], 1000))
        self.abiertos[ws] = quien, request
        self.dispositivos.anotar(quien)
        if llave:
            await self._mandar(ws, {"t": "llave", "d": llave})
            if self.al_vincular:
                self.al_vincular(self.dispositivos.lista[quien]["nombre"])
        return ws

    async def _cortar(self, ws, request, motivo=4001, aviso=None):
        """Cierra ya, aunque el otro lado no conteste."""
        try:
            async with asyncio.timeout(1.5):
                if aviso:
                    await self._mandar(ws, aviso)
                await ws.close(code=motivo, message=b"")
        except (asyncio.TimeoutError, ConnectionError, RuntimeError):
            pass
        finally:
            if request.transport:
                request.transport.abort()

    async def expulsar(self, quienes, por):
        """Quita la llave a esos celulares y corta lo que tengan abierto."""
        for quien in quienes:
            self.dispositivos.quitar(quien)
        # Salen de la lista antes de cualquier espera: desde aquí no se les obedece nada más.
        suyas = [(w, self.abiertos.pop(w)[1]) for w in [w for w, (q, _) in self.abiertos.items() if q in quienes]]
        await asyncio.gather(*(self._cortar(w, r, aviso={"t": "adios", "por": por}) for w, r in suyas))

    def _soltar(self, ws):
        """La conexión terminó."""
        self.canales.discard(ws)
        quien, _ = self.abiertos.pop(ws, (None, None))
        if quien:
            self.dispositivos.anotar(quien)

    async def control(self, request):
        ws = await self._abrir(request, vincular=True)
        if ws is None:
            return web.Response(status=403)
        presionados = set()
        tareas = []
        ritmo = Ritmo()
        self.canales.add(ws)
        if self.tarea_vigia is None or self.tarea_vigia.done():
            self.tarea_vigia = asyncio.create_task(self.vigilar())
        try:
            await ws.send_json(
                {"t": "hola", "nombre": socket.gethostname(), "alto": user32.GetSystemMetrics(1)}
            )
            self._oir_choques()
            while True:
                try:
                    msg = await ws.receive(timeout=3)
                except asyncio.TimeoutError:
                    # El celular da señales cada segundo. Si calla, soltar los
                    # clics para que no quede nada arrastrándose.
                    for boton in presionados:
                        self.mouse.boton(boton, False)
                    presionados.clear()
                    continue
                if msg.type in (WSMsgType.CLOSE, WSMsgType.CLOSING, WSMsgType.CLOSED, WSMsgType.ERROR):
                    break
                if ws not in self.abiertos:  # lo desconectaron: ni un mensaje más
                    break
                if msg.type != WSMsgType.TEXT:
                    continue
                await ritmo.paso()
                if ws not in self.abiertos:  # lo desconectaron mientras esperaba
                    break
                d = leer_mensaje(msg.data)
                tipo = d.get("t")
                if tipo == "e":
                    await self._mandar(ws, {"t": "e"})
                elif tipo == "m":
                    self.mouse.mover(numero(d.get("x"), 4000), numero(d.get("y"), 4000))
                elif tipo == "i":
                    self.mouse.ir(*self._punto(d), suave=bool(d.get("s")))
                elif tipo == "q" and d.get("b") in ("l", "r"):
                    self.mouse.ir(*self._punto(d))
                    self.mouse.boton(d["b"], True)
                    self.mouse.boton(d["b"], False)
                    tareas = [x for x in tareas if not x.done()]
                    if d["b"] == "l" and len(tareas) < 4:
                        tareas.append(asyncio.create_task(self._ofrecer_teclado(ws)))
                elif tipo == "x":
                    self.teclado.escribir(
                        str(d.get("s", ""))[:1000], int(max(numero(d.get("b"), 1000), 0))
                    )
                elif tipo == "k":
                    mods = d.get("m")
                    self.teclado.tecla(str(d.get("k")), mods if isinstance(mods, list) else ())
                elif tipo == "b" and d.get("b") in ("l", "r"):
                    boton, abajo = d["b"], bool(d.get("d"))
                    if abajo == (boton in presionados):
                        continue
                    (presionados.add if abajo else presionados.discard)(boton)
                    self.mouse.boton(boton, abajo)
                elif tipo == "w":
                    self.mouse.rueda(int(numero(d.get("d"), 2400)))
                elif tipo == "c":
                    self.mouse.centrar()
                elif tipo == "z":
                    await self.expulsar({self.abiertos[ws][0]}, "celular")
                    break
                elif tipo == "s":
                    self.poner_skin(d.get("s"))
        finally:
            # Si el celular se desconecta en pleno arrastre, no dejar el clic pegado.
            for boton in presionados:
                self.mouse.boton(boton, False)
            self._soltar(ws)
        return ws

    async def pantalla(self, request):
        ws = await self._abrir(request)
        if ws is None:
            return web.Response(status=403)
        quien = self.abiertos[ws][0]
        vieja = self.miran.get(quien)
        if vieja is None and len(self.miran) >= self.MIRANDO:
            self._soltar(ws)
            await self._cortar(ws, request, 4002)
            return ws
        self.miran[quien] = ws
        if vieja in self.abiertos:  # el mismo celular volvió a abrirla
            asyncio.ensure_future(self._cortar(vieja, self.abiertos.pop(vieja)[1], 1000))
        estado = {"calidad": "rapida"}
        ritmo = Ritmo()
        # Hasta dos cuadros en camino: aprovecha el WiFi sin acumular retraso.
        libres = asyncio.BoundedSemaphore(2)

        async def emitir():
            anterior = None
            while not ws.closed:
                await libres.acquire()
                inicio = time.monotonic()
                cuadro, anterior = await self.captura.tomar(estado["calidad"], anterior)
                if cuadro:
                    await ws.send_bytes(cuadro)
                else:
                    libres.release()
                    if cuadro is None:
                        await asyncio.sleep(0.5)
                await asyncio.sleep(max(0.004, 0.033 - (time.monotonic() - inicio)))

        async def seguir_cursor():
            # El cursor viaja aparte de la imagen, por eso se ve fluido.
            previo = None
            while not ws.closed:
                cursor = self.captura.cursor()
                if cursor != previo:
                    previo = cursor
                    await ws.send_bytes(cursor)
                await asyncio.sleep(0.02)

        tareas = [asyncio.create_task(emitir()), asyncio.create_task(seguir_cursor())]
        try:
            async for msg in ws:
                if ws not in self.abiertos:
                    break
                if msg.type != WSMsgType.TEXT:
                    continue
                await ritmo.paso()
                if msg.data == "ok":
                    try:
                        libres.release()
                    except ValueError:
                        pass  # confirmó un cuadro que no se le mandó
                elif msg.data in Captura.CALIDADES:
                    estado["calidad"] = msg.data
        finally:
            for tarea in tareas:
                tarea.cancel()
            if self.miran.get(quien) is ws:
                del self.miran[quien]
            await asyncio.gather(*tareas, return_exceptions=True)
            self._soltar(ws)
        return ws

    # ---- panel de la computadora

    async def panel(self, request):
        return web.FileResponse(WEB / "panel.html")

    async def qr(self, request):
        salida = io.BytesIO()
        segno.make(f"{self.direccion}#k={self.dispositivos.codigo()}", error="m").save(
            salida, kind="svg", border=0, dark="#111111", light=None, xmldecl=False, omitsize=True
        )
        return web.Response(body=salida.getvalue(), content_type="image/svg+xml")

    async def entrar_al_panel(self, request):
        """La app abre el panel con un pase que cambia cada vez que se enciende."""
        if not hmac.compare_digest(huella(request.query.get("p", "")), huella(self.pase)):
            raise web.HTTPForbidden()
        respuesta = web.HTTPFound("/?ventana" if "ventana" in request.query else "/")
        respuesta.set_cookie("zarpa", self.pase, httponly=True, samesite="Strict", path="/")
        raise respuesta

    async def vivo(self, request):
        return web.json_response({"app": "zarpa"})

    async def quitar_dispositivo(self, request):
        try:
            datos = leer_mensaje(await request.text())
        except UnicodeDecodeError:
            datos = {}
        quienes = set(self.dispositivos.lista)
        if datos.get("todos") is not True:
            quienes &= {str(datos.get("id"))}
        await self.expulsar(quienes, "computadora")
        return await self.estado(request)

    async def estado(self, request):
        conectados = {self.abiertos[ws][0] for ws in self.canales if ws in self.abiertos}
        return web.json_response(
            {
                "conectados": len(conectados),
                "dispositivos": [
                    {"id": i, "nombre": d["nombre"], "visto": d["visto"], "conectado": i in conectados}
                    for i, d in sorted(self.dispositivos.lista.items(), key=lambda x: (x[0] not in conectados, -x[1]["visto"]))
                ],
                "skin": self.skin,
                "arranque": Arranque.activo(),
                "admin": es_admin(),
                "ventana": bool(self.al_mostrar),
                "guia": (DATOS / "guia.txt").exists(),
                "codigo": hashlib.sha256((self.direccion + self.dispositivos.codigo()).encode()).hexdigest()[:10],
            }
        )

    async def ser_admin(self, request):
        aceptado = es_admin()
        if not aceptado and not self.pidiendo:
            self.pidiendo = True
            try:
                aceptado = await asyncio.to_thread(abrir_como_admin)
            finally:
                self.pidiendo = False
            if aceptado:  # la copia nueva espera a que esta se cierre
                asyncio.get_running_loop().call_later(0.3, self.apagar.set)
        return web.json_response({"aceptado": aceptado})

    async def guia_vista(self, request):
        (DATOS / "guia.txt").write_text("vista", "ascii")
        return web.json_response({})

    async def mostrar(self, request):
        """La app ya estaba abierta: se muestra su ventana, si la tiene."""
        if self.al_mostrar:
            self.al_mostrar()
        return web.json_response({"ventana": bool(self.al_mostrar)})

    async def cambiar_arranque(self, request):
        Arranque.poner(not Arranque.activo())
        return await self.estado(request)

    async def apagar_todo(self, request):
        asyncio.get_running_loop().call_later(0.3, self.apagar.set)
        return web.json_response({})


def solo_esta_computadora(pase):
    """El panel muestra el código: solo se abre desde aquí y con el pase de la app."""

    @web.middleware
    async def revisar(request, handler):
        # Con otro nombre de host, una página de internet podría hacerse pasar por local.
        if request.host != f"127.0.0.1:{PUERTO_PANEL}":
            raise web.HTTPForbidden()
        if request.path not in ("/vivo", "/entrar"):
            if not hmac.compare_digest(huella(request.cookies.get("zarpa", "")), huella(pase)):
                raise web.HTTPForbidden()
            # Otra página abierta en la computadora no puede mandar esta cabecera.
            if request.method == "POST" and request.headers.get("X-Panel") != "1":
                raise web.HTTPForbidden()
        return await handler(request)

    return revisar


def solo_nuestra_direccion(direccion):
    @web.middleware
    async def revisar(request, handler):
        if request.host != direccion.split("/")[2]:
            raise web.HTTPForbidden()
        return await handler(request)

    return revisar


async def cabeceras(request, respuesta):
    respuesta.headers["Server"] = "Zarpa"
    respuesta.headers["Cache-Control"] = "no-store"
    respuesta.headers["X-Content-Type-Options"] = "nosniff"
    respuesta.headers["Referrer-Policy"] = "no-referrer"
    respuesta.headers["Content-Security-Policy"] = (
        "default-src 'self'; connect-src 'self' ws: wss:; img-src 'self' blob: data:; "
        "style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'none'; form-action 'none'; "
        "frame-ancestors 'none'"
    )


def archivo(nombre):
    async def servir(request):
        return web.FileResponse(WEB / nombre)

    return servir


def errores(bucle, contexto):
    # Que un celular se vaya de golpe es normal: no llenar la ventana de avisos.
    if not isinstance(contexto.get("exception"), ConnectionError):
        bucle.default_exception_handler(contexto)


def mensaje(texto):
    if sys.stderr is not None and sys.stderr.isatty():
        print(texto)
    else:
        user32.MessageBoxW(None, texto, "Zarpa", 0x40)


def ya_encendido():
    try:
        # Si no hay nadie, Windows tarda dos segundos en decirlo: se espera menos.
        socket.create_connection(("127.0.0.1", PUERTO_PANEL), timeout=0.3).close()
        with urllib.request.urlopen(f"http://127.0.0.1:{PUERTO_PANEL}/vivo", timeout=2) as r:
            return b"zarpa" in r.read()
    except OSError:
        return False


async def principal(opciones):
    """Mantiene la app encendida. Si cambia la red, vuelve a abrirse en la nueva."""
    asyncio.get_running_loop().set_exception_handler(errores)
    abrir = not opciones.sin_panel
    for sobra in ("clave.txt", "pase.txt"):  # secretos sin cifrar de versiones anteriores
        (DATOS / sobra).unlink(missing_ok=True)
    opciones.pase = secrets.token_urlsafe(24)
    guardar_secreto("pase.dat", opciones.pase)
    while True:
        ip = "127.0.0.1" if opciones.prueba else (opciones.ip or ip_local())
        if not ip:
            if abrir:
                mensaje("No encuentro conexión de red. Conecta la computadora al WiFi e inténtalo de nuevo.")
                return
            await asyncio.sleep(5)
            continue
        if await servir(opciones, ip, abrir):
            return
        abrir = False


def crear_paginas(servidor):
    """Las dos puertas: la del celular y el panel de esta computadora."""
    control = web.Application(middlewares=[solo_nuestra_direccion(servidor.direccion)], client_max_size=4096)
    control.on_response_prepare.append(cabeceras)
    control.add_routes(
        [
            web.get("/", archivo("index.html")),
            web.get("/app.js", archivo("app.js")),
            web.get("/movimiento.js", archivo("movimiento.js")),
            web.get("/vibracion.js", archivo("vibracion.js")),
            *[web.get(f"/{n}", archivo(n)) for n in ("dibujos.js", "animacion.js", "pintor.js", "guia.js")],
            web.static("/fuente", WEB / "fuente"),
            web.get("/estilo.css", archivo("estilo.css")),
            web.get("/control", servidor.control),
            web.get("/pantalla", servidor.pantalla),
        ]
    )
    panel = web.Application(middlewares=[solo_esta_computadora(servidor.pase)], client_max_size=4096)
    panel.on_response_prepare.append(cabeceras)
    panel.add_routes(
        [
            web.get("/", servidor.panel),
            web.get("/panel.js", archivo("panel.js")),
            *[web.get(f"/{n}", archivo(n)) for n in ("dibujos.js", "animacion.js", "pintor.js", "guia.js")],
            web.static("/fuente", WEB / "fuente"),
            web.get("/estilo.css", archivo("estilo.css")),
            web.get("/qr.svg", servidor.qr),
            web.get("/estado", servidor.estado),
            web.post("/arranque", servidor.cambiar_arranque),
            web.post("/apagar", servidor.apagar_todo),
            web.post("/admin", servidor.ser_admin),
            web.post("/mostrar", servidor.mostrar),
            web.post("/guia", servidor.guia_vista),
            web.post("/quitar", servidor.quitar_dispositivo),
            web.get("/entrar", servidor.entrar_al_panel),
            web.get("/vivo", servidor.vivo),
        ]
    )
    return control, panel


async def servir(opciones, ip, abrir):
    """Devuelve True si hay que apagar, False si cambió la red."""
    esquema = "http" if opciones.prueba else "https"
    dispositivos = Dispositivos(DATOS / "dispositivos.json")
    servidor = Servidor(f"{esquema}://{ip}:{PUERTO}/", dispositivos, opciones.pase)
    servidor.al_mostrar = opciones.al_mostrar
    servidor.al_vincular = opciones.al_vincular

    contexto = None
    if not opciones.prueba:
        contexto = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
        contexto.minimum_version = ssl.TLSVersion.TLSv1_2
        contexto.load_cert_chain(*cargar_certificado(ip))

    corredores = [web.AppRunner(a, access_log=None, shutdown_timeout=1) for a in crear_paginas(servidor)]
    for corredor in corredores:
        await corredor.setup()
    try:
        await web.TCPSite(corredores[0], ip, PUERTO, ssl_context=contexto).start()
        await web.TCPSite(corredores[1], "127.0.0.1", PUERTO_PANEL).start()
    except OSError as error:
        for corredor in corredores:
            await corredor.cleanup()
        mensaje(f"No se pudo encender el control porque el puerto está ocupado.\n\n{error}")
        return True

    direccion = f"http://127.0.0.1:{PUERTO_PANEL}/"
    print(f"Control encendido. Panel: {direccion}", flush=True)
    if opciones.al_encender:
        opciones.al_encender()
    if abrir:
        webbrowser.open(enlace_del_panel())
    try:
        while True:
            try:
                await asyncio.wait_for(servidor.apagar.wait(), 5)
                return True
            except asyncio.TimeoutError:
                nueva = ip_local()
                if not (opciones.prueba or opciones.ip) and nueva and nueva != ip:
                    return False
    finally:
        for corredor in corredores:
            await corredor.cleanup()


def rendir_siempre():
    """Que Windows no frene la app por estar en segundo plano."""

    class Freno(ctypes.Structure):
        _fields_ = [("Version", wintypes.ULONG), ("Control", wintypes.ULONG), ("Estado", wintypes.ULONG)]

    kernel = ctypes.WinDLL("kernel32", use_last_error=True)
    kernel.GetCurrentProcess.restype = wintypes.HANDLE
    kernel.SetProcessInformation.argtypes = (wintypes.HANDLE, ctypes.c_int, ctypes.c_void_p, wintypes.DWORD)
    kernel.SetPriorityClass.argtypes = (wintypes.HANDLE, wintypes.DWORD)
    proceso = kernel.GetCurrentProcess()
    freno = Freno(1, 1, 0)
    kernel.SetProcessInformation(proceso, 4, ctypes.byref(freno), ctypes.sizeof(freno))
    kernel.SetPriorityClass(proceso, 0x8000)  # por encima de lo normal
    ctypes.WinDLL("winmm").timeBeginPeriod(1)
    sys.setswitchinterval(0.001)


def enlace_del_panel(extra=""):
    return f"http://127.0.0.1:{PUERTO_PANEL}/entrar?p={leer_secreto("pase.dat")}{extra}"


def pedir_al_panel(ruta):
    """Le habla a la copia que ya está abierta."""
    pedido = urllib.request.Request(
        f"http://127.0.0.1:{PUERTO_PANEL}/{ruta}",
        data=b"", headers={"X-Panel": "1", "Cookie": f"zarpa={leer_secreto('pase.dat')}"}, method="POST",
    )
    try:
        with urllib.request.urlopen(pedido, timeout=4) as respuesta:
            return json.load(respuesta)
    except (OSError, ValueError):
        return {}


def esperar_cierre():
    limite = time.monotonic() + 15
    while ya_encendido() and time.monotonic() < limite:
        time.sleep(0.3)


def preparar():
    cerrar_carpeta()
    if sys.stdout is None:  # sin consola: lo que haya que contar va a un archivo
        sys.stdout = sys.stderr = open(DATOS / "registro.txt", "w", encoding="utf8", buffering=1)
    rendir_siempre()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Zarpa: controla la computadora desde el celular")
    parser.add_argument("--ip", help="IP de la computadora, si la detectada no es la correcta")
    parser.add_argument("--sin-panel", action="store_true", help="no abrir el panel en el navegador")
    parser.add_argument("--prueba", action="store_true", help="solo en esta computadora y sin HTTPS")
    parser.add_argument("--relevo", action="store_true", help=argparse.SUPPRESS)
    parser.set_defaults(al_encender=None, al_mostrar=None, al_vincular=None)
    argumentos = parser.parse_args()
    DATOS.mkdir(exist_ok=True)
    activar_dpi()
    if argumentos.relevo:  # esperar a que se cierre la copia sin permisos
        esperar_cierre()
    if ya_encendido():
        if not argumentos.sin_panel:
            webbrowser.open(enlace_del_panel())
        sys.exit()
    preparar()
    try:
        asyncio.run(principal(argumentos))
    except KeyboardInterrupt:
        pass
