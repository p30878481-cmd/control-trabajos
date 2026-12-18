package mx.controltrabajos.app;

import android.accounts.Account;
import android.annotation.SuppressLint;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.pm.ApplicationInfo;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Matrix;
import android.graphics.Rect;
import android.net.Uri;
import android.os.Bundle;
import android.os.SystemClock;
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
import java.io.InputStream;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Comparator;
import java.util.List;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;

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
    }

    @Override
    protected void onPause() {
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
        if (lector != null) lector.close();
        super.onDestroy();
    }
}
