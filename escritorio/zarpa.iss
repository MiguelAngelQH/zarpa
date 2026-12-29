; Instalador de Zarpa. Primero se arma la app con zarpa.spec y luego: ISCC escritorio\zarpa.iss
#define Version "1.0.0"

[Setup]
AppId={{7C1B7B1E-52C8-4E0B-9A53-2F0E6B7D41AF}
AppName=Zarpa
AppVersion={#Version}
AppVerName=Zarpa {#Version}
AppPublisher=ZAYNOK
AppPublisherURL=https://github.com/MiguelAngelQH/zarpa
DefaultDirName={autopf}\Zarpa
DisableProgramGroupPage=yes
DisableDirPage=yes
PrivilegesRequired=admin
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
MinVersion=10.0.17763
OutputDir=..\dist
OutputBaseFilename=Zarpa-Instalador
SetupIconFile=icono.ico
UninstallDisplayIcon={app}\Zarpa.exe
UninstallDisplayName=Zarpa
Compression=lzma2/max
SolidCompression=yes
WizardStyle=modern
CloseApplications=no
UsedUserAreasWarning=no

[Languages]
Name: "es"; MessagesFile: "compiler:Languages\Spanish.isl"

[Tasks]
Name: "escritorio"; Description: "Crear un acceso directo en el escritorio"

[InstallDelete]
Type: filesandordirs; Name: "{app}\_internal"

[Files]
Source: "..\dist\Zarpa\*"; DestDir: "{app}"; Flags: recursesubdirs ignoreversion

[Icons]
Name: "{autoprograms}\Zarpa"; Filename: "{app}\Zarpa.exe"
Name: "{autodesktop}\Zarpa"; Filename: "{app}\Zarpa.exe"; Tasks: escritorio

[Run]
; El celular entra por este puerto, y solo desde la red local.
Filename: "{sys}\netsh.exe"; Parameters: "advfirewall firewall delete rule name=""Zarpa"""; Flags: runhidden
Filename: "{sys}\netsh.exe"; Parameters: "advfirewall firewall delete rule name=""Control de la laptop"""; Flags: runhidden
Filename: "{sys}\netsh.exe"; Parameters: "advfirewall firewall add rule name=""Zarpa"" dir=in action=allow protocol=TCP localport=8443 remoteip=localsubnet profile=any program=""{app}\Zarpa.exe"""; Flags: runhidden; StatusMsg: "Permitiendo la conexión del celular..."
Filename: "{app}\Zarpa.exe"; Description: "Abrir Zarpa"; Flags: postinstall nowait skipifsilent

[UninstallRun]
Filename: "{app}\Zarpa.exe"; Parameters: "--cerrar"; Flags: runhidden; RunOnceId: "cerrar"
Filename: "{sys}\taskkill.exe"; Parameters: "/f /im Zarpa.exe"; Flags: runhidden; RunOnceId: "terminar"
Filename: "{sys}\netsh.exe"; Parameters: "advfirewall firewall delete rule name=""Zarpa"""; Flags: runhidden; RunOnceId: "red"

[Registry]
Root: HKCU; Subkey: "Software\Microsoft\Windows\CurrentVersion\Run"; ValueName: "Zarpa"; ValueType: none; Flags: uninsdeletevalue

[UninstallDelete]
Type: filesandordirs; Name: "{localappdata}\Zarpa"

[Code]
// Al actualizar, cierra la versión abierta para poder reemplazarla.
function PrepareToInstall(var NeedsRestart: Boolean): String;
var
  Codigo: Integer;
begin
  if FileExists(ExpandConstant('{app}\Zarpa.exe')) then
  begin
    Exec(ExpandConstant('{app}\Zarpa.exe'), '--cerrar', '', SW_HIDE, ewWaitUntilTerminated, Codigo);
    Exec(ExpandConstant('{sys}\taskkill.exe'), '/f /im Zarpa.exe', '', SW_HIDE, ewWaitUntilTerminated, Codigo);
    Sleep(500);
  end;
  Result := '';
end;
