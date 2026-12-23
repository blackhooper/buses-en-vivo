package co.busesenvivo.prototipo;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;
import java.util.Iterator;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Descarga la interfaz publicada (carpeta web/) y guarda una copia en el celular.
 * Una versión solo se activa si llegaron todos sus archivos y coinciden sus huellas SHA-256.
 * Si una versión no logra arrancar dos veces, se descarta y vuelve la que trae el APK.
 */
final class Actualizador {
    /** Archivos incluidos en el APK. */
    interface Incluidos { InputStream abrir(String nombre) throws IOException; }

    /** Se aumenta cuando la interfaz necesita algo nuevo de la parte nativa (otro APK). */
    static final int NATIVO = 6;
    private static final int MAXIMO = 20 * 1024 * 1024;
    private final File raiz;
    private final String base;
    private final Incluidos apk;
    private final int numeroApk;
    private File sirviendo; // null: la versión del APK

    Actualizador(File raiz, String base, Incluidos apk) throws IOException {
        this.raiz = raiz; this.base = base; this.apk = apk;
        raiz.mkdirs();
        try { numeroApk = new JSONObject(texto(leer(apk.abrir("version.json")))).getInt("numero"); }
        catch (JSONException e) { throw new IOException(e); }
    }

    /** Se llama al abrir la página: fija la versión de la que salen todos sus archivos. */
    synchronized void arrancar() {
        sirviendo = null;
        int n = numero("activa");
        if (n <= numeroApk || !new File(raiz, "v" + n).isDirectory()) return;
        int fallos = numero("arranques");
        if (fallos >= 2) { anotar("mala", n); anotar("activa", 0); anotar("arranques", 0); return; }
        anotar("arranques", fallos + 1);
        sirviendo = new File(raiz, "v" + n);
    }

    /** La página avisa que cargó bien. */
    synchronized void arrancoBien() { anotar("arranques", 0); }

    synchronized InputStream abrir(String nombre) throws IOException {
        if (!nombre.matches("[A-Za-z0-9_-][A-Za-z0-9._-]*")) throw new IOException("nombre no válido");
        return sirviendo == null ? apk.abrir(nombre) : new FileInputStream(new File(sirviendo, nombre));
    }

    /** Devuelve {"estado": "al-dia" | "nueva" | "instalar-apk", "version": ...}. */
    synchronized String buscar() throws IOException {
        try {
            byte[] crudo = bajar("version.json");
            JSONObject v = new JSONObject(texto(crudo));
            int n = v.getInt("numero");
            JSONObject r = new JSONObject().put("version", v.getString("version"));
            int activa = Math.max(numeroApk, numero("activa"));
            if (n <= activa || n == numero("mala")) {
                boolean pendiente = activa > numeroApk && (sirviendo == null || !sirviendo.getName().equals("v" + activa));
                return r.put("estado", pendiente ? "nueva" : "al-dia").toString();
            }
            if (v.getInt("nativo") > NATIVO) return r.put("estado", "instalar-apk").toString();

            File nueva = new File(raiz, "bajando");
            borrar(nueva);
            if (!nueva.mkdirs()) throw new IOException("sin espacio");
            JSONObject archivos = v.getJSONObject("archivos");
            for (Iterator<String> i = archivos.keys(); i.hasNext();) {
                String nombre = i.next(), huella = archivos.getString(nombre);
                if (!nombre.matches("[A-Za-z0-9_-][A-Za-z0-9._-]*")) throw new IOException("nombre no válido");
                byte[] datos = null;
                try { datos = leer(abrir(nombre)); } catch (IOException noEstaba) { }
                if (datos == null || !huella.equals(huella(datos))) datos = bajar(nombre + "?h=" + huella);
                if (!huella.equals(huella(datos))) throw new IOException("la descarga llegó incompleta");
                escribir(new File(nueva, nombre), datos);
            }
            escribir(new File(nueva, "version.json"), crudo);
            File destino = new File(raiz, "v" + n);
            borrar(destino);
            if (!nueva.renameTo(destino)) throw new IOException("no se pudo guardar");
            anotar("arranques", 0);
            anotar("activa", n);
            File[] viejas = raiz.listFiles();
            if (viejas != null) for (File f : viejas) if (f.isDirectory() && !f.equals(destino) && !f.equals(sirviendo)) borrar(f);
            return r.put("estado", "nueva").toString();
        } catch (JSONException e) { throw new IOException(e); }
    }

    private byte[] bajar(String ruta) throws IOException {
        HttpURLConnection c = (HttpURLConnection) new URL(base + ruta).openConnection();
        try {
            c.setConnectTimeout(8000);
            c.setReadTimeout(15000);
            c.setUseCaches(false);
            c.setRequestProperty("User-Agent", "BusesEnVivoPrototipo/1.0 (Android)");
            if (c.getResponseCode() != 200) throw new IOException("respuesta " + c.getResponseCode());
            return leer(c.getInputStream());
        } finally { c.disconnect(); }
    }

    private int numero(String nombre) {
        try { return Integer.parseInt(texto(leer(new FileInputStream(new File(raiz, nombre)))).trim()); }
        catch (IOException | NumberFormatException e) { return 0; }
    }
    private void anotar(String nombre, int n) {
        try { escribir(new File(raiz, nombre), String.valueOf(n).getBytes("UTF-8")); } catch (IOException sinEspacio) { }
    }
    private static void escribir(File f, byte[] datos) throws IOException {
        FileOutputStream o = new FileOutputStream(f);
        try { o.write(datos); } finally { o.close(); }
    }
    private static byte[] leer(InputStream i) throws IOException {
        try {
            ByteArrayOutputStream o = new ByteArrayOutputStream();
            byte[] b = new byte[16384];
            for (int n; (n = i.read(b)) > 0;) { o.write(b, 0, n); if (o.size() > MAXIMO) throw new IOException("archivo muy grande"); }
            return o.toByteArray();
        } finally { i.close(); }
    }
    private static String texto(byte[] b) throws IOException { return new String(b, "UTF-8"); }
    private static String huella(byte[] b) throws IOException {
        try {
            StringBuilder s = new StringBuilder();
            for (byte x : MessageDigest.getInstance("SHA-256").digest(b)) s.append(String.format("%02x", x & 255));
            return s.toString();
        } catch (java.security.NoSuchAlgorithmException e) { throw new IOException(e); }
    }
    private static void borrar(File f) {
        File[] hijos = f.listFiles();
        if (hijos != null) for (File h : hijos) borrar(h);
        f.delete();
    }
}
