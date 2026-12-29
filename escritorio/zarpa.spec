# Arma Zarpa.exe:  pyinstaller escritorio/zarpa.spec
from pathlib import Path

AQUI = Path(SPECPATH)
a = Analysis(
    [str(AQUI / "app.py")],
    pathex=[str(AQUI.parent)],
    datas=[(str(AQUI.parent / "web"), "web"), (str(AQUI / "icono.ico"), "."), (str(AQUI / "icono.png"), ".")],
    hiddenimports=["pystray._win32"],
    excludes=["tkinter", "numpy", "PyQt5", "PyQt6", "PySide6", "gi"],
)
exe = EXE(
    PYZ(a.pure), a.scripts, exclude_binaries=True,
    name="Zarpa", icon=str(AQUI / "icono.ico"), version=str(AQUI / "version.txt"),
    console=False, upx=False,
)
COLLECT(exe, a.binaries, a.datas, name="Zarpa", upx=False)
