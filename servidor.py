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
