"""Pruebas de seguridad. No mueven el mouse ni escriben: usan uno de mentira.

    python -m unittest discover pruebas
"""

import asyncio
import json
import subprocess
import sys
import tempfile
import time
import unittest
from pathlib import Path

import aiohttp
from aiohttp import WSMsgType, web

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
import servidor as z  # noqa: E402

PUERTO, PANEL = 18443, 18765
CELULAR, COMPU = f"http://127.0.0.1:{PUERTO}", f"http://127.0.0.1:{PANEL}"


class Espia:
    """Anota lo que se le pide en vez de hacerlo."""

    def __init__(self):
        self.hecho = []

    def __getattr__(self, nombre):
        return lambda *a, **k: self.hecho.append((nombre, *a))


class Reloj:
    ahora = 1_000_000.0

    def __call__(self):
        return self.ahora


class Llaves(unittest.TestCase):
    def setUp(self):
        self.carpeta = tempfile.TemporaryDirectory()
        self.addCleanup(self.carpeta.cleanup)
        self.archivo = Path(self.carpeta.name) / "dispositivos.json"
        self.reloj = Reloj()
        self.d = z.Dispositivos(self.archivo, self.reloj)

    def test_codigo_de_un_solo_uso(self):
        codigo = self.d.codigo()
        quien, llave = self.d.vincular(codigo, "Uno")
        self.assertIsNone(self.d.vincular(codigo, "Dos"))
        self.assertEqual(self.d.entrar(llave), quien)
        self.assertNotEqual(self.d.codigo(), codigo)

    def test_codigo_vence(self):
        codigo = self.d.codigo()
        self.reloj.ahora += self.d.VIGENCIA
        self.assertIsNone(self.d.vincular(codigo, "Tarde"))

    def test_codigo_anterior_sirve_un_rato_y_muere_con_el_nuevo(self):
        viejo = self.d.codigo()
        self.reloj.ahora += self.d.VIGENCIA / 2 + 1
        nuevo = self.d.codigo()
        self.assertNotEqual(viejo, nuevo)
        self.assertIsNotNone(self.d.vincular(viejo, "A tiempo"))
        self.assertIsNone(self.d.vincular(nuevo, "Otro"))

    def test_reloj_atrasado_no_revive_codigos(self):
        codigo = self.d.codigo()
        self.reloj.ahora -= 5000
        self.assertIsNone(self.d.vincular(codigo, "x"))

    def test_sin_codigo_pedido_no_entra_nadie(self):
        for malo in ("", "x", "None", "\ud800", "a" * 4000):
            self.assertIsNone(self.d.vincular(malo, "x"))

    def test_llaves_falsas(self):
        quien, llave = self.d.vincular(self.d.codigo(), "Uno")
        for mala in ("", ".", quien, quien + ".", llave[:-1], llave + "x", "0" * 12 + llave[12:], "\ud800.\udfff", self.d.lista[quien]["huella"], f"{quien}.{self.d.lista[quien]['huella']}"):
            self.assertIsNone(self.d.entrar(mala), mala)

    def test_quitar_solo_afecta_a_uno(self):
        a, llave_a = self.d.vincular(self.d.codigo(), "A")
        b, llave_b = self.d.vincular(self.d.codigo(), "B")
        self.d.quitar(a)
        self.assertIsNone(self.d.entrar(llave_a))
        self.assertEqual(self.d.entrar(llave_b), b)
        otra = z.Dispositivos(self.archivo, self.reloj)  # y sigue así al reiniciar
        self.assertIsNone(otra.entrar(llave_a))
        self.assertEqual(otra.entrar(llave_b), b)

    def test_el_archivo_no_contiene_secretos(self):
        codigo = self.d.codigo()
        _, llave = self.d.vincular(codigo, "Uno")
        texto = self.archivo.read_text("utf8")
        self.assertNotIn(llave.split(".")[1], texto)
        self.assertNotIn(codigo, texto)

    def test_archivo_danado_no_deja_entrar(self):
        _, llave = self.d.vincular(self.d.codigo(), "Uno")
        for malo in (b"", b"[", b"{}", b"[1]", b"null", b'[{"id":"a"}]', b"\xff\xfe\x00", b'[{"id":1,"huella":"","nombre":"","visto":0}]'):
            self.archivo.write_bytes(malo)
            self.assertIsNone(z.Dispositivos(self.archivo).entrar(llave), malo)

    def test_nombres_raros(self):
        self.assertEqual(self.d.limpiar("  Mi\n\x00 cel\u202e "), "Mi cel")
        self.assertEqual(self.d.limpiar(""), "Celular")
        self.assertLessEqual(len(self.d.limpiar("a" * 9999)), 32)
        self.d.vincular(self.d.codigo(), "\ud800")
        self.assertEqual(len(z.Dispositivos(self.archivo).lista), 1)

    def test_tope_de_dispositivos(self):
        primera = self.d.vincular(self.d.codigo(), "0")[1]
        for i in range(self.d.MAXIMO):
            self.reloj.ahora += 1
            self.d.vincular(self.d.codigo(), str(i))
        self.assertEqual(len(self.d.lista), self.d.MAXIMO)
        self.assertIsNone(self.d.entrar(primera))

    def test_freno(self):
        f = z.Freno(self.reloj)
        for _ in range(f.FALLOS):
            self.assertTrue(f.permite("a"))
            f.fallo("a")
        self.assertFalse(f.permite("a"))
        self.assertTrue(f.permite("b"))
        self.reloj.ahora += f.CASTIGO + 1
        self.assertTrue(f.permite("a"))
        f.esperar("a", f.ESPERANDO)
        self.assertFalse(f.permite("a"))
        f.esperar("a", -f.ESPERANDO)
        self.assertEqual(f.pendientes, {})

    def test_numeros_y_mensajes_raros(self):
        for malo in (None, "5", True, [], {}, float("nan")):
            self.assertEqual(z.numero(malo, 10), 0.0)
        self.assertEqual(z.numero(float("inf"), 10), 10)
        self.assertEqual(z.numero(-(10**400), 10), -10)
        for malo in ("", "[" * 4000, "[]", "1", "null", '"x"', "{", "9" * 4096):
            self.assertEqual(z.leer_mensaje(malo), {})


class Archivos(unittest.TestCase):
    def setUp(self):
        carpeta = tempfile.TemporaryDirectory()
        self.addCleanup(carpeta.cleanup)
        self.addCleanup(setattr, z, "DATOS", z.DATOS)
        z.DATOS = Path(carpeta.name) / "datos"
        z.DATOS.mkdir()

    def test_secretos_cifrados(self):
        z.guardar_secreto("x.dat", "muy secreto")
        self.assertNotIn(b"muy secreto", (z.DATOS / "x.dat").read_bytes())
        self.assertEqual(z.leer_secreto("x.dat"), "muy secreto")

    def test_secreto_perdido_o_danado(self):
        self.assertEqual(z.leer_secreto("no.dat"), "")
        for malo in (b"", b"x", b"\x00" * 300):
            (z.DATOS / "x.dat").write_bytes(malo)
            self.assertEqual(z.leer_secreto("x.dat"), "")

    def cargar(self):
        partes = z.cargar_certificado("127.0.0.1")
        z.ssl.SSLContext(z.ssl.PROTOCOL_TLS_SERVER).load_cert_chain(*partes)
        return partes[0].read_bytes()

    def test_llave_https_cifrada_y_estable(self):
        cert = self.cargar()
        self.assertIn(b"ENCRYPTED", (z.DATOS / "llave.pem").read_bytes())
        self.assertEqual(self.cargar(), cert)

    def test_llave_vieja_se_cifra_sin_cambiar_el_certificado(self):
        cert = self.cargar()
        s = z.serialization
        llave = s.load_pem_private_key((z.DATOS / "llave.pem").read_bytes(), z.leer_secreto("llave.dat").encode())
        (z.DATOS / "llave.pem").write_bytes(llave.private_bytes(s.Encoding.PEM, s.PrivateFormat.PKCS8, s.NoEncryption()))
        (z.DATOS / "llave.dat").unlink()
        self.assertEqual(self.cargar(), cert)
        self.assertIn(b"ENCRYPTED", (z.DATOS / "llave.pem").read_bytes())

    def test_llave_danada_se_rehace(self):
        for archivo in ("llave.dat", "llave.pem", "cert.pem"):
            cert = self.cargar()
            (z.DATOS / archivo).write_bytes(b"roto")
            self.assertNotEqual(self.cargar(), cert, archivo)

    def test_carpeta_cerrada_a_otros_usuarios(self):
        (z.DATOS / "antes.txt").write_text("x")
        subprocess.run(["icacls", z.DATOS, "/grant", "*S-1-5-32-545:(OI)(CI)R", "*S-1-5-11:(OI)(CI)M"], capture_output=True, check=True)
        self.assertTrue(z.cerrar_carpeta())
        (z.DATOS / "despues.txt").write_text("x")
        for ruta in (z.DATOS, z.DATOS / "antes.txt", z.DATOS / "despues.txt"):
            with tempfile.TemporaryDirectory() as otra:
                copia = Path(otra) / "permisos"
                subprocess.run(["icacls", ruta, "/save", copia], capture_output=True, check=True)
                permisos = copia.read_text("utf-16-le")
            for ajeno in (";BU)", ";AU)", ";WD)"):
                self.assertNotIn(ajeno, permisos, ruta.name)
        self.assertEqual((z.DATOS / "antes.txt").read_text(), "x")


class Red(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        self.carpeta = tempfile.TemporaryDirectory()
        self.antes = z.DATOS, z.PUERTO_PANEL
        z.DATOS, z.PUERTO_PANEL = Path(self.carpeta.name), PANEL
        self.dispositivos = z.Dispositivos(z.DATOS / "dispositivos.json")
        self.mouse, self.teclado = Espia(), Espia()
        self.s = z.Servidor(CELULAR + "/", self.dispositivos, "pase-de-prueba", self.mouse, self.teclado)
        self.s.captura.punto = lambda x, y: (x, y)
        self.corredores = [web.AppRunner(a, shutdown_timeout=0.2) for a in z.crear_paginas(self.s)]
        for corredor, puerto in zip(self.corredores, (PUERTO, PANEL)):
            await corredor.setup()
            await web.TCPSite(corredor, "127.0.0.1", puerto).start()
        self.vivas = []
        self.http = aiohttp.ClientSession(cookie_jar=aiohttp.CookieJar(unsafe=True))

    async def asyncTearDown(self):
        await self.http.close()
        for corredor in self.corredores:
            await corredor.cleanup()
        z.DATOS, z.PUERTO_PANEL = self.antes
        self.carpeta.cleanup()

    async def abrir(self, saludo, ruta="control", origen=CELULAR):
        ws = await self.http.ws_connect(f"{CELULAR}/{ruta}", headers={"Origin": origen}, autoping=True)
        self.vivas.append(ws)
        await (ws.send_str(saludo) if isinstance(saludo, str) else ws.send_json(saludo))
        return ws

    async def entrar(self, nombre="Prueba"):
        ws = await self.abrir({"k": self.dispositivos.codigo(), "n": nombre})
        llave = (await ws.receive_json(timeout=8))["d"]
        self.assertEqual((await ws.receive_json(timeout=2))["t"], "hola")
        return ws, llave

    async def cierre(self, ws):
        """Lee hasta que se corta y devuelve el código de cierre."""
        while (await ws.receive(timeout=4)).type not in (WSMsgType.CLOSE, WSMsgType.CLOSED, WSMsgType.ERROR):
            pass
        return ws.close_code

    async def despues(self, tarea, ws):
        await asyncio.wait([tarea])
        return await self.cierre(ws)

    async def al_panel(self):
        async with self.http.get(f"{COMPU}/entrar?p=pase-de-prueba", allow_redirects=False) as r:
            self.assertEqual(r.status, 302)

    async def quitar(self, datos):
        async with self.http.post(f"{COMPU}/quitar", json=datos, headers={"X-Panel": "1"}) as r:
            return await r.json()

    async def test_saludos_malos(self):
        codigo = self.dispositivos.codigo()
        for malo in ("", "hola", "[]", "[" * 4000, "{}", {"k": ""}, {"k": codigo[:-1]}, {"k": [codigo]}, {"d": None}):
            self.s.freno = z.Freno()
            ws = await self.abrir(malo)
            self.assertEqual(await self.cierre(ws), 4001, malo)
        self.assertEqual(self.dispositivos.lista, {})
        self.assertEqual(self.mouse.hecho, [])

    async def test_nada_se_obedece_sin_llave(self):
        ws = await self.abrir({"t": "m", "x": 9, "y": 9})
        await ws.send_json({"t": "x", "s": "hola"})
        await self.cierre(ws)
        self.assertEqual((self.mouse.hecho, self.teclado.hecho), ([], []))

    async def test_origen_y_host(self):
        for origen in ("", "null", "https://malo.com", "https://127.0.0.1:18443", CELULAR + ".malo.com"):
            with self.assertRaises(aiohttp.WSServerHandshakeError) as e:
                await self.abrir({"k": self.dispositivos.codigo()}, origen=origen)
            self.assertEqual(e.exception.status, 403)
        async with self.http.get(CELULAR + "/", headers={"Host": "malo.com:18443"}) as r:
            self.assertEqual(r.status, 403)

    async def test_codigo_no_se_reutiliza_ni_a_la_vez(self):
        codigo = self.dispositivos.codigo()
        todos = await asyncio.gather(*(self.abrir({"k": codigo, "n": str(i)}) for i in range(5)))
        tipos = [(await ws.receive(timeout=3)).type for ws in todos]
        self.assertEqual(tipos.count(WSMsgType.TEXT), 1)
        self.assertEqual(len(self.dispositivos.lista), 1)

    async def test_la_pantalla_no_acepta_codigos(self):
        ws = await self.abrir({"k": self.dispositivos.codigo()}, "pantalla")
        self.assertEqual(await self.cierre(ws), 4001)

    async def test_fuerza_bruta(self):
        for _ in range(z.Freno.FALLOS):
            await self.cierre(await self.abrir({"k": "adivino"}))
        with self.assertRaises(aiohttp.WSServerHandshakeError) as e:
            await self.abrir({"k": self.dispositivos.codigo()})
        self.assertEqual(e.exception.status, 429)

    async def test_conexiones_calladas_no_se_acumulan(self):
        callados = [await self.http.ws_connect(f"{CELULAR}/control", headers={"Origin": CELULAR}) for _ in range(z.Freno.ESPERANDO)]
        with self.assertRaises(aiohttp.WSServerHandshakeError):
            await self.http.ws_connect(f"{CELULAR}/control", headers={"Origin": CELULAR})
        for ws in callados:
            await ws.close()
        await asyncio.sleep(0.3)
        await self.entrar()

    async def test_desconectar_a_uno_desde_la_computadora(self):
        a, llave_a = await self.entrar("A")
        b, llave_b = await self.entrar("B")
        await a.send_json({"t": "b", "b": "l", "d": 1})
        await asyncio.sleep(0.1)
        await self.al_panel()
        saludo = asyncio.create_task(a.receive_json(timeout=2))
        corte = asyncio.create_task(self.despues(saludo, a))
        estado = await self.quitar({"id": llave_a.split(".")[0]})
        self.assertEqual([d["nombre"] for d in estado["dispositivos"]], ["B"])
        self.assertEqual(await saludo, {"t": "adios", "por": "computadora"})
        self.assertEqual(await corte, 4001)
        await asyncio.sleep(0.1)
        self.assertIn(("boton", "l", False), self.mouse.hecho)  # no deja el clic pegado
        self.assertEqual(await self.cierre(await self.abrir({"d": llave_a})), 4001)
        await b.send_json({"t": "c"})
        await asyncio.sleep(0.1)
        self.assertIn(("centrar",), self.mouse.hecho)
        self.assertEqual((await (await self.abrir({"d": llave_b})).receive_json(timeout=2))["t"], "hola")

    async def test_expulsado_que_no_se_quiere_ir(self):
        """Un cliente tramposo que ignora el cierre y sigue mandando órdenes."""
        ws, llave = await self.entrar()
        lector, escritor = await asyncio.open_connection("127.0.0.1", PUERTO)
        escritor.write(
            f"GET /control HTTP/1.1\r\nHost: 127.0.0.1:{PUERTO}\r\nOrigin: {CELULAR}\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n"
            "Sec-WebSocket-Version: 13\r\nSec-WebSocket-Key: AAAAAAAAAAAAAAAAAAAAAA==\r\n\r\n".encode()
        )
        await lector.readuntil(b"\r\n\r\n")

        def trama(datos):
            crudo = json.dumps(datos).encode()
            return bytes([0x81, 0x80 | len(crudo)]) + bytes(4) + crudo

        escritor.write(trama({"d": llave}))
        await asyncio.sleep(0.2)
        escritor.write(trama({"t": "c"}))
        await asyncio.sleep(0.1)
        self.assertEqual(self.mouse.hecho, [("centrar",)])
        inicio = time.monotonic()
        tarea = asyncio.create_task(self.s.expulsar({llave.split(".")[0]}, "computadora"))
        await asyncio.sleep(0)
        for _ in range(20):
            escritor.write(trama({"t": "c"}))
        await tarea
        self.assertLess(time.monotonic() - inicio, 3)
        await asyncio.sleep(0.2)
        self.assertEqual(self.mouse.hecho, [("centrar",)])
        self.assertEqual(self.s.abiertos, {})
        with self.assertRaises((ConnectionError, asyncio.IncompleteReadError)):
            while True:
                await lector.readexactly(1)
        escritor.close()

    async def test_desconectar_a_todos(self):
        a, _ = await self.entrar("A")
        b, _ = await self.entrar("B")
        await self.al_panel()
        estado, *cierres = await asyncio.gather(self.quitar({"todos": True}), self.cierre(a), self.cierre(b))
        self.assertEqual((estado["dispositivos"], cierres), ([], [4001, 4001]))

    async def test_quitar_con_datos_raros_no_quita_a_nadie(self):
        await self.entrar()
        await self.al_panel()
        for malo in ({}, {"id": None}, {"id": "otro"}, {"todos": 1}, {"todos": "true"}, [], "x"):
            self.assertEqual(len((await self.quitar(malo))["dispositivos"]), 1, malo)

    async def test_el_celular_se_desvincula_solo_a_si_mismo(self):
        a, llave_a = await self.entrar("A")
        _, llave_b = await self.entrar("B")
        await a.send_json({"t": "z"})
        self.assertEqual((await a.receive_json(timeout=2))["por"], "celular")
        await self.cierre(a)
        self.assertIsNone(self.dispositivos.entrar(llave_a))
        self.assertIsNotNone(self.dispositivos.entrar(llave_b))

    async def test_mensajes_raros_no_tumban_la_conexion(self):
        ws, _ = await self.entrar()
        for malo in ("", "[" * 4000, "[]", '{"t":[]}', '{"t":"b","b":["l"]}', '{"t":"k","k":{},"m":[[],{}]}', '{"t":"k","m":5}', '{"t":"w","d":1e999}',
                     '{"t":"m","x":%s}' % ("9" * 400), '{"t":"s","s":["retro"]}', '{"t":"x","s":{"a":1},"b":-5}', '{"t":"i","x":"a","y":null}', '{"t":"q","b":{}}'):
            await ws.send_str(malo)
        await ws.send_json({"t": "e"})
        while (await ws.receive_json(timeout=3))["t"] != "e":
            pass

    async def test_mensaje_enorme_corta(self):
        ws, _ = await self.entrar()
        await ws.send_str("x" * 5000)
        self.assertEqual(await self.cierre(ws), 1009)

    async def test_tope_de_conexiones_por_celular(self):
        _, llave = await self.entrar()
        for _ in range(8):
            await (await self.abrir({"d": llave})).receive_json(timeout=2)
        await asyncio.sleep(0.3)
        self.assertLessEqual(len(self.s.abiertos), self.s.POR_CELULAR)

    def pantalla_de_mentira(self):
        self.tomas = 0

        def tomar(calidad, anterior):
            self.tomas += 1
            time.sleep(0.005)
            return b"12345678" + b"cuadro%d" % self.tomas, self.tomas

        self.s.captura._tomar = tomar

    async def ver(self, llave):
        ws = await self.abrir({"d": llave}, "pantalla")
        msg = await ws.receive(timeout=3)
        return ws, msg.type == WSMsgType.BINARY

    async def test_tope_de_pantallas(self):
        self.pantalla_de_mentira()
        llaves = [(await self.entrar(str(i)))[1] for i in range(self.s.MIRANDO + 1)]
        vistas = [await self.ver(llave) for llave in llaves[:-1]]
        self.assertTrue(all(bien for _, bien in vistas))
        sobra, bien = await self.ver(llaves[-1])
        self.assertEqual((bien, sobra.close_code), (False, 4002))
        # El mismo celular puede reabrir la suya, y al irse uno entra el que esperaba.
        self.assertTrue((await self.ver(llaves[0]))[1])
        self.assertEqual(len(self.s.miran), self.s.MIRANDO)
        await vistas[1][0].close()
        await asyncio.sleep(0.2)
        self.assertTrue((await self.ver(llaves[-1]))[1])

    async def test_una_captura_para_todos(self):
        self.pantalla_de_mentira()
        cuadros = await asyncio.gather(*(self.s.captura.tomar("rapida", None) for _ in range(50)))
        self.assertEqual((self.tomas, len(set(cuadros))), (1, 1))
        await asyncio.sleep(0.05)
        self.assertNotEqual(await self.s.captura.tomar("rapida", None), cuadros[0])

    async def test_captura_que_falla_se_recupera(self):
        self.pantalla_de_mentira()
        buena, self.s.captura._tomar = self.s.captura._tomar, lambda *a: 1 / 0
        self.assertEqual(await self.s.captura.tomar("rapida", None), (None, None))
        self.s.captura._tomar = buena
        self.assertTrue((await self.s.captura.tomar("rapida", None))[0])

    async def test_expulsar_libera_la_pantalla(self):
        self.pantalla_de_mentira()
        _, llave = await self.entrar()
        ws, _ = await self.ver(llave)
        await asyncio.gather(self.s.expulsar({llave.split(".")[0]}, "computadora"), self.cierre(ws))
        await asyncio.sleep(0.1)
        self.assertEqual((self.s.miran, self.s.abiertos), ({}, {}))

    async def test_inundar_no_frena_a_los_demas(self):
        malo, _ = await self.entrar("malo")
        bueno, _ = await self.entrar("bueno")
        for _ in range(3000):
            await malo.send_json({"t": "c"})
        inicio = time.monotonic()
        await bueno.send_json({"t": "e"})
        while (await bueno.receive_json(timeout=3))["t"] != "e":
            pass
        self.assertLess(time.monotonic() - inicio, 0.3)
        self.assertLessEqual(len(self.mouse.hecho), z.Ritmo.POR_SEGUNDO * 3)

    async def test_panel_cerrado_sin_pase(self):
        for ruta in ("/", "/estado", "/qr.svg", "/panel.js"):
            async with self.http.get(COMPU + ruta) as r:
                self.assertEqual(r.status, 403, ruta)
        for pase in ("", "otro", "%ff", "pase-de-prueb"):
            async with self.http.get(f"{COMPU}/entrar?p={pase}", allow_redirects=False) as r:
                self.assertEqual(r.status, 403, pase)
        for ruta in ("apagar", "admin", "arranque", "quitar", "mostrar", "guia"):
            async with self.http.post(f"{COMPU}/{ruta}", headers={"X-Panel": "1"}) as r:
                self.assertEqual(r.status, 403, ruta)
        self.assertFalse(self.s.apagar.is_set())

    async def test_panel_con_pase(self):
        await self.al_panel()
        async with self.http.get(COMPU + "/estado") as r:
            self.assertEqual(r.status, 200)
        async with self.http.post(COMPU + "/apagar") as r:  # sin la cabecera propia
            self.assertEqual(r.status, 403)
        for host in ("malo.com", "localhost:18765", "127.0.0.1", "127.0.0.1:80"):
            async with self.http.get(COMPU + "/estado", headers={"Host": host}) as r:
                self.assertEqual(r.status, 403, host)
        self.assertFalse(self.s.apagar.is_set())

    async def test_el_celular_no_llega_al_panel_ni_a_otros_archivos(self):
        for ruta in ("/estado", "/qr.svg", "/quitar", "/entrar", "/panel.html", "/panel.js", "/servidor.py", "/fuente/", "/fuente/../../servidor.py", "/fuente/%2e%2e/%2e%2e/servidor.py", "/fuente/..%5c..%5cservidor.py"):
            async with self.http.get(aiohttp.client.URL(CELULAR + ruta, encoded=True)) as r:
                self.assertIn(r.status, (403, 404), ruta)

    async def test_cabeceras(self):
        async with self.http.get(CELULAR + "/") as r:
            self.assertEqual((r.status, r.headers["Server"]), (200, "Zarpa"))
            self.assertIn("frame-ancestors 'none'", r.headers["Content-Security-Policy"])
            self.assertEqual(r.headers["Cache-Control"], "no-store")
            self.assertNotIn("unsafe-eval", r.headers["Content-Security-Policy"])


if __name__ == "__main__":
    unittest.main()
