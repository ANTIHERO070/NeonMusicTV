# Neón Música

Una app para Android TV que abre **Apple Music** (music.apple.com) con un diseño estilo cyberpunk pensado para usarse con el control remoto. Se probó en una tele TCL con Google TV.

> **Aviso:** este proyecto **no es oficial** y no está afiliado, respaldado ni patrocinado por Apple ni por TCL. "Apple Music" es una marca de Apple Inc. Necesitas tu propia suscripción a Apple Music.

*English summary at the end.*

## Capturas

*Capturas tomadas con datos de prueba (la vista previa de `tools/`), no con una cuenta real.*

![Inicio](docs/capturas/inicio.png)

| Reproduciendo | Letra a pantalla completa |
|---|---|
| ![Reproduciendo](docs/capturas/reproduciendo.png) | ![Letra](docs/capturas/letra.png) |
| **Biblioteca** | **En inglés (sigue el idioma de la tele)** |
| ![Biblioteca](docs/capturas/biblioteca.png) | ![Inglés](docs/capturas/ingles.png) |

## Qué hace

- **Abre music.apple.com** dentro de la app, con una interfaz propia, grande y cómoda para el control remoto: biblioteca, playlists, búsqueda (también por voz), reproductor y letras.
- **Sigue sonando en segundo plano**, también cuando cambias a una entrada HDMI. Esto último es opcional y necesita un permiso especial (ver abajo).
- **Botones multimedia del control:** play, pausa, siguiente y anterior funcionan aunque la app no esté en pantalla.
- **Control Neón:** una segunda app diminuta que abre una barra flotante con la canción actual y los botones. Existe aparte porque el panel de "Entradas" de las teles TCL muestra una sola entrada por app.
- **6 idiomas:** español, inglés, portugués, francés, alemán e italiano. Usa el idioma de la tele; si no está, se queda en español. Para agregar otro, ver `app/src/main/res/raw/neon_i18n.js` y `res/values-xx/strings.xml`.
- **Aviso de canción nueva:** una cápsula pequeña y transparente en la esquina, por 10 segundos, cuando cambia la canción y estás en otra cosa. Es opcional y necesita un permiso (ver abajo).

## Privacidad

- **La app nunca lee, copia ni guarda tu correo ni tu contraseña.** Para iniciar sesión usa la página oficial de Apple. El script `signin.js` solo mueve el foco entre campos con el control.
- La sesión se queda en las cookies normales del navegador interno, igual que en cualquier navegador.
- No hay servidores propios, analíticas ni rastreo.

## Ten en cuenta

- Ante Apple, la app se presenta como **Chrome de escritorio**, porque si no, music.apple.com no funciona en un navegador interno. Además le cambia el diseño a la página con sus propios scripts. Apple podría cambiar su sitio o bloquear esto en cualquier momento, y la app dejaría de funcionar.
- Úsala de acuerdo con los términos de servicio de Apple Music.

## Compilar

Necesitas **Android Studio** (o el SDK de Android y JDK 17).

1. Clona el repositorio y ábrelo en Android Studio. Él solo crea `local.properties` con la ruta del SDK.
2. *(Opcional)* Para firmar la versión release, crea tu propia llave y copia `keystore.properties.ejemplo` como `keystore.properties` con tus datos. **Nunca subas ese archivo ni tu llave.** Si no existe, la versión release sale sin firmar.
3. Compila las dos apps:

   ```
   ./gradlew :app:assembleRelease :control:assembleRelease
   ```

   Los instaladores quedan en `app/build/outputs/apk/` y `control/build/outputs/apk/`.

## Instalar en la tele

1. En la tele, activa las **Opciones de desarrollador** y la **Depuración** (USB o por red).
2. Desde tu computadora, con `adb` (viene en las *platform-tools* de Android), cambiando `IP_DE_TU_TELE` por la de tu tele:

   ```
   adb connect IP_DE_TU_TELE:5555
   adb install -r app-release.apk
   adb install -r control-release.apk
   ```

### Permisos opcionales

Estos dos permisos no se pueden dar desde la app; se dan una vez por `adb`. Se pueden quitar cuando quieras cambiando `allow` por `deny`.

```
# Seguir sonando cuando cambias a una entrada HDMI (sabe qué app está en pantalla)
adb shell appops set com.mitv.neonmusic GET_USAGE_STATS allow

# Aviso de "canción nueva" en la esquina, encima de lo que estés viendo
adb shell appops set com.mitv.neonmusic SYSTEM_ALERT_WINDOW allow
```

Al terminar, se recomienda **apagar la depuración** de la tele.

## Estructura

| Carpeta | Qué hay |
|---|---|
| `app/src/main/java/...` | La app: WebView, reproducción en segundo plano, barra flotante y aviso de canción |
| `app/src/main/res/raw/` | Los scripts que dibujan la interfaz encima de music.apple.com |
| `control/` | La mini app "Control Neón" |
| `tools/` | Vista previa del diseño en el navegador de la computadora (`node tools/serve.js`) |

## Créditos

Inspirado en [AMTV (megarohas/apple-music-android-tv)](https://github.com/megarohas/apple-music-android-tv), que mostró la idea de una interfaz para TV encima del reproductor web oficial de Apple, y la solución para que la sesión no se pierda. Neón Música es un proyecto aparte, con su propio código.

## Licencia

El código usa la licencia [MIT](LICENSE). Las fuentes Chakra Petch e Inter usan la SIL Open Font License 1.1 (ver `app/src/main/assets/fonts/`).

---

## English summary

**Neón Música** is an unofficial Android TV app that wraps music.apple.com in a remote-friendly, cyberpunk-styled interface. It keeps playing in the background (optionally over HDMI inputs), supports the remote's media keys, is available in 6 languages (es, en, pt, fr, de, it), and includes a tiny companion app ("Control Neón") that opens a floating playback bar. It also shows an optional "new song" notice in a corner of the screen. It never reads or stores your Apple credentials: sign-in happens on Apple's own page. It is not affiliated with Apple or TCL, it requires your own Apple Music subscription, and it may stop working if Apple changes its site. Inspired by AMTV (megarohas/apple-music-android-tv). Code is MIT-licensed; the bundled fonts are under the SIL OFL 1.1.
