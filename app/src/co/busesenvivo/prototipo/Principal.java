package co.busesenvivo.prototipo;

import android.Manifest;
import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.net.http.HttpResponseCache;
import android.os.Bundle;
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
import java.util.Collections;

/** Muestra la interfaz (la última publicada o la del APK) y le trae los datos en vivo, porque TransMilenio no permite leerlos desde un navegador (CORS). */
public class Principal extends Activity {
    private static final String HOST = "appassets.androidplatform.net";
    private static final String VIVO = "https://gtfs.transmilenio.gov.co/";
    private static final String MAPA = "https://tile.openstreetmap.org/";
    private static final String INTERFAZ = "https://raw.githubusercontent.com/blackhooper/buses-en-vivo/main/web/";
    private static final String AGENTE = "BusesEnVivoPrototipo/0.5 (Android)";
    private WebView web;
    private Actualizador interfaz;
    private GeolocationPermissions.Callback esperandoUbicacion;
    private String origenUbicacion;

    @Override protected void onCreate(Bundle estado) {
        super.onCreate(estado);
        try { HttpResponseCache.install(new File(getCacheDir(), "mapa"), 60L * 1024 * 1024); } catch (IOException sinCache) { }
        try {
            interfaz = new Actualizador(new File(getFilesDir(), "interfaz"), INTERFAZ, new Actualizador.Incluidos() {
                @Override public InputStream abrir(String nombre) throws IOException { return getAssets().open(nombre); }
            });
        } catch (IOException e) { throw new RuntimeException(e); }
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
        web.loadUrl("https://" + HOST + "/index.html");
    }

    private boolean hayUbicacion() {
        return checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED
                || checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED;
    }

    @Override public void onRequestPermissionsResult(int pedido, String[] permisos, int[] respuestas) {
        if (esperandoUbicacion != null) esperandoUbicacion.invoke(origenUbicacion, hayUbicacion(), false);
        esperandoUbicacion = null;
    }

    private WebResourceResponse responder(Uri u) {
        if (!HOST.equals(u.getHost())) return error(403, "Bloqueado");
        String ruta = u.getPath().substring(1);
        if (ruta.matches("vivo/(positions|alerts|tripupdates)\\.pb")) return traer(VIVO + ruta.substring(5), "application/x-protobuf", false);
        if (ruta.matches("tiles/\\d+/\\d+/\\d+\\.png")) return traer(MAPA + ruta.substring(6), "image/png", true);
        try {
            if (ruta.equals("app/buscar")) return json(interfaz.buscar());
            if (ruta.equals("app/lista")) { interfaz.arrancoBien(); return json("{\"nativo\":" + Actualizador.NATIVO + "}"); }
            if (ruta.equals("index.html")) interfaz.arrancar();
            String tipo = ruta.endsWith(".html") ? "text/html" : ruta.endsWith(".js") ? "text/javascript"
                    : ruta.endsWith(".css") ? "text/css" : ruta.endsWith(".json") ? "application/json"
                    : ruta.endsWith(".svg") ? "image/svg+xml" : ruta.endsWith(".png") ? "image/png" : "application/octet-stream";
            return sinCache(new WebResourceResponse(tipo, "utf-8", interfaz.abrir(ruta)));
        } catch (IOException e) { return ruta.startsWith("app/") ? error(599, "Sin respuesta") : error(404, "No existe"); }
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
    @Override protected void onPause() { super.onPause(); web.onPause(); web.pauseTimers(); }
    @Override protected void onResume() { super.onResume(); web.resumeTimers(); web.onResume(); }
    @Override protected void onStop() { super.onStop(); HttpResponseCache c = HttpResponseCache.getInstalled(); if (c != null) c.flush(); }
    @Override protected void onDestroy() { web.destroy(); super.onDestroy(); }
}
