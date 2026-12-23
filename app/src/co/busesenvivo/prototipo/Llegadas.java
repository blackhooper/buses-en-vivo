package co.busesenvivo.prototipo;

import java.io.IOException;
import java.util.ArrayList;
import java.util.List;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Cuándo pasa el primer bus de una ruta guardada, para el widget. La interfaz ya calculó las opciones y sus horarios; aquí solo se busca la próxima salida
 * y, si se pidió actualizar, el bus en vivo que viene en camino.
 */
final class Llegadas extends Pb {
    static final class Bus { String ruta = ""; float lat = Float.NaN, lon = Float.NaN; long hora; }
    static final class Paso { JSONObject opcion; long cuando; boolean vivo; }
    long hora;
    final List<Bus> buses = new ArrayList<Bus>();

    private Llegadas(byte[] b) { super(b); }
    static Llegadas leer(byte[] datos) throws IOException {
        Llegadas l = new Llegadas(datos);
        try { l.raiz(); } catch (IndexOutOfBoundsException e) { throw new IOException("datos incompletos"); }
        if (l.hora == 0) throw new IOException("los datos no traen hora");
        return l;
    }
    private void raiz() throws IOException {
        int[] p = { 0 };
        while (campo(p, b.length)) {
            if (tipo != 2) continue;
            int d = desde, h = hasta;
            if (n == 1) { int[] q = { d }; while (campo(q, h)) if (n == 3) hora = valor; }
            else if (n == 2) { int[] q = { d }; while (campo(q, h)) if (n == 4 && tipo == 2) bus(desde, hasta); }
        }
    }
    private void bus(int d, int h) throws IOException {
        Bus x = new Bus();
        int[] p = { d };
        while (campo(p, h)) {
            int a = desde, z = hasta;
            if (n == 5 && tipo == 0) x.hora = valor;
            else if (n == 1 && tipo == 2) { int[] q = { a }; while (campo(q, z)) if (n == 5 && tipo == 2) x.ruta = texto(); }
            else if (n == 2 && tipo == 2) { int[] q = { a }; while (campo(q, z)) if (tipo == 5) { if (n == 1) x.lat = Float.intBitsToFloat((int) valor); if (n == 2) x.lon = Float.intBitsToFloat((int) valor); } }
        }
        if (!x.ruta.isEmpty() && x.hora > 0 && !Float.isNaN(x.lat) && !Float.isNaN(x.lon)) buses.add(x);
    }

    /** ops: [{"l","c","t","pie":segundos hasta estar listo,"dura":segundos desde que pasa hasta llegar,"sale":[[minutos],[],[]] por tipo de día,"ids":[],"v":[[lat,lon,segundos que faltan o -1]]}]. vivos: null si no se han bajado. */
    static Paso proximo(JSONArray ops, JSONArray festivos, Llegadas vivos, long ahora) {
        Paso mejor = null;
        long llega = 0;
        for (int i = 0; ops != null && i < ops.length(); i++) {
            JSONObject o = ops.optJSONObject(i);
            if (o == null) continue;
            long listo = ahora + o.optInt("pie") * 1000L, sale = programado(o, festivos, listo, ahora), v = vivos == null ? 0 : enVivo(o, vivos, listo, ahora);
            boolean esVivo = v > 0 && (sale == 0 || v < sale + 10 * 60000L);
            long c = esVivo ? v : sale;
            if (c == 0 || mejor != null && c + o.optInt("dura") * 1000L >= llega) continue;
            mejor = new Paso(); mejor.opcion = o; mejor.cuando = c; mejor.vivo = esVivo; llega = c + o.optInt("dura") * 1000L;
        }
        return mejor;
    }
    private static long programado(JSONObject o, JSONArray festivos, long listo, long ahora) {
        long mejor = 0;
        JSONArray sale = o.optJSONArray("sale");
        for (int n = -1; n < 4; n++) {
            long dia = Salidas.medianoche(ahora, n);
            int d = Salidas.diaDe(festivos, dia);
            JSONArray v = sale == null ? null : sale.optJSONArray(d == 0 ? 2 : d == 6 ? 1 : 0);
            for (int i = 0; v != null && i < v.length(); i++) { long x = dia + v.optInt(i) * 60000L; if (x >= listo && (mejor == 0 || x < mejor)) mejor = x; }
            if (mejor > 0 && n >= 0) break;
        }
        return mejor;
    }
    /** El primer bus que viene en camino y alcanzas a tomar. Si por el mismo punto la ruta pasa dos veces no se sabe en cuál va, y no se cuenta. */
    private static long enVivo(JSONObject o, Llegadas f, long listo, long ahora) {
        long mejor = 0;
        JSONArray ids = o.optJSONArray("ids"), v = o.optJSONArray("v");
        if (ids == null || v == null || ahora / 1000 - f.hora > 180) return 0;
        for (Bus b : f.buses) {
            if (f.hora - b.hora > 300) continue;
            boolean mio = false;
            for (int i = 0; i < ids.length(); i++) mio = mio || b.ruta.equals(ids.optString(i));
            if (!mio) continue;
            double cerca = 170;
            int k = -1, primero = -1, ultimo = -1;
            for (int i = 0; i < v.length(); i++) {
                JSONArray q = v.optJSONArray(i);
                double y = (q.optDouble(0) - b.lat) * 110574, x = (q.optDouble(1) - b.lon) * 110950, d = Math.sqrt(x * x + y * y);
                if (d > 170) continue;
                if (primero < 0) primero = i;
                ultimo = i;
                if (d < cerca) { cerca = d; k = i; }
            }
            if (k < 0 || ultimo - primero > 3) continue;
            int faltan = v.optJSONArray(k).optInt(2, -1);
            if (faltan < 0 || k == 0) continue; // ya pasó, o sigue en el punto de salida
            long x = b.hora * 1000 + faltan * 1000L;
            if (x < ahora) x = ahora;
            if (x >= listo && (mejor == 0 || x < mejor)) mejor = x;
        }
        return mejor;
    }
}
