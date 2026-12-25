# Control de Trabajos 2.1

App para llevar el control de placas, fotos y digitales por grupo.
Funciona como **app de Android (APK)** y como **página web**, y guarda todo en el
**Google Drive y Google Sheets de cada persona**.

- Cualquier persona puede entrar con **cualquier cuenta de Google**.
- Cada cuenta **solo ve sus propios datos**: se guardan en el Drive de esa cuenta, en una
  carpeta llamada **“Control de Trabajos”** con una hoja de cálculo y las fotos de las listas.
- La app solo tiene permiso para los archivos que ella misma crea (`drive.file`): no puede
  ver el resto de tu Drive, y nadie más (ni tú como dueño de la app) puede ver los datos de otra cuenta.
- Sin señal también funciona: guarda una copia en el teléfono y sube los cambios cuando vuelve el internet.

> **Tu configuración (ya hecha):**
> - Página: <https://p30878481-cmd.github.io/control-trabajos/>
> - Repositorio: <https://github.com/p30878481-cmd/control-trabajos>
> - ID de cliente web: ya está pegado en `web/config.js`.
> - Paquete de Android: `mx.controltrabajos.app`
> - Llave de firma: `C:\llaves\llave-trabajos.jks`, alias `trabajos`
>   (huella SHA-1 `BF:4A:DD:1A:B4:64:A4:7B:54:CD:2C:0C:61:C0:67:C5:99:71:83:44`).
>   **La llave no viene en este paquete**: solo existe en tu computadora o en tus respaldos.
> - Versiones de la app: se publican en **Releases** de tu repositorio y cada teléfono se actualiza
>   desde ahí. Enlace para instalarla: <https://github.com/p30878481-cmd/control-trabajos/releases/latest/download/app-release.apk>
>
> Si ya tenías todo funcionando, salta a **“Actualizar la app”** más abajo.

```
control-trabajos/
├── web/                  ← la app (la misma para la página y para el APK)
│   ├── config.js         ← aquí pegas tu ID de cliente web (paso 4)
│   ├── app.js            ← pantallas
│   ├── datos.js          ← guardar y sincronizar
│   ├── hoja.js           ← Google Sheets y Drive
│   ├── google.js         ← inicio de sesión con Google
│   └── privacidad.html   ← política de privacidad
├── android/              ← proyecto de Android Studio (abre ESTA carpeta)
├── logo/                 ← el logo nuevo (SVG, PNG 1024 y el ícono de 512 para Play Store)
└── .github/workflows/    ← publica la carpeta web/ en GitHub Pages solo
```

---

## Paso 0 · Antes de borrar la versión anterior: guarda tus datos

La versión anterior guardaba todo en Firebase. Para pasarlo a la nueva:

1. Abre la app o página **anterior** → **Menú** (⋮) → **Descargar todo para Excel (CSV)**.
2. Guarda ese archivo `.csv` (en el teléfono o mándatelo por correo).
3. Al final (paso 6) lo importas en la app nueva.

> La app nueva usa el mismo nombre de paquete (`mx.controltrabajos.app`). Si al instalar
> el APK nuevo dice **“App no instalada”**, desinstala primero la app anterior.

---

## Paso 1 · Subir a GitHub y publicar la página

1. Entra a <https://github.com> → botón **New** (nuevo repositorio).
   - Nombre: por ejemplo `control-trabajos` (o usa tu repositorio anterior y borra los archivos viejos).
   - Puede ser **Public**. (GitHub Pages gratis necesita repositorio público.)
2. Sube **todo el contenido** de esta carpeta (`web`, `android`, `logo`, `.github`, `README.md`, `.gitignore`).
   - La forma más fácil es **GitHub Desktop** (<https://desktop.github.com>): *File › Add local repository*
     → elige esta carpeta → *Publish repository*.
   - Si lo subes arrastrando archivos en la página de GitHub, revisa que se haya subido la carpeta
     **`.github`** (en Mac y Windows a veces está oculta). Si no, créala a mano:
     *Add file › Create new file* → nombre `.github/workflows/pages.yml` → pega el contenido de ese archivo.
3. En el repositorio: **Settings › Pages › Build and deployment › Source** → elige **GitHub Actions**.
4. Ve a la pestaña **Actions**: cuando “Publicar página” tenga palomita verde, tu página queda en:
   - `https://TUUSUARIO.github.io/control-trabajos/` (si el repositorio se llama `control-trabajos`), o
   - `https://TUUSUARIO.github.io/` (si el repositorio se llama `TUUSUARIO.github.io`).

Si usas tu repositorio anterior: borra los archivos viejos (`app.js`, `datos.js`, `firebase-config.js`,
`firestore.rules`, `.well-known`, `_config.yml`, etc.) y cambia **Source** a **GitHub Actions**.

---

## Paso 2 · Google Cloud: proyecto, APIs y pantalla de permiso

Entra a <https://console.cloud.google.com> con **tu** cuenta de Google (la del dueño de la app).

1. **Crear proyecto**: arriba, junto al logo, abre la lista de proyectos → **Proyecto nuevo** →
   nombre `Control de Trabajos` → **Crear**. Asegúrate de que quede seleccionado.
   (Puedes usar el mismo proyecto que ya tenías de Firebase; da igual.)
2. **Activar las APIs**: menú ☰ → **APIs y servicios › Biblioteca**. Busca y pulsa **Habilitar** en:
   - **Google Drive API**
   - **Google Sheets API**
3. **Pantalla de permiso** (se llama **Google Auth Platform**; antes “Pantalla de consentimiento de OAuth”):
   menú ☰ → **Google Auth Platform** → **Comenzar** (*Get started*):
   - Nombre de la app: `Control de Trabajos`. Correo de asistencia: el tuyo.
   - Público (*Audience*): **Externo** (*External*).
   - Información de contacto: tu correo → acepta → **Crear**.
4. **Acceso a los datos** (*Data access*) → **Agregar o quitar permisos** (*Add or remove scopes*) y marca:
   - `.../auth/drive.file` (Ver, editar y crear solo los archivos de Drive que usa esta app)
   - `openid`, `.../auth/userinfo.email`, `.../auth/userinfo.profile`

   → **Actualizar** → **Guardar**. Todos son permisos “no sensibles”: **no necesitas verificación de Google**.
5. **Información de la marca** (*Branding*) — es obligatorio para poder publicar:
   - Página principal de la app: `https://TUUSUARIO.github.io/control-trabajos/`
   - Política de privacidad: `https://TUUSUARIO.github.io/control-trabajos/privacidad.html`
   - Dominios autorizados → **Agregar dominio**: `TUUSUARIO.github.io`
   - **No subas logo** (subir un logo obliga a pasar la verificación de Google). → **Guardar**.
6. **Público** (*Audience*) → **Estado de publicación** → **Publicar app** (*Publish app*) → confirmar.
   Debe decir **En producción** (*In production*).
   - Esto es lo que permite que **cualquier cuenta de Google** pueda entrar.
     Si lo dejas “En prueba”, solo entran los correos que agregues como usuarios de prueba.
   - Si el botón **Publicar app** está gris, falta algo del punto 5.

---

## Paso 3 · Google Cloud: los “clientes” (Web y Android)

Menú ☰ → **Google Auth Platform › Clientes** (*Clients*) → **Crear cliente** (*Create client*).

### 3.1 Cliente para la página web

- Tipo: **Aplicación web** (*Web application*). Nombre: `Página`.
- **Orígenes autorizados de JavaScript** → **Agregar URI**:
  - `https://TUUSUARIO.github.io` ← solo esto: **sin** `/control-trabajos` y **sin** `/` al final.
  - (Opcional, para probar en tu computadora) `http://localhost:8080`
- **URI de redireccionamiento**: déjalo vacío.
- **Crear** → copia el **ID de cliente** (termina en `.apps.googleusercontent.com`). Lo usas en el paso 4.

### 3.2 Cliente para la app de Android

Necesitas la **huella SHA-1** de la llave con la que se firma el APK (cómo sacarla: paso 5.3).

- Tipo: **Android**. Nombre: `Android pruebas`.
- Nombre del paquete: `mx.controltrabajos.app`
- Huella digital del certificado SHA-1: la de tu llave de **pruebas** (debug).
- **Crear**. (No hay que copiar nada: Android lo reconoce solo por el paquete + la huella.)

Cuando hagas el APK final (paso 5.4), crea **otro** cliente Android igual (`Android final`) con
la SHA-1 de tu llave **final** (release). Los dos pueden existir al mismo tiempo.

> Los cambios en Google Cloud pueden tardar de 5 minutos a unas horas en funcionar.

---

## Paso 4 · Pegar el ID de cliente en la página

1. En GitHub abre `web/config.js` → ícono del lápiz ✏️ (*Edit*).
2. Cambia `PEGA_AQUI_TU_ID_DE_CLIENTE.apps.googleusercontent.com` por tu ID del paso 3.1. Ejemplo:
   ```js
   export const GOOGLE_CLIENT_ID = '123456789012-abc123def456.apps.googleusercontent.com';
   ```
3. **Commit changes**. En 1 o 2 minutos la página se vuelve a publicar sola (pestaña **Actions**).
4. Abre tu página → **Continuar con Google** → elige tu cuenta → **marca la casilla de Google Drive** → Continuar.

> El ID de cliente **no es secreto**: puede estar a la vista en GitHub sin problema.

---

## Paso 5 · Android Studio: probar y crear el APK

### 5.1 Abrir el proyecto

1. Instala Android Studio: <https://developer.android.com/studio>.
2. **File › Open** → elige la carpeta **`android`** (la que está dentro de este proyecto, **no** la carpeta principal).
   - El proyecto toma la página de la carpeta `web/` que está al lado, así que **descarga el proyecto completo**.
3. Espera a que termine “Gradle sync” (la primera vez tarda varios minutos y descarga cosas).
   - Si pide instalar “Android SDK Platform 36” u otra cosa, acepta.
   - Si ofrece actualizar el “Android Gradle Plugin” (*Upgrade Assistant*), puedes decir que no.

### 5.2 Probar en tu teléfono

1. En el teléfono: **Ajustes › Acerca del teléfono** → toca 7 veces **Número de compilación**.
   Luego en **Ajustes › Sistema › Opciones de desarrollador** activa **Depuración por USB**.
2. Conecta el teléfono con cable y acepta el aviso “¿Permitir depuración USB?”.
3. En Android Studio elige tu teléfono arriba y pulsa ▶ **Run**.
   (También sirve un emulador que diga **“Google Play”** en la imagen del sistema.)
4. Antes de que funcione **Continuar con Google** necesitas el cliente Android del paso 3.2 con tu SHA-1 de pruebas:

### 5.3 Sacar la huella SHA-1

**Llave de pruebas (debug)** — la que usa ▶ Run:
1. En Android Studio, a la derecha, abre el panel **Gradle** (ícono del elefante).
2. Pulsa **Execute Gradle Task** (ícono de terminal/elefante con flecha) y escribe `signingReport` → Enter.
3. En la ventana de abajo busca `Variant: debug` → copia la línea **SHA1:** (`AA:BB:CC:...`).

**Llave final (release)** — la que creas en el paso 5.4. Con la terminal de tu computadora:

Windows: en Android Studio abre la pestaña **Terminal** (abajo) y pega:
```powershell
& "C:\Program Files\Android\Android Studio\jbr\bin\keytool.exe" "-J-Duser.language=en" -list -v -keystore "C:\llaves\llave-trabajos.jks" -alias trabajos
```

Mac:
```bash
"/Applications/Android Studio.app/Contents/jbr/Contents/Home/bin/keytool" -J-Duser.language=en -list -v -keystore ~/llaves/llave-trabajos.jks -alias trabajos
```

Escribe la contraseña de la llave (no se ve al escribir) y copia la línea **SHA1:** de
*Certificate fingerprints* (no la SHA256).

> `"-J-Duser.language=en"` hace que keytool hable en inglés: en español tiene un fallo y se cierra
> con `MissingFormatArgumentException`. Las comillas son necesarias en PowerShell.

### 5.4 Crear el APK final para instalar

1. **Build › Generate Signed App Bundle or APK…** → **APK** → Next.
2. **Key store path** → **Create new…**:
   - Antes crea la carpeta `C:\llaves` y guárdala ahí: `C:\llaves\llave-trabajos.jks`.
   - Pon contraseña, **Alias** `trabajos`, validez 25 años y tu nombre → OK.
   - **Guarda esa llave y sus contraseñas en un lugar seguro** (no en GitHub). Sin ella no podrás
     actualizar la app encima de la que ya instalaste.
3. Next → elige **release** → **Create**.
4. El APK queda en `android/app/release/app-release.apk`
   (Android Studio muestra un aviso con el enlace **locate**).
5. Saca la SHA-1 de esta llave (paso 5.3) y crea el cliente **Android final** (paso 3.2).
6. Pasa el APK al teléfono (cable, Drive o WhatsApp) y ábrelo, o publícalo en GitHub y comparte el
   enlace (ver **“Actualizar la app”**). Si lo pide, permite **“Instalar apps desconocidas”** para esa app.

> Si algún día la subes a Google Play: Play vuelve a firmar la app con su propia llave.
> Copia la SHA-1 de **Play Console › Integridad de la app › Firma de apps** y crea con ella
> otro cliente Android en Google Cloud.

---

## Actualizar la app (versión nueva)

Desde la versión **2.1** la app se actualiza **desde GitHub**: tú publicas la versión nueva una vez y a
cada persona le aparece en su teléfono **“Actualización disponible”** con el botón **Actualizar**.
Ya no tienes que mandarle el APK a nadie.

> **Solo esta vez (de la 2.0 a la 2.1):** la 2.0 todavía no sabe buscar actualizaciones. Genera la 2.1
> (ya trae `versionCode 3`: en el paso A te saltas el 2), publícala (paso B) y manda a tus personas el
> **enlace para instalarla** que está más abajo. De la 2.1 en adelante, les llega sola.

Android solo instala una actualización encima de la app que ya tienen tus personas si:
**(1)** el paquete es el mismo (`mx.controltrabajos.app`), **(2)** está firmada con **la misma llave**
y **(3)** el número de versión es mayor. Con la misma llave no hay que tocar Google Cloud.

### A. Generar el APK en Android Studio

1. Haz tus cambios (`web/` = pantallas y diseño; `android/` = lo propio del teléfono).
   - Si cambiaste algo directamente en GitHub, primero trae esa versión (ver *Si pierdes tus archivos*).
2. Abre **Gradle Scripts › build.gradle (Module :app)** y sube los números
   (la 2.1 ya viene con `versionCode 3`; para la siguiente):
   ```
   versionCode 4        ← siempre +1
   versionName '2.2'    ← el que verán tus personas
   ```
   Cambia también `VERSION` en `web/ajustes.js` para que la página diga lo mismo.
3. **Build › Generate Signed App Bundle or APK… › APK** → **Choose existing…** →
   `C:\llaves\llave-trabajos.jks`, contraseña y alias `trabajos` (puedes marcar *Remember passwords*).
4. **release** → **Create**. En la carpeta `android\app\release\` quedan los dos archivos que vas a subir:
   - **`app-release.apk`**: la app (unos 13 MB).
   - **`output-metadata.json`**: dice qué versión es; la app lo lee para saber si hay algo nuevo.

   **No les cambies el nombre.** (La carpeta `baselineProfiles` que también aparece no se sube.)

### B. Publicarla en GitHub

1. Abre <https://github.com/p30878481-cmd/control-trabajos/releases/new>
   (o en tu repositorio: **Releases › Draft a new release**).
2. **Choose a tag** → escribe `v` y la versión, por ejemplo `v2.1` → **Create new tag**.
3. **Release title**: por ejemplo `Versión 2.1`. En la descripción puedes poner qué cambió (opcional).
4. Arrastra **los dos archivos** (`app-release.apk` y `output-metadata.json`) al recuadro
   **Attach binaries by dropping them here or selecting them** y espera a que terminen de subir.
5. Deja marcado **Set as the latest release** y pulsa **Publish release**.
6. Sube también a GitHub los archivos que cambiaste de `web/`, para que la página quede igual que la app.

Listo: cuando cada persona abra la app (o regrese a ella), en unos segundos le sale **“Actualización
disponible”** → **Actualizar** → se descarga → Android pregunta si quiere actualizar → **Actualizar**.
Sus datos no se borran. La primera vez, Android pide además permitir que *Control de Trabajos* instale
actualizaciones (**Permitir de esta fuente**); la app explica cómo.

> Android **siempre** pide que la persona toque **Actualizar**: fuera de Google Play ninguna app puede
> instalarse sin preguntar. Si tocan **Después**, queda un aviso en el inicio para hacerlo cuando quieran.
> La app revisa al abrirse y cada 3 horas; también se puede tocar la foto de la cuenta → **Buscar actualización**.

**Enlace para instalarla** (siempre descarga la última versión que publicaste):
<https://github.com/p30878481-cmd/control-trabajos/releases/latest/download/app-release.apk>

Mándalo por WhatsApp a personas nuevas: lo abren, se descarga y lo instalan
(si sale el aviso de *Play Protect*, **Instalar de todas formas**).

**Si algo sale mal, la app lo dice:**

| Mensaje en la app | Qué pasó |
|---|---|
| “no está firmada con la llave de la app” | Subiste el APK de prueba (`app-debug.apk`) o uno firmado con otra llave. Genéralo con **Generate Signed…** y `llave-trabajos.jks`. |
| “no es más nuevo que el que ya tienes” | No subiste `versionCode`, o el APK y el `.json` son de versiones distintas. |
| “le falta el archivo del APK” | Subiste solo `output-metadata.json`, o le cambiaste el nombre al APK. |
| No sale ningún aviso | Revisa que la versión esté publicada (no en *Draft*), marcada como **Latest** y con los dos archivos. |

> **Google Play** (otra opción): ahí las apps se actualizan solas, pero Play no permite que una app se
> instale sus propias versiones, así que para Play habría que quitar esta función (y el permiso
> `REQUEST_INSTALL_PACKAGES`). Además Play vuelve a firmar la app con su propia llave: copia la SHA-1 de
> **Play Console › Integridad de la app › Firma de apps** y crea con ella otro cliente Android en Google Cloud.

---

## Si pierdes tus archivos

- **El proyecto**: está completo en GitHub. Entra a <https://github.com/p30878481-cmd/control-trabajos>
  → botón verde **Code** → **Download ZIP**. (O usa **GitHub Desktop** → *Clone repository*.)
- **La llave (`.jks`)**: **no está en GitHub** y nadie puede recuperarla. Respáldala en una USB y en tu
  Drive privado, con sus contraseñas anotadas. Si la pierdes:
  1. Crea una llave nueva (paso 5.4) y saca su SHA-1 (paso 5.3).
  2. En Google Cloud › **Clientes** crea otro cliente **Android** con esa SHA-1.
  3. Sube `versionCode`, genera el APK y pide a todos **desinstalar la app anterior** e instalar la nueva
     con el enlace de descarga (con otra llave la actualización automática no puede instalarla encima).
     Sus datos no se pierden: están en su Google Drive.

## Editar los archivos en Visual Studio Code

- **Página (`web/`)**: en Visual Studio Code → **File › Open Folder** → elige la carpeta principal
  (`control-trabajos`). Edita `web/…` y súbelo a GitHub; la página se publica sola.
- **App de Android**: se abre con **Android Studio** (carpeta `android`), no con Visual Studio.

---

## Paso 6 · Usar la app

- **Primera vez**: **Continuar con Google** → elige la cuenta → marca el permiso de **Google Drive**.
  La app crea en el Drive de esa cuenta la carpeta **Control de Trabajos** con:
  - la hoja **“Control de Trabajos · Datos”** (pestañas **Grupos** y **Trabajos**), y
  - la carpeta **Fotos de listas** (las fotos que tomas con “Foto de la lista”).
- **Agregar rápido**: en el inicio, el botón azul **Agregar** → elige **placa, digital o foto** → elige el
  grupo (o **Crear grupo nuevo**) y te lleva directo a escribir, dictar o tomar la foto de los nombres.
- **Pasar tus datos anteriores**: toca tu foto (arriba a la derecha) → **Importar CSV de la versión
  anterior** → elige el archivo del paso 0.
- **Otra cuenta**: toca tu foto → **Cerrar sesión** → entra con la otra cuenta. Cada una tiene su propia
  hoja y no ve la de las demás.
- **Página web**: entra con la misma cuenta y ves los mismos datos. Por seguridad del navegador, cada vez
  que abres la página hay que tocar **Conectar** para guardar en Drive (los datos se ven desde antes).
- **Puedes ver y editar la hoja en Google Sheets** (toca tu foto → **Abrir mi hoja en Google Sheets**):
  - No cambies los títulos de la primera fila ni los nombres de las pestañas.
  - Puedes agregar filas: la app les pone ID y las acomoda en su grupo (por la columna *Grupo*).
  - Si borras una fila en la hoja, también se borra en la app.
- **Sin señal**: sigue trabajando; el punto junto a tu foto indica que hay cambios por subir.

---

## Problemas comunes

| Mensaje o problema | Solución |
|---|---|
| **“Google rechazó la app”** o error **10 / DEVELOPER_ERROR** en Android | El cliente Android (paso 3.2) no coincide: revisa el paquete `mx.controltrabajos.app` y la SHA-1 de la llave con que firmaste (debug para ▶ Run, release para el APK final). Ambos clientes deben estar en el **mismo proyecto** que tiene activadas las APIs. Espera unos minutos. |
| **“Google no reconoce esta página”**, `origin_mismatch` o `invalid_client` en la web | En el cliente web (paso 3.1), el origen debe ser exactamente `https://TUUSUARIO.github.io` (sin ruta y sin `/` final), y el ID en `web/config.js` debe ser de ese cliente. |
| **“Acceso bloqueado”** / `access_denied` / “la app no completó la verificación” | La app sigue **En prueba**: en **Público** pulsa **Publicar app** (paso 2.6). |
| **“Activa la API de Google Drive / Sheets”** | Habilita las dos APIs del paso 2.2 en el **mismo** proyecto. |
| **“Para guardar tus datos, marca la casilla de Google Drive”** | Al entrar, marca la casilla del permiso de Drive. |
| La web dice **“El navegador bloqueó la ventana”** | Permite ventanas emergentes para tu página. |
| **“Este teléfono no tiene dictado por voz”** | Instala o actualiza la app **Google** / “Servicios de voz de Google”, o usa el micrófono del teclado. |
| **“App no instalada”** | Desinstala la app anterior (o la que firmaste con otra llave) y vuelve a instalar. Tus datos están en Drive. |
| La página sigue mostrando la versión vieja | Recarga la página 2 veces (la versión nueva reemplaza la copia guardada). |

---

## Qué se corrigió de la versión anterior

1. **Datos mezclados entre cuentas**: todas las cuentas permitidas escribían en la misma ruta de Firestore
   (`negocio/datos/grupos`), y las demás cuentas recibían “Sin permiso”. Ahora cada cuenta tiene sus datos
   en su propio Drive y cualquier cuenta de Google puede entrar.
2. **La app se quedaba en blanco en iPhone con iOS anterior a 16.4**: una expresión regular (*lookbehind*)
   en `lista.js` rompía todo el código. Se reescribió.
3. **Inicio de sesión que fallaba dentro de la app de Android**: el inicio con ventana/redirección de Firebase
   no funciona bien dentro de una TWA ni con `github.io` (bloqueo de almacenamiento de terceros). Ahora Android
   usa las cuentas de Google del propio teléfono.
4. **La app de Android mostraba la barra de direcciones de Chrome** porque `assetlinks.json` tenía datos de
   ejemplo. La app nueva no depende de eso: la página va dentro del APK.
5. **Fechas que se borraban mientras las escribías**: la lista se redibujaba con cada cambio interno de
   Firestore (`includeMetadataChanges`), cerrando el calendario abierto.
6. **Pantalla en blanco con direcciones mal formadas** (`decodeURIComponent` sin protección).

Además: rediseño completo según el PDF, logo nuevo, dictado de nombres, leer nombres desde una foto,
detección de repetidos, búsqueda con filtros, modo oscuro, funciona sin señal y cola de cambios pendientes.

---

## Para programadores

- La página es HTML/CSS/JavaScript sin compilación (módulos ES). Para probarla en tu computadora:
  `cd web && python3 -m http.server 8080` y abre `http://localhost:8080`.
- La app de Android (Java) carga `web/` desde el APK con `WebViewAssetLoader`
  (`https://appassets.androidplatform.net/assets/index.html`) y expone el puente `AndroidApp`
  (`entrar`, `token`, `salir`, `dictar`, `leerFoto`, `abrir`, `listo`, `version`, `buscarActualizacion`,
  `actualizar`, `permisoInstalar`); las respuestas regresan con `window.__nativo(id, resultado)` y el avance
  de una actualización con `window.__actualizacion({fase, …})`.
- Actualizaciones: la app lee `output-metadata.json` de
  `https://github.com/<cuenta>/<repo>/releases/latest/download/` (`ACTUALIZACIONES` en `app/build.gradle`).
  Si su `versionCode` es mayor, descarga el APK que indica `outputFile`, revisa paquete, versión y firma,
  y lo abre con el instalador de Android (`ACTION_VIEW` + `FileProvider`).
- Inicio de sesión en Android: `Identity.getAuthorizationClient()` (Google Play services) con los permisos
  `drive.file openid email profile`. En la web: Google Identity Services (token de acceso).
- Datos: copia local por cuenta en `localStorage` + sincronización con la hoja (gana el cambio más reciente
  de cada registro, comparando la columna *Actualizado*).
- Versión 2.1 · Android: minSdk 26 (Android 8.0), targetSdk 36, Android Gradle Plugin 8.13.2, Gradle 8.14.3.
  El APK final (*release*) lleva solo arm64-v8a y armeabi-v7a; el de pruebas también x86_64 para el emulador.
