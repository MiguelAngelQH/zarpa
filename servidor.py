"""Control de la laptop desde el celular.

Sirve dos cosas:
  * El control, por HTTPS en la red WiFi (el celular exige HTTPS para dar acceso
    a los sensores de movimiento).
  * Un panel con el código QR, solo visible desde la propia laptop.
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
DATOS = RAIZ / "datos"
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
