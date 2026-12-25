package mx.controltrabajos.app;

import android.accounts.Account;
import android.annotation.SuppressLint;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.pm.Signature;
import android.content.pm.SigningInfo;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Matrix;
import android.graphics.Rect;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.SystemClock;
import android.provider.Settings;
import android.speech.RecognizerIntent;
import android.util.Base64;
import android.view.ViewGroup;
import android.webkit.JavascriptInterface;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;

import androidx.activity.ComponentActivity;
import androidx.activity.EdgeToEdge;
import androidx.activity.OnBackPressedCallback;
import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.IntentSenderRequest;
import androidx.activity.result.PickVisualMediaRequest;
import androidx.activity.result.contract.ActivityResultContracts;
import androidx.core.content.FileProvider;
import androidx.core.content.pm.PackageInfoCompat;
import androidx.core.graphics.Insets;
import androidx.core.splashscreen.SplashScreen;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.exifinterface.media.ExifInterface;
import androidx.webkit.WebViewAssetLoader;

import com.google.android.gms.auth.api.identity.AuthorizationClient;
import com.google.android.gms.auth.api.identity.AuthorizationRequest;
import com.google.android.gms.auth.api.identity.AuthorizationResult;
import com.google.android.gms.auth.api.identity.ClearTokenRequest;
import com.google.android.gms.auth.api.identity.Identity;
import com.google.android.gms.common.Scopes;
import com.google.android.gms.common.api.ApiException;
import com.google.android.gms.common.api.CommonStatusCodes;
import com.google.android.gms.common.api.Scope;
import com.google.android.gms.tasks.Tasks;
import com.google.mlkit.vision.common.InputImage;
import com.google.mlkit.vision.text.Text;
import com.google.mlkit.vision.text.TextRecognition;
import com.google.mlkit.vision.text.TextRecognizer;
import com.google.mlkit.vision.text.latin.TextRecognizerOptions;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Comparator;
import java.util.List;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;

/**
 * Control de Trabajos para Android.
 *
 * Muestra la página de la carpeta web/ (empacada dentro del APK) y le da lo que solo
 * Android puede hacer, por medio del puente "AndroidApp":
 *  - entrar / token / salir: cuentas de Google del teléfono y permiso para Google Drive.
 *    Cada cuenta solo ve los archivos que la app creó en SU propio Drive.
 *  - dictar: dictado por voz de Google.
 *  - leerFoto: toma o elige una foto y lee los nombres (sin internet, con ML Kit).
 *  - abrir: abre un enlace en la app que corresponda (Sheets, Drive, navegador).
 *  - listo: la página ya se dibujó (se quita la pantalla de inicio).
 *  - version / buscarActualizacion / actualizar / permisoInstalar: versiones nuevas publicadas
 *    en GitHub (Releases). Ver "Versión nueva desde GitHub" más abajo.
 * Cada respuesta regresa a la página con window.__nativo(id, resultado).
 */
public class MainActivity extends ComponentActivity {

    private static final String DOMINIO = "appassets.androidplatform.net";
    private static final String INICIO = "https://" + DOMINIO + "/assets/index.html";
    // drive.file: la app solo puede ver los archivos que ella misma creó en el Drive de cada cuenta.
    private static final List<Scope> PERMISOS = Arrays.asList(
            new Scope("https://www.googleapis.com/auth/drive.file"),
            new Scope(Scopes.OPEN_ID),
            new Scope(Scopes.EMAIL),
            new Scope(Scopes.PROFILE));

    private WebView web;
    private WebViewAssetLoader cargador;
    private volatile boolean paginaLista = false;
    private long abiertaEn;

    private final ExecutorService hilo = Executors.newSingleThreadExecutor();
    private TextRecognizer lector;

    // Quién espera respuesta de cada ventana (id de la página).
    private String idAutorizar;
    private String idDictado;
    private String idFoto;
    private Uri fotoUri;
    private ValueCallback<Uri[]> alElegirArchivo;

    private ActivityResultLauncher<IntentSenderRequest> lanzarAutorizar;
    private ActivityResultLauncher<Intent> lanzarDictado;
    private ActivityResultLauncher<Uri> lanzarCamara;
    private ActivityResultLauncher<PickVisualMediaRequest> lanzarGaleria;
    private ActivityResultLauncher<Intent> lanzarArchivo;

    // Versión nueva desde GitHub.
    private final ExecutorService red = Executors.newSingleThreadExecutor();
    private final AtomicBoolean descargando = new AtomicBoolean(false);
    private volatile File apkListo;          // versión nueva ya descargada y revisada
    private boolean visible = false;
    private boolean instalarAlVolver = false;

    @Override
    protected void onCreate(Bundle guardado) {
        SplashScreen inicio = SplashScreen.installSplashScreen(this);
        super.onCreate(guardado);
        abiertaEn = SystemClock.uptimeMillis();
        // El logo se queda hasta que la página avisa que está lista (máximo 2.5 segundos).
        inicio.setKeepOnScreenCondition(() -> !paginaLista && SystemClock.uptimeMillis() - abiertaEn < 2500);
        EdgeToEdge.enable(this);
        registrarVentanas();

        FrameLayout raiz = new FrameLayout(this);
        raiz.setBackgroundColor(getColor(R.color.fondo));
        web = new WebView(this);
        web.setBackgroundColor(getColor(R.color.fondo));
        raiz.addView(web, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        setContentView(raiz);

        // Deja espacio para la barra de estado, la barra de navegación y el teclado.
        ViewCompat.setOnApplyWindowInsetsListener(raiz, (v, insets) -> {
            Insets m = insets.getInsets(WindowInsetsCompat.Type.systemBars()
                    | WindowInsetsCompat.Type.displayCutout()
                    | WindowInsetsCompat.Type.ime());
            v.setPadding(m.left, m.top, m.right, m.bottom);
            return WindowInsetsCompat.CONSUMED;
        });

        prepararWeb();

        String url = guardado != null ? guardado.getString("url") : null;
        if (guardado != null) {
            String f = guardado.getString("foto");
            if (f != null) fotoUri = Uri.parse(f);
        }
        if (url == null || !url.startsWith("https://" + DOMINIO + "/")) url = INICIO;
        web.loadUrl(url);

        // Botón "atrás": primero cierra la ventana abierta en la página, luego regresa de pantalla.
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                web.evaluateJavascript("(window.__atras && window.__atras()) === true", v -> {
                    if ("true".equals(v)) return;
                    if (web.canGoBack()) web.goBack();
                    else moveTaskToBack(true);
                });
            }
        });
    }

    @SuppressLint("SetJavaScriptEnabled")
    private void prepararWeb() {
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);           // datos guardados en el teléfono (localStorage)
        s.setAllowFileAccess(false);
        s.setJavaScriptCanOpenWindowsAutomatically(false);
        s.setSupportMultipleWindows(false);
        s.setMediaPlaybackRequiresUserGesture(true);
        if ((getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0) {
            WebView.setWebContentsDebuggingEnabled(true);  // chrome://inspect (solo en pruebas)
        }

        // Los archivos de web/ se sirven como https://appassets.androidplatform.net/assets/...
        cargador = new WebViewAssetLoader.Builder()
                .addPathHandler("/assets/", new WebViewAssetLoader.AssetsPathHandler(this))
                .build();

        web.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
                return cargador.shouldInterceptRequest(r.getUrl());
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                Uri u = r.getUrl();
                if (DOMINIO.equals(u.getHost()) && "https".equals(u.getScheme())) return false;
                abrirFuera(u);  // cualquier otra dirección se abre fuera de la app
                return true;
            }

            @Override
            public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) {
                // La página se cerró (poca memoria): se vuelve a abrir la app.
                ViewGroup padre = (ViewGroup) v.getParent();
                if (padre != null) padre.removeView(v);
                v.destroy();
                if (v == web) {
                    web = null;
                    recreate();
                }
                return true;
            }
        });

        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams p) {
                if (alElegirArchivo != null) alElegirArchivo.onReceiveValue(null);
                alElegirArchivo = cb;
                boolean soloImagenes = false;
                String[] acepta = p.getAcceptTypes();
                if (acepta != null && acepta.length > 0) {
                    soloImagenes = true;
                    for (String a : acepta) if (!a.trim().startsWith("image/")) soloImagenes = false;
                }
                Intent i = new Intent(Intent.ACTION_GET_CONTENT);
                i.addCategory(Intent.CATEGORY_OPENABLE);
                i.setType(soloImagenes ? "image/*" : "*/*");  // los CSV no siempre traen su tipo
                try {
                    lanzarArchivo.launch(i);
                } catch (ActivityNotFoundException e) {
                    alElegirArchivo = null;
                    cb.onReceiveValue(null);
                }
                return true;
            }
        });

        web.addJavascriptInterface(new Puente(), "AndroidApp");
    }

    private void registrarVentanas() {
        lanzarAutorizar = registerForActivityResult(
                new ActivityResultContracts.StartIntentSenderForResult(), res -> {
                    String id = idAutorizar;
                    idAutorizar = null;
                    if (id == null) return;
                    if (res.getData() == null) {
                        responder(id, error("cancelado"));
                        return;
                    }
                    try {
                        AuthorizationResult r = cliente().getAuthorizationResultFromIntent(res.getData());
                        responderToken(id, r);
                    } catch (ApiException e) {
                        responder(id, error(res.getResultCode() == RESULT_OK ? codigo(e) : codigoCancelado(e)));
                    }
                });

        lanzarDictado = registerForActivityResult(
                new ActivityResultContracts.StartActivityForResult(), res -> {
                    String id = idDictado;
                    idDictado = null;
                    if (id == null) return;
                    ArrayList<String> l = res.getData() == null ? null
                            : res.getData().getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS);
                    if (res.getResultCode() == RESULT_OK && l != null && !l.isEmpty()) {
                        responder(id, objeto("texto", l.get(0)));
                    } else {
                        responder(id, error("cancelado"));
                    }
                });

        lanzarCamara = registerForActivityResult(new ActivityResultContracts.TakePicture(), ok -> {
            String id = idFoto;
            idFoto = null;
            if (id == null) return;
            if (Boolean.TRUE.equals(ok) && fotoUri != null) procesarFoto(id, fotoUri);
            else responder(id, error("cancelado"));
        });

        lanzarGaleria = registerForActivityResult(new ActivityResultContracts.PickVisualMedia(), uri -> {
            String id = idFoto;
            idFoto = null;
            if (id == null) return;
            if (uri != null) procesarFoto(id, uri);
            else responder(id, error("cancelado"));
        });

        lanzarArchivo = registerForActivityResult(
                new ActivityResultContracts.StartActivityForResult(), res -> {
                    ValueCallback<Uri[]> cb = alElegirArchivo;
                    alElegirArchivo = null;
                    if (cb != null) {
                        cb.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(
                                res.getResultCode(), res.getData()));
                    }
                });
    }

    // ------------------------------------------------------------------
    // Puente con la página
    // ------------------------------------------------------------------
    private class Puente {
        /** Muestra las cuentas de Google del teléfono y pide permiso para Drive. */
        @JavascriptInterface
        public void entrar(String id, String json) {
            runOnUiThread(() -> autorizar(id, null, true));
        }

        /** Token nuevo para la cuenta con la que ya se entró (sin preguntar, si se puede). */
        @JavascriptInterface
        public void token(String id, String json) {
            JSONObject d = leer(json);
            String correo = d.optString("correo", "");
            String anterior = d.optString("anterior", "");
            runOnUiThread(() -> {
                if (anterior.isEmpty()) {
                    autorizar(id, correo, false);
                } else {
                    // El token anterior ya no sirve: se olvida para que Google dé uno nuevo.
                    cliente().clearToken(ClearTokenRequest.builder().setToken(anterior).build())
                            .addOnCompleteListener(t -> autorizar(id, correo, false));
                }
            });
        }

        /** Cerrar sesión: olvida el token. La próxima vez se vuelve a elegir cuenta. */
        @JavascriptInterface
        public void salir(String id, String json) {
            String t = leer(json).optString("token", "");
            runOnUiThread(() -> {
                if (t.isEmpty()) {
                    responder(id, new JSONObject());
                    return;
                }
                cliente().clearToken(ClearTokenRequest.builder().setToken(t).build())
                        .addOnCompleteListener(x -> responder(id, new JSONObject()));
            });
        }

        @JavascriptInterface
        public void dictar(String id, String json) {
            runOnUiThread(() -> {
                Intent i = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
                i.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
                i.putExtra(RecognizerIntent.EXTRA_LANGUAGE, "es-MX");
                i.putExtra(RecognizerIntent.EXTRA_PROMPT, "Di los nombres. Di “siguiente” entre uno y otro.");
                if (idDictado != null) responder(idDictado, error("cancelado"));
                idDictado = id;
                try {
                    lanzarDictado.launch(i);
                } catch (ActivityNotFoundException e) {
                    idDictado = null;
                    responder(id, error("sin-reconocedor"));
                }
            });
        }

        @JavascriptInterface
        public void leerFoto(String id, String json) {
            String origen = leer(json).optString("origen", "galeria");
            runOnUiThread(() -> {
                if (idFoto != null) responder(idFoto, error("cancelado"));
                idFoto = id;
                try {
                    if ("camara".equals(origen)) {
                        File carpeta = new File(getCacheDir(), "fotos");
                        //noinspection ResultOfMethodCallIgnored
                        carpeta.mkdirs();
                        File f = new File(carpeta, "lista.jpg");
                        //noinspection ResultOfMethodCallIgnored
                        f.delete();
                        fotoUri = FileProvider.getUriForFile(MainActivity.this, getPackageName() + ".fotos", f);
                        lanzarCamara.launch(fotoUri);
                    } else {
                        lanzarGaleria.launch(new PickVisualMediaRequest.Builder()
                                .setMediaType(ActivityResultContracts.PickVisualMedia.ImageOnly.INSTANCE)
                                .build());
                    }
                } catch (ActivityNotFoundException e) {
                    idFoto = null;
                    responder(id, error("este teléfono no tiene app de cámara"));
                } catch (Exception e) {
                    idFoto = null;
                    responder(id, error("no se pudo abrir la cámara"));
                }
            });
        }

        @JavascriptInterface
        public void abrir(String url) {
            runOnUiThread(() -> abrirFuera(Uri.parse(url)));
        }

        @JavascriptInterface
        public void listo() {
            paginaLista = true;
        }

        /** Versión de esta app (versionName de build.gradle). */
        @JavascriptInterface
        public String version() {
            return BuildConfig.VERSION_NAME;
        }

        /** ¿Hay una versión nueva publicada en GitHub? */
        @JavascriptInterface
        public void buscarActualizacion(String id, String json) {
            red.execute(() -> responder(id, revisarVersion()));
        }

        /** Descarga la versión nueva y abre el instalador. El avance llega a window.__actualizacion. */
        @JavascriptInterface
        public void actualizar(String id, String json) {
            if (!descargando.compareAndSet(false, true)) {
                responder(id, error("ocupado"));
                return;
            }
            responder(id, new JSONObject());
            red.execute(MainActivity.this::descargarVersion);
        }

        /** Abre el ajuste de Android "Instalar apps desconocidas" de esta app. */
        @JavascriptInterface
        public void permisoInstalar(String id, String json) {
            runOnUiThread(MainActivity.this::abrirPermisoInstalar);
            responder(id, new JSONObject());
        }
    }

    // ------------------------------------------------------------------
    // Cuenta de Google y permiso para Drive
    // ------------------------------------------------------------------
    private AuthorizationClient cliente() {
        return Identity.getAuthorizationClient(this);
    }

    private void autorizar(String id, String correo, boolean elegirCuenta) {
        AuthorizationRequest.Builder b = AuthorizationRequest.builder().setRequestedScopes(PERMISOS);
        if (elegirCuenta) b.setPrompt(AuthorizationRequest.Prompt.SELECT_ACCOUNT);
        else if (correo != null && !correo.isEmpty()) b.setAccount(new Account(correo, "com.google"));
        AuthorizationRequest pedido;
        try {
            pedido = b.build();
        } catch (Exception e) {
            responder(id, error("otro"));
            return;
        }
        cliente().authorize(pedido)
                .addOnSuccessListener(r -> {
                    if (r.hasResolution() && r.getPendingIntent() != null) {
                        // Google necesita mostrar una ventana (elegir cuenta o dar permiso).
                        if (idAutorizar != null) responder(idAutorizar, error("cancelado"));
                        idAutorizar = id;
                        try {
                            lanzarAutorizar.launch(new IntentSenderRequest.Builder(
                                    r.getPendingIntent().getIntentSender()).build());
                        } catch (Exception e) {
                            idAutorizar = null;
                            responder(id, error("otro"));
                        }
                    } else {
                        responderToken(id, r);
                    }
                })
                .addOnFailureListener(e -> responder(id, error(codigo(e))));
    }

    private void responderToken(String id, AuthorizationResult r) {
        String t = r.getAccessToken();
        if (t == null || t.isEmpty()) {
            responder(id, error("sin-token"));
            return;
        }
        List<String> permisos = r.getGrantedScopes();
        JSONObject o = new JSONObject();
        try {
            o.put("token", t);
            o.put("scope", permisos == null ? "" : String.join(" ", permisos));
            // Google guarda el token un rato; se pide otro antes de que venza.
            o.put("expires_in", 1800);
        } catch (JSONException ignorado) { /* no pasa */ }
        responder(id, o);
    }

    private static String codigo(Exception e) {
        if (e instanceof ApiException) {
            int c = ((ApiException) e).getStatusCode();
            if (c == CommonStatusCodes.NETWORK_ERROR) return "sin-red";
            if (c == CommonStatusCodes.DEVELOPER_ERROR) return "config";
            if (c == CommonStatusCodes.CANCELED || c == 12501) return "cancelado";
            return "error " + c;
        }
        return "otro";
    }

    private static String codigoCancelado(ApiException e) {
        String c = codigo(e);
        return "config".equals(c) || "sin-red".equals(c) ? c : "cancelado";
    }

    // ------------------------------------------------------------------
    // Foto de la lista: leer los nombres con ML Kit (dentro del teléfono)
    // ------------------------------------------------------------------
    private void procesarFoto(String id, Uri uri) {
        hilo.execute(() -> {
            Bitmap foto = null;
            try {
                foto = abrirImagen(uri, 2400);
                if (foto == null) {
                    responder(id, error("no se pudo abrir la imagen"));
                    return;
                }
                if (lector == null) lector = TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS);
                Text texto = Tasks.await(lector.process(InputImage.fromBitmap(foto, 0)), 60, TimeUnit.SECONDS);
                JSONArray lineas = new JSONArray();
                for (String f : filas(texto)) lineas.put(f);
                JSONObject r = new JSONObject();
                r.put("lineas", lineas);
                r.put("imagen", jpegBase64(foto, 1600, 82));  // copia para guardar en Drive
                responder(id, r);
            } catch (OutOfMemoryError e) {
                responder(id, error("la foto es demasiado grande"));
            } catch (LinkageError e) {
                responder(id, error("este teléfono no puede leer fotos"));
            } catch (Exception e) {
                responder(id, error("no se pudo leer el texto"));
            } finally {
                if (foto != null) foto.recycle();
            }
        });
    }

    private Bitmap abrirImagen(Uri uri, int maximo) throws Exception {
        BitmapFactory.Options medidas = new BitmapFactory.Options();
        medidas.inJustDecodeBounds = true;
        try (InputStream in = getContentResolver().openInputStream(uri)) {
            BitmapFactory.decodeStream(in, null, medidas);
        }
        if (medidas.outWidth <= 0 || medidas.outHeight <= 0) return null;
        int muestra = 1;
        while (Math.max(medidas.outWidth, medidas.outHeight) / (muestra * 2) >= maximo) muestra *= 2;
        BitmapFactory.Options o = new BitmapFactory.Options();
        o.inSampleSize = muestra;
        Bitmap b;
        try (InputStream in = getContentResolver().openInputStream(uri)) {
            b = BitmapFactory.decodeStream(in, null, o);
        }
        if (b == null) return null;
        int grados = 0;
        try (InputStream in = getContentResolver().openInputStream(uri)) {
            if (in != null) grados = new ExifInterface(in).getRotationDegrees();
        } catch (Exception ignorado) { /* sin datos de giro */ }
        float escala = Math.min(1f, (float) maximo / Math.max(b.getWidth(), b.getHeight()));
        if (grados != 0 || escala < 1f) {
            Matrix m = new Matrix();
            m.postScale(escala, escala);
            m.postRotate(grados);
            Bitmap r = Bitmap.createBitmap(b, 0, 0, b.getWidth(), b.getHeight(), m, true);
            if (r != b) b.recycle();
            b = r;
        }
        return b;
    }

    /** Junta los pedazos de texto que están a la misma altura (por ejemplo "nombre  color"). */
    private static List<String> filas(Text texto) {
        List<Text.Line> lineas = new ArrayList<>();
        List<String> sinCaja = new ArrayList<>();
        for (Text.TextBlock bloque : texto.getTextBlocks()) {
            for (Text.Line l : bloque.getLines()) {
                if (l.getText().trim().isEmpty()) continue;
                if (l.getBoundingBox() == null) sinCaja.add(l.getText().trim());
                else lineas.add(l);
            }
        }
        lineas.sort(Comparator.comparingDouble(l -> l.getBoundingBox().exactCenterY()));
        List<List<Text.Line>> grupos = new ArrayList<>();
        List<Float> centros = new ArrayList<>();
        List<Float> alturas = new ArrayList<>();
        for (Text.Line l : lineas) {
            Rect c = l.getBoundingBox();
            float cy = c.exactCenterY();
            float h = Math.max(1, c.height());
            int k = grupos.size() - 1;
            if (k >= 0 && Math.abs(cy - centros.get(k)) < 0.5f * Math.min(h, alturas.get(k))) {
                List<Text.Line> g = grupos.get(k);
                g.add(l);
                centros.set(k, (centros.get(k) * (g.size() - 1) + cy) / g.size());
                alturas.set(k, Math.max(alturas.get(k), h));
            } else {
                List<Text.Line> g = new ArrayList<>();
                g.add(l);
                grupos.add(g);
                centros.add(cy);
                alturas.add(h);
            }
        }
        List<String> salida = new ArrayList<>();
        for (List<Text.Line> g : grupos) {
            g.sort(Comparator.comparingInt(l -> l.getBoundingBox().left));
            StringBuilder sb = new StringBuilder();
            for (Text.Line l : g) {
                if (sb.length() > 0) sb.append(' ');
                sb.append(l.getText().trim());
            }
            salida.add(sb.toString());
        }
        salida.addAll(sinCaja);
        return salida;
    }

    private static String jpegBase64(Bitmap b, int maximo, int calidad) {
        Bitmap chica = b;
        float escala = Math.min(1f, (float) maximo / Math.max(b.getWidth(), b.getHeight()));
        if (escala < 1f) {
            chica = Bitmap.createScaledBitmap(b, Math.round(b.getWidth() * escala),
                    Math.round(b.getHeight() * escala), true);
        }
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        chica.compress(Bitmap.CompressFormat.JPEG, calidad, out);
        if (chica != b) chica.recycle();
        return Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP);
    }

    // ------------------------------------------------------------------
    // Versión nueva desde GitHub
    // En "Releases" de GitHub se publican los dos archivos que genera Android Studio al crear el
    // APK firmado: app-release.apk y output-metadata.json (dice qué versión es ese APK).
    // La app lee output-metadata.json de la última versión publicada; si su versionCode es mayor
    // que el de esta app, ofrece actualizar: descarga el APK, revisa que sea esta misma app,
    // más nueva y firmada con la misma llave, y abre el instalador de Android.
    // ------------------------------------------------------------------
    private static final String METADATOS = "output-metadata.json";

    /** Lo que dice output-metadata.json: número de versión, nombre y archivo del APK. */
    private static final class Publicada {
        long codigo;
        String nombre;
        String archivo;
    }

    /** Un problema que la página explica con palabras (otra llave, falta el APK, etc.). */
    private static final class Problema extends Exception {
        final String codigo;

        Problema(String codigo) {
            super(codigo);
            this.codigo = codigo;
        }
    }

    private JSONObject revisarVersion() {
        JSONObject r = new JSONObject();
        try {
            Publicada p = leerPublicada();
            boolean hay = p != null && p.codigo > BuildConfig.VERSION_CODE;
            File listo = hay ? apkDescargado(p) : null;
            if (!descargando.get()) borrarDescargas(listo);
            r.put("hay", hay);
            r.put("listo", listo != null);
            r.put("instalada", BuildConfig.VERSION_CODE);
            r.put("nombreInstalada", BuildConfig.VERSION_NAME);
            if (p != null) {
                r.put("codigo", p.codigo);
                r.put("nombre", p.nombre);
            }
            return r;
        } catch (Problema e) {
            return error(e.codigo);
        } catch (IOException e) {
            return error("sin-red");
        } catch (JSONException | RuntimeException e) {
            return error("otro");
        }
    }

    private void descargarVersion() {
        try {
            Publicada p = leerPublicada();
            if (p == null || p.codigo <= BuildConfig.VERSION_CODE) throw new Problema("al-dia");
            File apk = apkDescargado(p);
            if (apk == null) {
                borrarDescargas(null);
                File parcial = new File(carpetaDescargas(), "descarga.tmp");
                descargar(BuildConfig.ACTUALIZACIONES + p.archivo, parcial);
                avisarAct("revisando", null);
                String problema = problemaDelApk(parcial);
                if (problema != null) {
                    //noinspection ResultOfMethodCallIgnored
                    parcial.delete();
                    throw new Problema(problema);
                }
                apk = apkDe(p);
                if (!parcial.renameTo(apk)) throw new Problema("espacio");
            }
            apkListo = apk;
            runOnUiThread(this::instalar);
        } catch (Problema e) {
            avisarAct("error", objeto("error", e.codigo));
        } catch (IOException e) {
            String m = String.valueOf(e.getMessage());
            avisarAct("error", objeto("error", m.contains("ENOSPC") ? "espacio" : "sin-red"));
        } catch (RuntimeException e) {
            avisarAct("error", objeto("error", "otro"));
        } finally {
            descargando.set(false);
        }
    }

    /** Lee output-metadata.json de la última versión publicada. null si todavía no hay ninguna. */
    private Publicada leerPublicada() throws IOException, Problema {
        String texto;
        HttpURLConnection c = conexion(BuildConfig.ACTUALIZACIONES + METADATOS);
        try {
            int estado = c.getResponseCode();
            if (estado == HttpURLConnection.HTTP_NOT_FOUND) return null;
            if (estado != HttpURLConnection.HTTP_OK) throw new Problema("servidor");
            try (InputStream in = c.getInputStream()) {
                texto = leerTexto(in, 512 * 1024);
            }
        } finally {
            c.disconnect();
        }
        try {
            JSONObject j = new JSONObject(texto);
            if (!getPackageName().equals(j.optString("applicationId", getPackageName()))) {
                throw new Problema("otra-app");
            }
            JSONArray elementos = j.optJSONArray("elements");
            for (int i = 0; elementos != null && i < elementos.length(); i++) {
                JSONObject e = elementos.optJSONObject(i);
                if (e == null) continue;
                Publicada p = new Publicada();
                p.codigo = e.optLong("versionCode", 0);
                p.nombre = e.optString("versionName", "");
                p.archivo = e.optString("outputFile", "");
                if (p.codigo > 0 && p.archivo.matches("[A-Za-z0-9._-]+\\.apk")) return p;
            }
        } catch (JSONException e) {
            // abajo
        }
        throw new Problema("metadatos");
    }

    private void descargar(String direccion, File destino) throws IOException, Problema {
        HttpURLConnection c = conexion(direccion);
        try {
            int estado = c.getResponseCode();
            if (estado == HttpURLConnection.HTTP_NOT_FOUND) throw new Problema("sin-apk");
            if (estado != HttpURLConnection.HTTP_OK) throw new Problema("servidor");
            long total = c.getContentLengthLong();
            if (total > 0 && carpetaDescargas().getUsableSpace() < total + 20L * 1024 * 1024) {
                throw new Problema("espacio");
            }
            long hecho = 0;
            long ultimo = 0;
            avisarDescarga(0, total);
            try (InputStream in = c.getInputStream(); OutputStream out = new FileOutputStream(destino)) {
                byte[] b = new byte[64 * 1024];
                int n;
                while ((n = in.read(b)) != -1) {
                    out.write(b, 0, n);
                    hecho += n;
                    long ahora = SystemClock.uptimeMillis();
                    if (ahora - ultimo > 200) {
                        ultimo = ahora;
                        avisarDescarga(hecho, total);
                    }
                }
            }
            if (total > 0 && hecho != total) throw new IOException("descarga incompleta");
            avisarDescarga(hecho, hecho);
        } finally {
            c.disconnect();
        }
    }

    private static HttpURLConnection conexion(String direccion) throws IOException {
        HttpURLConnection c = (HttpURLConnection) URI.create(direccion).toURL().openConnection();
        c.setConnectTimeout(15000);
        c.setReadTimeout(30000);
        c.setUseCaches(false);
        c.setInstanceFollowRedirects(true);  // GitHub manda a otra dirección para descargar
        c.setRequestProperty("Cache-Control", "no-cache");
        c.setRequestProperty("User-Agent", "ControlTrabajos/" + BuildConfig.VERSION_NAME + " (Android)");
        return c;
    }

    private static String leerTexto(InputStream in, int maximo) throws IOException {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        byte[] b = new byte[8192];
        int n;
        while ((n = in.read(b)) != -1) {
            out.write(b, 0, n);
            if (out.size() > maximo) throw new IOException("archivo demasiado grande");
        }
        return new String(out.toByteArray(), StandardCharsets.UTF_8);
    }

    private File carpetaDescargas() {
        File c = new File(getCacheDir(), "actualizacion");
        //noinspection ResultOfMethodCallIgnored
        c.mkdirs();
        return c;
    }

    private File apkDe(Publicada p) {
        return new File(carpetaDescargas(), "control-trabajos-" + p.codigo + ".apk");
    }

    /** El APK de esa versión, si ya se descargó antes y está completo. */
    private File apkDescargado(Publicada p) {
        File f = apkDe(p);
        return f.isFile() && problemaDelApk(f) == null ? f : null;
    }

    /** Borra descargas viejas o a medias (menos la que se va a usar). */
    private void borrarDescargas(File conservar) {
        File[] archivos = carpetaDescargas().listFiles();
        if (archivos == null) return;
        for (File f : archivos) {
            //noinspection ResultOfMethodCallIgnored
            if (!f.equals(conservar)) f.delete();
        }
    }

    /** Revisa el APK descargado: que sea esta app, más nueva y firmada con la misma llave. */
    private String problemaDelApk(File f) {
        PackageManager pm = getPackageManager();
        PackageInfo nuevo = infoDeArchivo(pm, f.getPath());
        if (nuevo == null) return "apk-danado";
        if (!getPackageName().equals(nuevo.packageName)) return "otra-app";
        if (PackageInfoCompat.getLongVersionCode(nuevo) <= BuildConfig.VERSION_CODE) return "misma-version";
        try {
            Signature[] llaveNueva = firmas(nuevo);
            Signature[] llaveActual = firmas(infoInstalada(pm));
            if (llaveNueva != null && llaveActual != null && llaveNueva.length > 0 && llaveActual.length > 0
                    && !algunaIgual(llaveNueva, llaveActual)) {
                return "otra-llave";  // Android no la aceptaría encima de la actual
            }
        } catch (PackageManager.NameNotFoundException ignorado) {
            // no pasa: es esta misma app
        }
        return null;
    }

    @SuppressWarnings("deprecation")
    private static long banderasFirma() {
        return Build.VERSION.SDK_INT >= Build.VERSION_CODES.P
                ? PackageManager.GET_SIGNING_CERTIFICATES : PackageManager.GET_SIGNATURES;
    }

    @SuppressWarnings("deprecation")
    private static PackageInfo infoDeArchivo(PackageManager pm, String ruta) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            return pm.getPackageArchiveInfo(ruta, PackageManager.PackageInfoFlags.of(banderasFirma()));
        }
        return pm.getPackageArchiveInfo(ruta, (int) banderasFirma());
    }

    @SuppressWarnings("deprecation")
    private PackageInfo infoInstalada(PackageManager pm) throws PackageManager.NameNotFoundException {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            return pm.getPackageInfo(getPackageName(), PackageManager.PackageInfoFlags.of(banderasFirma()));
        }
        return pm.getPackageInfo(getPackageName(), (int) banderasFirma());
    }

    @SuppressWarnings("deprecation")
    private static Signature[] firmas(PackageInfo p) {
        if (p == null) return null;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            SigningInfo s = p.signingInfo;
            if (s == null) return null;
            return s.hasMultipleSigners() ? s.getApkContentsSigners() : s.getSigningCertificateHistory();
        }
        return p.signatures;
    }

    private static boolean algunaIgual(Signature[] a, Signature[] b) {
        for (Signature x : a) {
            for (Signature y : b) {
                if (x != null && x.equals(y)) return true;
            }
        }
        return false;
    }

    /** Abre el instalador de Android con la versión nueva (Android pregunta antes de instalar). */
    private void instalar() {
        File apk = apkListo;
        if (apk == null) return;
        if (!apk.isFile()) {
            apkListo = null;  // se borró (por ejemplo, salió otra versión más nueva): hay que descargar otra vez
            avisarAct("error", objeto("error", "apk-danado"));
            return;
        }
        if (!visible) {
            instalarAlVolver = true;  // la app está en segundo plano: se abre cuando la persona regrese
            return;
        }
        if (!getPackageManager().canRequestPackageInstalls()) {
            avisarAct("permiso", null);
            return;
        }
        Intent i = new Intent(Intent.ACTION_VIEW);
        i.setDataAndType(FileProvider.getUriForFile(this, getPackageName() + ".fotos", apk),
                "application/vnd.android.package-archive");
        i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        try {
            startActivity(i);
            avisarAct("instalando", null);
        } catch (ActivityNotFoundException e) {
            avisarAct("error", objeto("error", "sin-instalador"));
        }
    }

    /** La primera vez, Android pide permitir que esta app instale sus actualizaciones. */
    private void abrirPermisoInstalar() {
        instalarAlVolver = true;
        try {
            startActivity(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                    Uri.parse("package:" + getPackageName())));
        } catch (ActivityNotFoundException e) {
            instalarAlVolver = false;
            avisarAct("error", objeto("error", "sin-ajuste"));
        }
    }

    private void avisarDescarga(long hecho, long total) {
        JSONObject o = new JSONObject();
        try {
            o.put("hecho", hecho);
            o.put("total", Math.max(total, 0));
        } catch (JSONException ignorado) { /* no pasa */ }
        avisarAct("descargando", o);
    }

    /** Avisa a la página cómo va la actualización: window.__actualizacion({fase, ...}). */
    private void avisarAct(String fase, JSONObject datos) {
        JSONObject o = datos != null ? datos : new JSONObject();
        try {
            o.put("fase", fase);
        } catch (JSONException ignorado) { /* no pasa */ }
        String js = "window.__actualizacion && window.__actualizacion(" + o + ")";
        runOnUiThread(() -> {
            if (web != null) web.evaluateJavascript(js, null);
        });
    }

    // ------------------------------------------------------------------
    // Utilidades
    // ------------------------------------------------------------------
    private void abrirFuera(Uri u) {
        String esquema = u.getScheme() == null ? "" : u.getScheme().toLowerCase(java.util.Locale.ROOT);
        if (!esquema.equals("https") && !esquema.equals("http") && !esquema.equals("mailto")) return;
        try {
            startActivity(new Intent(Intent.ACTION_VIEW, u));
        } catch (ActivityNotFoundException ignorado) { /* sin app para abrirlo */ }
    }

    private void responder(String id, JSONObject r) {
        String js = "window.__nativo && window.__nativo(" + JSONObject.quote(id) + "," + r + ")";
        runOnUiThread(() -> {
            if (web != null) web.evaluateJavascript(js, null);
        });
    }

    private static JSONObject error(String codigo) {
        return objeto("error", codigo);
    }

    private static JSONObject objeto(String clave, String valor) {
        JSONObject o = new JSONObject();
        try {
            o.put(clave, valor);
        } catch (JSONException ignorado) { /* no pasa */ }
        return o;
    }

    private static JSONObject leer(String json) {
        try {
            return new JSONObject(json == null || json.isEmpty() ? "{}" : json);
        } catch (JSONException e) {
            return new JSONObject();
        }
    }

    @Override
    protected void onSaveInstanceState(Bundle estado) {
        super.onSaveInstanceState(estado);
        if (web != null && web.getUrl() != null) estado.putString("url", web.getUrl());
        if (fotoUri != null) estado.putString("foto", fotoUri.toString());
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (web != null) web.onResume();
        visible = true;
        if (instalarAlVolver) {
            // Regresó de Ajustes (permiso para instalar) o la descarga terminó con la app cerrada.
            instalarAlVolver = false;
            instalar();
        }
    }

    @Override
    protected void onPause() {
        visible = false;
        if (web != null) web.onPause();
        super.onPause();
    }

    @Override
    protected void onDestroy() {
        if (web != null) {
            web.destroy();
            web = null;
        }
        hilo.shutdownNow();
        red.shutdownNow();
        if (lector != null) lector.close();
        super.onDestroy();
    }
}
