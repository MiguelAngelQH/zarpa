# Control de la laptop desde el celular

Mueves el celular y se mueve el cursor de la laptop. También tiene clic izquierdo, clic derecho, rueda y la pantalla de la laptop en vivo. Todo por WiFi, sin instalar nada en el celular.

## Primera vez

1. Haz doble clic en `permitir-red.bat` y acepta el permiso de administrador. Abre el puerto 8443 del firewall solo para tu red local.
2. Haz doble clic en `iniciar.bat`. Se abre una página con un código QR.
3. Con el celular en el mismo WiFi, escanea el código y abre el enlace.
4. El navegador avisará que la conexión no es privada. Es normal: el certificado lo creó tu laptop. Toca Avanzado y luego Continuar.
5. Toca Empezar.

Después basta con abrir `iniciar.bat`. Queda funcionando sin ventana. Para apagarlo, usa el botón Apagar control de la página del QR (si la cerraste, abre `iniciar.bat` otra vez). Ahí también puedes activar Iniciar con Windows.

## Uso

- **Mover:** sostén el celular como un control remoto y gíralo. Toca el texto bajo el dibujo para pausar y acomodar la mano.
- **Arrastrar:** mantén presionado Clic izquierdo y mueve el celular.
- **Rueda:** desliza el dedo en la franja entre los dos clics.
- **Pantalla:** botón del monitor, arriba. La lupa acerca la imagen y el otro botón la amplía. La imagen se toca: un toque es clic, mantener es clic derecho, mantener y mover arrastra, deslizar desplaza y dos dedos acercan.
- **Teclado:** botón del teclado, arriba. Lo que escribes sale en la laptop. Toca Ctrl, Alt, Shift o Win y luego una letra para combinarlas. Si tocas un campo de texto en la pantalla en vivo, se abre solo.
- **Atajos:** botón del rayo. Volumen, música, copiar y pegar, ventanas y presentaciones.
- **Táctil:** usa el dibujo como el panel táctil de una laptop. Dos dedos desplazan y dos toques juntos hacen clic derecho.
- **Skins:** elige Retro o Monstruos al abrir la app o en Ajustes. La página de la laptop usa la misma.
- **Vibración (Android):** cada cosa se siente distinta: los dos clics, el arrastre, la rueda, chocar con el borde, pasar sobre un enlace y abrir, cerrar, cambiar, maximizar o minimizar ventanas. Se regula en Ajustes.
- **Desconectar:** en Ajustes, al final. Desvincula el celular y cambia la clave: los enlaces y códigos QR anteriores dejan de servir, también en otros celulares.
- **Ajustes:** velocidad del cursor, vibración, nitidez y skin.

## Si algo falla

- **El enlace no abre:** revisa que ambos estén en el mismo WiFi y que ejecutaste `permitir-red.bat`. Las redes de invitados suelen impedir que los equipos se vean entre sí.
- **Cambiaste de WiFi:** la app se pasa sola a la nueva red. Recarga la página de la laptop y escanea el nuevo código.
- **El cursor no se mueve en ciertas ventanas:** son programas abiertos como administrador. En la página del QR toca Controlar todo y acepta el aviso de Windows. Dura hasta que apagues la app. Los avisos de permiso de Windows y la pantalla de bloqueo solo se manejan desde la laptop.
- **No vibra:** revisa que la vibración táctil esté activada en Android y que no tengas el ahorro de batería encendido.
- **La IP detectada no es la del WiFi (por ejemplo, con una VPN):** `iniciar.bat --ip 192.168.1.50`, con la IP correcta.

## Seguridad

El código QR contiene la clave de acceso: quien lo tenga y esté en tu red puede controlar la laptop. Con Controlar todo activo, ese control incluye los programas de administrador. Para cambiar la clave, usa Desconectar en el celular, o borra `datos/clave.txt` y vuelve a iniciar.
