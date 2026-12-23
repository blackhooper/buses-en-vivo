package co.busesenvivo.prototipo;

import android.app.Activity;
import android.nfc.NfcAdapter;
import android.nfc.Tag;
import android.nfc.TagLostException;
import android.nfc.tech.IsoDep;
import java.io.IOException;
import java.util.Locale;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Lee la tarjeta TuLlave por NFC. Solo manda órdenes de lectura: no puede recargar, descontar ni escribir, y no usa claves.
 * Devuelve lo que contesta la tarjeta sin interpretarlo; eso lo hace la interfaz (web/tullave.js).
 */
final class Lector implements NfcAdapter.ReaderCallback {
    interface Oyente { void llego(JSONObject r); }
    private final Activity actividad;
    private final Oyente oyente;
    private volatile String[] ordenes;

    Lector(Activity a, Oyente o) { actividad = a; oyente = o; }

    static String estado(Activity a) {
        NfcAdapter n = NfcAdapter.getDefaultAdapter(a);
        return n == null ? "no" : n.isEnabled() ? "si" : "apagado";
    }

    /** Órdenes permitidas: elegir archivo (A4), leer datos o registros (B0, B2) y consultar el saldo (90 4C). */
    static boolean permitida(String h) {
        return h.length() <= 80 && h.length() % 2 == 0 && h.matches("(00A4|00B0|00B2)[0-9A-F]{4,}|904C000004");
    }

    /** Se llama en el hilo principal. Espera a que acerquen una tarjeta. */
    boolean esperar(String[] pedidas) {
        for (String h : pedidas) if (!permitida(h)) return false;
        NfcAdapter n = NfcAdapter.getDefaultAdapter(actividad);
        if (n == null || !n.isEnabled()) return false;
        ordenes = pedidas;
        n.enableReaderMode(actividad, this, NfcAdapter.FLAG_READER_NFC_A | NfcAdapter.FLAG_READER_NFC_B | NfcAdapter.FLAG_READER_SKIP_NDEF_CHECK, null);
        return true;
    }
    void parar() {
        if (ordenes == null) return;
        ordenes = null;
        NfcAdapter n = NfcAdapter.getDefaultAdapter(actividad);
        if (n != null) try { n.disableReaderMode(actividad); } catch (IllegalStateException yaCerrada) { }
    }

    @Override public void onTagDiscovered(Tag t) {
        String[] o = ordenes;
        if (o == null) return;
        JSONObject r = new JSONObject();
        IsoDep iso = IsoDep.get(t);
        try {
            r.put("tipo", "tarjeta");
            if (iso == null) r.put("error", "otra");
            else {
                JSONArray x = new JSONArray();
                try {
                    iso.setTimeout(5000);
                    iso.connect();
                    for (String h : o) {
                        try { x.put(hex(iso.transceive(bytes(h)))); }
                        catch (TagLostException e) { throw e; }
                        catch (IOException e) { x.put(""); }
                    }
                } catch (IOException e) { r.put("error", "movida"); }
                finally { try { iso.close(); } catch (IOException e) { } }
                r.put("respuestas", x);
            }
        } catch (JSONException e) { return; }
        catch (SecurityException e) { return; } // la tarjeta se alejó y Android ya la dio por perdida
        oyente.llego(r);
    }

    static byte[] bytes(String h) {
        byte[] b = new byte[h.length() / 2];
        for (int i = 0; i < b.length; i++) b[i] = (byte) Integer.parseInt(h.substring(2 * i, 2 * i + 2), 16);
        return b;
    }
    static String hex(byte[] b) {
        StringBuilder s = new StringBuilder();
        for (byte x : b) s.append(String.format(Locale.ROOT, "%02X", x & 255));
        return s.toString();
    }
}
