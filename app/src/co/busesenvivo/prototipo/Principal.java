package co.busesenvivo.prototipo;

import android.Manifest;
import android.app.Activity;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.location.LocationManager;
import android.net.Uri;
import android.net.http.HttpResponseCache;
import android.os.Build;
import android.os.Bundle;
import android.provider.Settings;
import android.speech.RecognizerIntent;
import android.view.accessibility.AccessibilityManager;
import android.webkit.GeolocationPermissions;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import java.io.ByteArrayInputStream;
import java.io.File;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** Muestra la interfaz (la última publicada o la del APK) y le trae los datos en vivo, porque TransMilenio no permite leerlos desde un navegador (CORS). */
public class Principal extends Activity {
    private static final String HOST = "appassets.androidplatform.net";
    static final String VIVO = "https://gtfs.transmilenio.gov.co/";
    static final String RECARGA = "https://redrecarga.tullaveplus.gov.co/puntos/";
    private static final String MAPA = "https://tile.openstreetmap.org/";
    private static final String INTERFAZ = "https://raw.githubusercontent.com/blackhooper/buses-en-vivo/main/web/";
    static final String AGENTE = "BusesEnVivoPrototipo/1.0 (Android)";
    private WebView web;
    private Actualizador interfaz;
    private Lector lector;
    private static final String AVISAR = "android.permission.POST_NOTIFICATIONS", NEQUI = "com.nequi.MobileApp";
    private GeolocationPermissions.Callback esperandoUbicacion;
    private String origenUbicacion;
    /** viva: la pantalla existe. visible: la persona la está viendo. */
    static volatile boolean viva, visible;
    private static volatile Principal actual;

    @Override protected void onCreate(Bundle estado) {
        super.onCreate(estado);
        viva = true; actual = this;
        Voz.escuchar(new Voz.Oyente() { @Override public void conto(JSONObject o) { aviso(o); } });
        try { HttpResponseCache.install(new File(getCacheDir(), "mapa"), 60L * 1024 * 1024); } catch (IOException sinCache) { }
        try {
            interfaz = new Actualizador(new File(getFilesDir(), "interfaz"), INTERFAZ, new Actualizador.Incluidos() {
                @Override public InputStream abrir(String nombre) throws IOException { return getAssets().open(nombre); }
            });
        } catch (IOException e) { throw new RuntimeException(e); }
        lector = new Lector(this, new Lector.Oyente() { @Override public void llego(JSONObject r) { contar(r); } });
        web = new WebView(this);
        web.getSettings().setJavaScriptEnabled(true);
        web.getSettings().setDomStorageEnabled(true);
        web.getSettings().setAllowFileAccess(false);
        web.getSettings().setAllowContentAccess(false);
        web.setWebViewClient(new WebViewClient() {
            @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) { return responder(r.getUrl()); }
            // Método de Android 7 (API 24); se compila contra la 23, por eso va sin @Override.
            public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                if (HOST.equals(r.getUrl().getHost())) return false;
                try { startActivity(new Intent(Intent.ACTION_VIEW, r.getUrl())); } catch (RuntimeException sinApp) { }
                return true;
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            // Solo pasa cuando la persona toca "Mi ubicación actual". La ubicación se usa en el celular y no se envía.
            @Override public void onGeolocationPermissionsShowPrompt(String origen, GeolocationPermissions.Callback respuesta) {
                if (!HOST.equals(Uri.parse(origen).getHost())) respuesta.invoke(origen, false, false);
                else if (hayUbicacion()) respuesta.invoke(origen, true, false);
                else {
                    esperandoUbicacion = respuesta;
                    origenUbicacion = origen;
                    requestPermissions(new String[] { Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION }, 1);
                }
            }
        });
        setContentView(web);
        web.loadUrl("https://" + HOST + "/index.html" + destino(getIntent()));
    }

    /** Lo que se tocó en una notificación o en el widget: "#avisos", "#viaje", "#ruta/123" o "#fav/abc". */
    private static String destino(Intent i) {
        Uri u = i == null || (i.getFlags() & Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) != 0 ? null : i.getData();
        String q = u == null ? null : u.getSchemeSpecificPart();
        return q != null && q.matches("avisos|viaje|tiquete|favoritos|tarjeta|(ruta|fav)/\\w{1,20}") ? "#" + q : "";
    }
    @Override protected void onNewIntent(Intent i) {
        super.onNewIntent(i);
        setIntent(i);
        String d = destino(i);
        if (!d.isEmpty()) try { contar(new JSONObject().put("tipo", "abrir").put("que", d.substring(1))); } catch (JSONException e) { }
    }
    /** Le pasa algo a la interfaz. */
    private void contar(final JSONObject o) {
        runOnUiThread(new Runnable() { @Override public void run() { if (!isDestroyed()) web.evaluateJavascript("window.alNativo && alNativo(" + o.toString().replace("\u2028", " ").replace("\u2029", " ") + ")", null); } });
    }
    /** Lo mismo desde el viaje o la voz, si la pantalla existe. */
    static void aviso(JSONObject o) { Principal p = actual; if (p != null) p.contar(o); }
    /** Si TalkBack está prendido. Se mira en el momento: no se guarda ni sale del celular. */
    static boolean lector(Context c) { return ((AccessibilityManager) c.getSystemService(ACCESSIBILITY_SERVICE)).isTouchExplorationEnabled(); }
    private static Intent dictado() {
        return new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM).putExtra(RecognizerIntent.EXTRA_LANGUAGE, "es-CO")
                .putExtra(RecognizerIntent.EXTRA_PROMPT, "¿A dónde vas?").putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 3);
    }
    private void contarDictado(List<String> textos) {
        try { JSONObject o = new JSONObject().put("tipo", "dictado"); contar(textos == null || textos.isEmpty() ? o.put("falla", "no") : o.put("textos", new JSONArray(textos))); } catch (JSONException e) { }
    }
    @Override protected void onActivityResult(int pedido, int r, Intent i) {
        if (pedido == 4) contarDictado(r == RESULT_OK && i != null ? i.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS) : null);
        else super.onActivityResult(pedido, r, i);
    }
    private boolean puedeAvisar() {
        android.app.NotificationManager m = (android.app.NotificationManager) getSystemService(NOTIFICATION_SERVICE);
        return m.areNotificationsEnabled() && (Build.VERSION.SDK_INT < 33 || checkSelfPermission(AVISAR) == PackageManager.PERMISSION_GRANTED);
    }
    private String estado() throws JSONException {
        JSONObject v = new JSONObject().put("revisado", Vigia.guardado(this).getLong("revisado", 0)).put("bytes", Vigia.guardado(this).getInt("bytes", 0)).put("falla", Vigia.guardado(this).getBoolean("falla", false));
        return new JSONObject().put("nativo", Actualizador.NATIVO).put("nfc", Lector.estado(this)).put("puedeAvisar", puedeAvisar()).put("vigia", v).put("viaje", Viajero.estado()).put("tiquete", Recorrido.estado(this))
                .put("widget", Widget.hay(this)).put("transbordo", Avisador.recordando(this)).put("lector", lector(this)).put("voz", Voz.estado()).put("audifonos", Voz.hayAudifonos(this)).put("dictado", dictado().resolveActivity(getPackageManager()) != null).put("nequi", getPackageManager().getLaunchIntentForPackage(NEQUI) != null).toString();
    }
    /** Pantallas de fuera que la interfaz puede abrir. Nada más se acepta. */
    private void abrirFuera(String que) {
        Intent i = null;
        String app = "nequi".equals(que) ? NEQUI : "bemyeyes".equals(que) ? "com.bemyeyes.bemyeyes" : "lazarillo".equals(que) ? "com.lazarillo" : null;
        if (app != null) { i = getPackageManager().getLaunchIntentForPackage(app); if (i == null) i = new Intent(Intent.ACTION_VIEW, Uri.parse("https://play.google.com/store/apps/details?id=" + app)); }
        else if ("nfc".equals(que)) i = new Intent(Settings.ACTION_NFC_SETTINGS);
        else if ("gps".equals(que)) i = new Intent(Settings.ACTION_LOCATION_SOURCE_SETTINGS);
        else if ("ajustes".equals(que)) i = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + getPackageName()));
        if (i != null) try { startActivity(i); } catch (RuntimeException sinPantalla) { }
    }
    /** Pedidos de la interfaz a la parte Android. null si no existe. */
    private String pedir(String que, final Uri u) throws JSONException {
        if (que.equals("estado")) return estado();
        if (que.equals("nfc/leer")) {
            final String[] o = String.valueOf(u.getQueryParameter("o")).split(",");
            runOnUiThread(new Runnable() { @Override public void run() {
                if (!lector.esperar(o)) try { contar(new JSONObject().put("tipo", "tarjeta").put("error", "apagado")); } catch (JSONException e) { }
            } });
        } else if (que.equals("nfc/parar")) runOnUiThread(new Runnable() { @Override public void run() { lector.parar(); } });
        else if (que.equals("copiar")) {
            final String t = String.valueOf(u.getQueryParameter("t"));
            if (!t.matches("\\d{6,20}")) return "{\"bien\":false}";
            runOnUiThread(new Runnable() { @Override public void run() { ((ClipboardManager) getSystemService(CLIPBOARD_SERVICE)).setPrimaryClip(ClipData.newPlainText("Número de la tarjeta", t)); } });
        } else if (que.equals("abrir")) runOnUiThread(new Runnable() { @Override public void run() { abrirFuera(u.getQueryParameter("q")); } });
        else if (que.equals("seguir")) Vigia.seguir(this, String.valueOf(u.getQueryParameter("d")));
        else if (que.equals("widget")) Widget.guardar(this, String.valueOf(u.getQueryParameter("d")));
        else if (que.equals("salidas")) Salidas.guardar(this, String.valueOf(u.getQueryParameter("d")));
        else if (que.equals("transbordo")) {
            String v = String.valueOf(u.getQueryParameter("vence"));
            return "{\"bien\":" + (Avisador.recordar(this, v.matches("\\d{1,15}") ? Long.parseLong(v) : 0) || v.equals("0")) + "}";
        } else if (que.equals("viaje/seguir")) { final String d = String.valueOf(u.getQueryParameter("d")); new Seguidor(new JSONObject(d), 0); runOnUiThread(new Runnable() { @Override public void run() { acompanar(d); } }); }
        else if (que.equals("tiquete")) { JSONObject r = Recorrido.leer(this); return r == null ? "{}" : r.toString(); }
        else if (que.equals("tiquete/borrar")) Recorrido.borrar(this);
        else if (que.equals("viaje/terminar")) runOnUiThread(new Runnable() { @Override public void run() { stopService(new Intent(Principal.this, Viajero.class)); } });
        else if (que.equals("voz/decir")) {
            String t = u.getQueryParameter("t"), id = u.getQueryParameter("id");
            if (t == null) t = ""; if (id == null) id = "";
            if (t.length() > Voz.LARGO || !id.matches("\\w{0,20}")) return "{\"bien\":false}";
            if (t.trim().isEmpty()) Voz.preparar(this); else Voz.decir(this, t, "1".equals(u.getQueryParameter("urgente")), id);
        } else if (que.equals("voz/callar")) Voz.callar();
        else if (que.equals("dictar")) runOnUiThread(new Runnable() { @Override public void run() { try { startActivityForResult(dictado(), 4); } catch (RuntimeException noHay) { contarDictado(null); } } });
        else if (que.equals("compartir/parte")) {
            String i = String.valueOf(u.getQueryParameter("i"));
            return "{\"bien\":" + (i.matches("\\d{1,4}") && Compartido.recibir(this, Integer.parseInt(i), String.valueOf(u.getQueryParameter("d")))) + "}";
        } else if (que.equals("compartir")) {
            String t = u.getQueryParameter("t");
            final Intent i = Compartido.menu(this, t == null ? "" : t, "1".equals(u.getQueryParameter("imagen")));
            if (i == null) return "{\"bien\":false}";
            runOnUiThread(new Runnable() { @Override public void run() { try { startActivity(i); } catch (RuntimeException sinPantalla) { } } });
        }
        else if (que.equals("permiso/avisos")) runOnUiThread(new Runnable() { @Override public void run() {
            if (Build.VERSION.SDK_INT >= 33 && !puedeAvisar()) requestPermissions(new String[] { AVISAR }, 2);
            else contarPermiso();
        } });
        else return null;
        return "{\"bien\":true}";
    }
    private String porAcompanar;
    /** Empieza a acompañar un viaje. Pide los permisos que falten y sigue cuando la persona responda. */
    private void acompanar(String viaje) {
        List<String> faltan = new ArrayList<String>();
        if (checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) != PackageManager.PERMISSION_GRANTED) { faltan.add(Manifest.permission.ACCESS_FINE_LOCATION); faltan.add(Manifest.permission.ACCESS_COARSE_LOCATION); }
        if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(AVISAR) != PackageManager.PERMISSION_GRANTED) faltan.add(AVISAR);
        if (faltan.isEmpty()) empezarViaje(viaje);
        else { porAcompanar = viaje; requestPermissions(faltan.toArray(new String[0]), 3); }
    }
    private void empezarViaje(String viaje) {
        String falla = checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) != PackageManager.PERMISSION_GRANTED ? "ubicacion" : !puedeAvisar() ? "avisos" : !((LocationManager) getSystemService(LOCATION_SERVICE)).isProviderEnabled(LocationManager.GPS_PROVIDER) ? "gps" : Viajero.empezar(this, viaje) ? null : "no";
        try { contar(new JSONObject().put("tipo", "viaje").put("falla", falla == null ? JSONObject.NULL : falla)); } catch (JSONException e) { }
    }
    private void contarPermiso() { try { contar(new JSONObject().put("tipo", "permisoAvisos").put("si", puedeAvisar())); } catch (JSONException e) { } }

    private boolean hayUbicacion() {
        return checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED
                || checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED;
    }

    @Override public void onRequestPermissionsResult(int pedido, String[] permisos, int[] respuestas) {
        if (pedido == 2) { contarPermiso(); return; }
        if (pedido == 3) { String v = porAcompanar; porAcompanar = null; if (v != null) empezarViaje(v); return; }
        if (esperandoUbicacion != null) esperandoUbicacion.invoke(origenUbicacion, hayUbicacion(), false);
        esperandoUbicacion = null;
    }

    private WebResourceResponse responder(Uri u) {
        if (!HOST.equals(u.getHost())) return error(403, "Bloqueado");
        String ruta = u.getPath().substring(1);
        if (ruta.matches("vivo/(positions|alerts|tripupdates)\\.pb")) return traer(VIVO + ruta.substring(5), "application/x-protobuf", false);
        // Página pública de TuLlave. Va como texto para que nunca se abra como página dentro de la app.
        if (ruta.equals("vivo/recarga.html")) return traer(RECARGA, "text/plain", false);
        if (ruta.matches("tiles/\\d+/\\d+/\\d+\\.png")) return traer(MAPA + ruta.substring(6), "image/png", true);
        try {
            if (ruta.equals("app/buscar")) return json(interfaz.buscar());
            if (ruta.equals("app/lista")) { interfaz.arrancoBien(); return json("{\"nativo\":" + Actualizador.NATIVO + "}"); }
            if (ruta.startsWith("app/")) { String x = pedir(ruta.substring(4), u); return x == null ? error(404, "No existe") : json(x); }
            if (ruta.equals("index.html")) interfaz.arrancar();
            String tipo = ruta.endsWith(".html") ? "text/html" : ruta.endsWith(".js") ? "text/javascript"
                    : ruta.endsWith(".css") ? "text/css" : ruta.endsWith(".json") ? "application/json"
                    : ruta.endsWith(".svg") ? "image/svg+xml" : ruta.endsWith(".png") ? "image/png" : "application/octet-stream";
            return sinCache(new WebResourceResponse(tipo, "utf-8", interfaz.abrir(ruta)));
        } catch (IOException e) { return ruta.startsWith("app/") ? error(599, "Sin respuesta") : error(404, "No existe"); }
        catch (JSONException e) { return error(400, "Pedido incorrecto"); }
    }

    private static WebResourceResponse json(String s) throws IOException {
        return sinCache(new WebResourceResponse("application/json", "utf-8", new ByteArrayInputStream(s.getBytes("UTF-8"))));
    }

    private static WebResourceResponse sinCache(WebResourceResponse r) {
        r.setResponseHeaders(Collections.singletonMap("Cache-Control", "no-store"));
        return r;
    }

    private static WebResourceResponse traer(String url, String tipo, boolean cache) {
        HttpURLConnection c = null;
        try {
            c = (HttpURLConnection) new URL(url).openConnection();
            c.setConnectTimeout(15000);
            c.setReadTimeout(20000);
            c.setUseCaches(cache);
            c.setRequestProperty("User-Agent", AGENTE);
            int codigo = c.getResponseCode();
            if (codigo != 200) { c.disconnect(); return error(codigo >= 400 ? codigo : 502, "Error del servidor"); }
            InputStream datos = c.getInputStream();
            WebResourceResponse r = new WebResourceResponse(tipo, null, datos);
            r.setResponseHeaders(Collections.singletonMap("Cache-Control", cache ? "max-age=604800" : "no-store"));
            return r;
        } catch (IOException e) {
            if (c != null) c.disconnect();
            return error(599, "Sin respuesta");
        }
    }

    private static WebResourceResponse error(int codigo, String motivo) {
        return new WebResourceResponse("text/plain", "utf-8", codigo, motivo, Collections.<String, String>emptyMap(), new ByteArrayInputStream(new byte[0]));
    }

    @Override public void onBackPressed() {
        web.evaluateJavascript("window.atras ? atras() : false", new ValueCallback<String>() {
            @Override public void onReceiveValue(String cerro) { if (!"true".equals(cerro)) finish(); }
        });
    }
    // Pausar la página evita gastar datos y batería cuando la app no se ve.
    @Override protected void onPause() { super.onPause(); visible = false; lector.parar(); web.onPause(); web.pauseTimers(); }
    @Override protected void onResume() { super.onResume(); visible = true; web.resumeTimers(); web.onResume(); }
    @Override protected void onStop() { super.onStop(); HttpResponseCache c = HttpResponseCache.getInstalled(); if (c != null) c.flush(); }
    @Override protected void onDestroy() {
        if (actual == this) { actual = null; viva = false; Voz.escuchar(null); Voz.apagar(); } // si se está recreando, ya hay otra
        web.destroy(); super.onDestroy();
    }
}
