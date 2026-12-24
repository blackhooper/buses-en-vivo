package co.busesenvivo.prototipo;

import java.util.ArrayList;
import java.util.List;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Sabe por dónde va la persona en su viaje y decide cuándo avisarle. No usa nada de Android, para poder probarlo con recorridos simulados.
 *
 * Con GPS compara la posición con el recorrido del bus. Sin GPS sigue contando con el horario desde lo último que supo,
 * un poco más rápido de lo normal: es mejor avisar antes que tarde. Ese adelanto es solo para decidir cuándo avisar (falta);
 * los minutos que se muestran (resta) salen de por dónde va y de lo rápido o lento que ha ido el bus.
 */
class Seguidor {
    static final int ALISTATE = 1, BAJATE = 2, PASASTE = 3, FIN = 4;
    static class Aviso {
        final int tipo; final String titulo, texto, voz; // voz: lo que se oye
        Aviso(int tipo, String titulo, String texto) { this(tipo, titulo, texto, ""); }
        Aviso(int tipo, String titulo, String texto, String voz) { this.tipo = tipo; this.titulo = titulo; this.texto = texto; this.voz = voz.isEmpty() ? titulo + ". " + texto : voz; }
    }
    /** Un bus del viaje. */
    private static class Tramo {
        String bus, sube, donde, baja;
        String alistate, bajate, pasaste; // frases para oír, si la interfaz mandó otras
        long sale;                    // hora prevista, en milisegundos
        double dura, pie;             // segundos a bordo, y a pie antes de tomarlo
        double[] x, y, t, m;          // recorrido: metros este y norte, segundos desde que se sube, metros andados
        int[] paradas;
        double fin;                   // metros hasta la bajada
        double metros(double[] v, double s) { // v en el metro s del recorrido
            int i = 1; while (i < m.length - 1 && m[i] < s) i++;
            double L = m[i] - m[i - 1], f = L <= 0 ? 1 : Math.max(0, Math.min(1, (s - m[i - 1]) / L));
            return v[i - 1] + (v[i] - v[i - 1]) * f;
        }
        int fin() { return paradas[paradas.length - 1]; }
    }
    private static class Lectura { long ms; double s; Lectura(long ms, double s) { this.ms = ms; this.s = s; } }

    private final List<Lectura> otro = new ArrayList<Lectura>();

    private static final double KX = Math.cos(Math.toRadians(4.65)) * 111320, KY = 110574;
    private static final long SIN_SENAL = 45000;
    private static final double PRISA = 1.2; // sin señal, el bus se supone un poco más rápido que el horario
    private final int antes, proxima, corto; // segundos de anticipación; el segundo, si ya no hay más paradas en medio

    private final String destino;
    private final List<Tramo> tramos = new ArrayList<Tramo>();
    private int k;                    // bus actual; igual a tramos.size() cuando ya se avisó la última bajada
    private boolean abordo, listo;    // listo: ya se avisó "alístate" en este tramo
    private boolean calculado;        // lo último se avisó sin señal
    private double s;                 // metros andados en el recorrido
    private double ritmo = 1;         // cuánto más rápido va que el horario
    private long visto;               // última lectura útil del GPS
    private long desde;               // desde cuándo espera el bus actual
    private long bajo;                // cuándo se le dijo que se bajara del tramo anterior
    private boolean paso;             // ya se le avisó que se pasó
    private int seguidasLejos;
    private double lejos;             // metros a la parada donde se sube, en la última lectura
    private double ux, uy; private boolean hayPunto;
    private boolean estuvoCerca, terminado;
    private double marcha = 1;        // segundos del horario que avanza por cada segundo de verdad; menos de 1 si va atrasándose
    private final List<Lectura> andado = new ArrayList<Lectura>();
    private final List<Lectura> camino = new ArrayList<Lectura>(), pasada = new ArrayList<Lectura>();

    Seguidor(JSONObject v, long ahora) throws JSONException {
        destino = v.getString("destino");
        JSONObject g = v.optJSONObject("guia");
        antes = segundos(g, "antes", 180); proxima = segundos(g, "proxima", 300); corto = segundos(g, "corto", 240);
        JSONArray a = v.getJSONArray("tramos");
        for (int i = 0; i < a.length(); i++) {
            JSONObject o = a.getJSONObject(i);
            Tramo r = new Tramo();
            r.bus = o.getString("bus"); r.sube = o.getString("sube"); r.donde = o.optString("donde"); r.baja = o.getString("baja");
            JSONObject d = o.optJSONObject("dice");
            r.alistate = frase(d, "alistate"); r.bajate = frase(d, "bajate"); r.pasaste = frase(d, "pasaste");
            r.sale = o.getLong("sale"); r.dura = o.getDouble("dura"); r.pie = o.optDouble("pie", 0);
            JSONArray p = o.getJSONArray("puntos"), q = o.getJSONArray("paradas");
            int n = p.length();
            if (n < 2 || q.length() < 2) throw new JSONException("recorrido vacío");
            r.x = new double[n]; r.y = new double[n]; r.t = new double[n]; r.m = new double[n];
            for (int j = 0; j < n; j++) {
                JSONArray c = p.getJSONArray(j);
                r.y[j] = c.getDouble(0) * KY; r.x[j] = c.getDouble(1) * KX; r.t[j] = c.getDouble(2);
                if (j > 0) r.m[j] = r.m[j - 1] + Math.hypot(r.x[j] - r.x[j - 1], r.y[j] - r.y[j - 1]);
            }
            r.paradas = new int[q.length()];
            for (int j = 0; j < r.paradas.length; j++) { r.paradas[j] = q.getInt(j); if (r.paradas[j] < 0 || r.paradas[j] >= n) throw new JSONException("parada fuera del recorrido"); }
            r.fin = r.m[r.fin()];
            tramos.add(r);
        }
        if (tramos.isEmpty()) throw new JSONException("viaje vacío");
        desde = ahora;
    }

    private static int segundos(JSONObject g, String que, int siFalta) { return g == null || !g.has(que) ? siFalta : Math.max(60, Math.min(900, g.optInt(que, siFalta))); }
    private static String frase(JSONObject d, String que) { String t = d == null ? "" : d.optString(que); return t.length() > 300 ? t.substring(0, 300) : t; }
    int buses() { return tramos.size(); }

    /** Para seguir donde iba si Android cierra la app. */
    JSONObject estado() throws JSONException {
        return new JSONObject().put("k", k).put("abordo", abordo).put("listo", listo).put("calculado", calculado).put("s", s).put("ritmo", ritmo).put("visto", visto).put("desde", desde).put("bajo", bajo).put("lejos", lejos).put("estuvoCerca", estuvoCerca).put("paso", paso).put("marcha", marcha);
    }
    void retomar(JSONObject o) throws JSONException {
        int n = o.getInt("k"); if (n < 0 || n > tramos.size()) throw new JSONException("tramo");
        k = n; abordo = o.getBoolean("abordo"); listo = o.getBoolean("listo"); calculado = o.getBoolean("calculado"); s = o.getDouble("s"); ritmo = o.getDouble("ritmo");
        visto = o.getLong("visto"); desde = o.getLong("desde"); bajo = o.getLong("bajo"); lejos = o.getDouble("lejos"); estuvoCerca = o.getBoolean("estuvoCerca"); paso = o.getBoolean("paso"); marcha = o.optDouble("marcha", 1);
    }

    boolean terminado() { return terminado; }
    /** Hora prevista de la última bajada, en milisegundos. */
    long llegada() { Tramo r = tramos.get(tramos.size() - 1); return r.sale + (long) (r.dura * 1000); }
    boolean conSenal(long ahora) { return visto > 0 && ahora - visto <= SIN_SENAL; }

    /** Segundos que faltan para la bajada; muy grande si todavía no se ha subido. */
    double falta(long ahora) {
        if (k >= tramos.size()) return 0;
        Tramo r = tramos.get(k);
        if (abordo) {
            double resto = (r.t[r.fin()] - r.metros(r.t, Math.min(s, r.fin))) / ritmo, pasados = (ahora - visto) / 1000.0;
            return Math.max(0, resto - pasados * (pasados * 1000 > SIN_SENAL ? PRISA : 1));
        }
        if (conSenal(ahora)) return 1e9; // se ve que no ha arrancado
        return Math.max(0, r.dura - Math.max(0, ahora - arranque(r)) / 1000.0 * PRISA);
    }
    /** Segundos del horario que quedan hasta la bajada, desde donde va; sin señal, sigue al paso que traía. */
    private double porAndar(long ahora) {
        if (k >= tramos.size()) return 0;
        Tramo r = tramos.get(k);
        if (!abordo) return Math.max(0, r.dura - (conSenal(ahora) ? 0 : Math.max(0, ahora - arranque(r) - 60000) / 1000.0));
        return Math.max(0, r.t[r.fin()] - r.metros(r.t, Math.min(s, r.fin)) - (ahora - visto) / 1000.0 * marcha(ahora));
    }
    /** Segundos que de verdad pueden faltar para la bajada: lo que se muestra. */
    double resta(long ahora) { return porAndar(ahora) / marcha(ahora); }
    /** Entre más tiempo sin señal, menos dice el paso que traía y más el horario. */
    private double marcha(long ahora) { return abordo ? 1 + (marcha - 1) * Math.exp(-Math.max(0, ahora - visto - SIN_SENAL) / 600000.0) : 1; }
    /** "unos 12 min"; si hace rato no hay señal, un rango que se va abriendo. */
    private String aproximado(long ahora) {
        double f = resta(ahora) / 60, sin = conSenal(ahora) || !abordo ? 0 : (ahora - visto) / 60000.0;
        if (sin < 2) return minutos(f * 60);
        int de = (int) Math.floor(f * .9), a = (int) Math.ceil(f + 1 + sin * .3);
        return de < 2 ? "menos de " + Math.max(3, a) + " min" : "entre " + de + " y " + Math.max(de + 2, a) + " min";
    }
    /** Lo más temprano que pudo subirse, si no hay señal que lo muestre. */
    private long arranque(Tramo r) {
        long a = Math.max(desde, visto);
        double caminando = estuvoCerca ? 0 : visto >= desde ? lejos / 1.4 : r.pie;
        if (caminando > 100 || visto < desde) a += (long) (caminando * 1000);
        return Math.max(a, r.sale - 60000);
    }
    /** Paradas que faltan, contando la de la bajada. */
    private int paradas(long ahora) { return paradas(ahora, falta(ahora) * ritmo); }
    private int paradas(long ahora, double plan) {
        Tramo r = tramos.get(k); int n = 0; double donde = s;
        if (!abordo || !conSenal(ahora)) { double va = r.t[r.fin()] - plan; int i = 0; while (i < r.fin() && r.t[i + 1] <= va) i++; donde = r.m[i]; }
        for (int p : r.paradas) if (r.m[p] > donde + 50) n++;
        return Math.max(1, n);
    }

    /** Llegó una posición. precision: error en metros. */
    List<Aviso> ubicar(double lat, double lon, double precision, long ahora) {
        List<Aviso> v = new ArrayList<Aviso>();
        if (terminado || precision > 120 || ahora < visto) return v;
        double px = lon * KX, py = lat * KY, dt = visto > 0 ? (ahora - visto) / 1000.0 : 1e6;
        if (hayPunto && Math.hypot(px - ux, py - uy) > 35 * dt + 250 && dt < 120) return v; // salto imposible: rebote de la señal
        boolean volvio = calculado;
        ux = px; uy = py; hayPunto = true;
        if (k > 0 && ahora - bajo < 15 * 60000) anterior(px, py, ahora, volvio, v);
        if (k < tramos.size()) {
            Tramo r = tramos.get(k);
            lejos = Math.hypot(px - r.x[0], py - r.y[0]);
            if (lejos < 200) estuvoCerca = true;
            if (!abordo) { subir(r, px, py, ahora); if (!abordo && k + 1 < tramos.size() && yaVaEn(tramos.get(k + 1), px, py, ahora)) return adelantar(ahora, v); }
            else avanzar(r, px, py, ahora, dt);
            int f = r.fin();
            // Aunque no haya podido seguir el recorrido (un desvío, por ejemplo), estar al lado de la parada manda.
            double recto = Math.hypot(px - r.x[f], py - r.y[f]);
            if (abordo && recto < 220 && s > r.fin - 1500) s = Math.max(s, r.fin - recto);
            else if (!abordo && recto < 300 && Math.hypot(r.x[0] - r.x[f], r.y[0] - r.y[f]) > 800) { abordo = true; s = Math.max(0, r.fin - recto); }
        }
        visto = ahora;
        if (listo && calculado && abordo && falta(ahora) > 2 * antes) listo = false; // el aviso por horario se adelantó mucho: se repite al acercarse
        calculado = false;
        revisar(ahora, v);
        return v;
    }
    /** Pasa el tiempo, con o sin señal. */
    List<Aviso> tic(long ahora) {
        List<Aviso> v = new ArrayList<Aviso>();
        if (!terminado) revisar(ahora, v);
        return v;
    }

    /** Punto del recorrido más cercano: {distancia, metros}. Entre desdeS y hastaS; con empate prefiere cerca de esperado. */
    private static double[] proyectar(Tramo r, double px, double py, double desdeS, double hastaS, double esperado) {
        double[] mejor = null; double nota = 1e18;
        for (int i = 1; i < r.x.length; i++) {
            if (r.m[i] < desdeS || r.m[i - 1] > hastaS) continue;
            double dx = r.x[i] - r.x[i - 1], dy = r.y[i] - r.y[i - 1], L = dx * dx + dy * dy, f = L <= 0 ? 0 : Math.max(0, Math.min(1, ((px - r.x[i - 1]) * dx + (py - r.y[i - 1]) * dy) / L));
            double d = Math.hypot(px - r.x[i - 1] - f * dx, py - r.y[i - 1] - f * dy), a = r.m[i - 1] + f * Math.sqrt(L), n = d + Math.abs(a - esperado) * .03;
            if (n < nota) { nota = n; mejor = new double[] { d, a }; }
        }
        return mejor;
    }
    private static void anotar(List<Lectura> l, long ms, double s) { l.add(new Lectura(ms, s)); while (l.size() > 2 && ms - l.get(0).ms > 180000) l.remove(0); }
    /** Avanzó como un bus: unos 250 metros, más rápido que alguien a pie. */
    private static boolean rueda(List<Lectura> l) {
        Lectura z = l.get(l.size() - 1);
        for (Lectura a : l) if (z.s - a.s >= 250 && (z.s - a.s) / Math.max(1, (z.ms - a.ms) / 1000.0) >= 2.2) return true;
        return false;
    }

    /** ¿Va ya en el bus que sigue, aunque no se le vio tomar este? */
    private boolean yaVaEn(Tramo q, double px, double py, long ahora) {
        double[] p = proyectar(q, px, py, 0, q.fin, otro.isEmpty() ? 0 : otro.get(otro.size() - 1).s);
        if (p == null || p[0] > 100) { otro.clear(); return false; }
        anotar(otro, ahora, p[1]);
        return p[1] >= 400 && otro.get(otro.size() - 1).s - otro.get(0).s >= 400 && rueda(otro);
    }
    private List<Aviso> adelantar(long ahora, List<Aviso> v) {
        s = otro.get(otro.size() - 1).s; otro.clear(); camino.clear(); pasada.clear(); k++; abordo = true; listo = calculado = estuvoCerca = false; ritmo = marcha = 1; andado.clear(); desde = bajo = visto = ahora; seguidasLejos = 0;
        revisar(ahora, v); return v;
    }

    private void subir(Tramo r, double px, double py, long ahora) {
        double[] p = proyectar(r, px, py, 0, r.fin, camino.isEmpty() ? 0 : camino.get(camino.size() - 1).s);
        if (p == null || p[0] > 150) { camino.clear(); return; }
        if (!camino.isEmpty() && ahora - camino.get(camino.size() - 1).ms > 180000 && p[1] < 600) camino.clear();
        anotar(camino, ahora, p[1]);
        if (p[1] >= 150 && rueda(camino) || estuvoCerca && p[1] >= 600) { abordo = true; s = p[1]; ritmo = marcha = 1; andado.clear(); seguidasLejos = 0; }
    }
    private void avanzar(Tramo r, double px, double py, long ahora, double dt) {
        double va = falta(ahora), esperado = Math.max(s, conSenal(ahora) ? s : metrosEn(r, r.t[r.fin()] - va * ritmo));
        double[] p = proyectar(r, px, py, s - 200, s + 35 * dt + 300, esperado);
        if (p != null && p[0] <= 200) { seguidasLejos = 0; s = Math.max(s - 200, p[1]); }
        else {
            // Tres lecturas seguidas fuera de donde debería ir: si están sobre otra parte del recorrido, esa es la buena. Si no, es un desvío y sigue contando el horario.
            if (++seguidasLejos < 3) return;
            p = proyectar(r, px, py, 0, 1e9, s);
            if (p[0] > 100) return;
            s = p[1]; seguidasLejos = 0; camino.clear(); andado.clear();
        }
        anotar(camino, ahora, s); medirMarcha(r, ahora);
        Lectura a = camino.get(0); double real = (ahora - a.ms) / 1000.0;
        if (real >= 45) { double prev = r.metros(r.t, Math.min(s, r.fin)) - r.metros(r.t, Math.min(a.s, r.fin)); ritmo += (Math.max(1, Math.min(1.7, prev / real)) - ritmo) * .2; }
    }
    /** Compara los últimos 20 minutos con el horario. Pesa poco al principio, para no exagerar por un semáforo. */
    private void medirMarcha(Tramo r, long ahora) {
        if (andado.size() > 1 && marcha == 1 && s - andado.get(0).s < 150) andado.clear(); // todavía no arranca: esperar no es ir lento
        andado.add(new Lectura(ahora, s)); while (andado.size() > 2 && ahora - andado.get(0).ms > 1200000) andado.remove(0);
        Lectura a = andado.get(0); double real = (ahora - a.ms) / 1000.0, plan = r.metros(r.t, Math.min(s, r.fin)) - r.metros(r.t, Math.min(a.s, r.fin));
        if (andado.size() < 2) return;
        marcha = Math.max(Math.max(.5, 1 - Math.max(0, plan) / 480), // con poco recorrido todavía no se sabe si va lento
                Math.min(1.6, (Math.max(0, plan) + 150) / (real + 150)));
    }
    private static double metrosEn(Tramo r, double t) { int i = 1; while (i < r.t.length - 1 && r.t[i] < t) i++; double L = r.t[i] - r.t[i - 1]; return r.m[i - 1] + (r.m[i] - r.m[i - 1]) * (L <= 0 ? 1 : Math.max(0, Math.min(1, (t - r.t[i - 1]) / L))); }

    /** Después de decirle que se baje: mira si siguió derecho, o si se le dijo antes de tiempo por falta de señal. */
    private void anterior(double px, double py, long ahora, boolean volvio, List<Aviso> v) {
        Tramo r = tramos.get(k - 1); if (abordo) return;
        double[] p = proyectar(r, px, py, 0, 1e9, r.fin);
        if (p == null || p[0] > 120) { pasada.clear(); return; }
        if (volvio && p[1] < r.fin - 700) { k--; abordo = true; s = p[1]; listo = false; camino.clear(); pasada.clear(); return; }
        anotar(pasada, ahora, p[1]);
        if (paso || p[1] < r.fin + 280 || !rueda(pasada)) return;
        if (k < tramos.size()) { Tramo q = tramos.get(k); double[] z = proyectar(q, px, py, 0, q.fin, 0); if (z != null && z[0] < 120) return; } // el siguiente bus va por la misma vía
        paso = true;
        v.add(new Aviso(PASASTE, "Te pasaste de " + r.baja, "Bájate en la próxima parada y devuélvete.", r.pasaste));
    }

    private void revisar(long ahora, List<Aviso> v) {
        if (k >= tramos.size()) {
            Tramo r = tramos.get(k - 1);
            boolean alla = hayPunto && conSenal(ahora) && Math.hypot(ux - r.x[r.fin()], uy - r.y[r.fin()]) < 300;
            if (alla && ahora - bajo >= 210000 || ahora - bajo >= 600000) { terminado = true; v.add(new Aviso(FIN, "Llegaste a " + r.baja, "")); }
            return;
        }
        Tramo r = tramos.get(k);
        double f = falta(ahora); boolean ve = conSenal(ahora);
        if (!listo && !abordo && estuvoCerca && r.dura <= corto) { // no habría tiempo de avisar en el camino
            listo = true; int c = r.paradas.length - 1;
            v.add(new Aviso(ALISTATE, "Alístate: te bajas en " + r.baja, "El trayecto en " + r.bus + " es corto: " + (c == 1 ? "1 parada" : c + " paradas") + ", " + minutos(r.dura) + ".", contada(r.alistate, c, r.dura)));
        }
        if (f > 1e8) return;
        int n = paradas(ahora);
        boolean ya = ve ? abordo && r.fin - s <= 230 : f <= 20;
        if (ya) {
            String luego = k + 1 < tramos.size() ? despues(tramos.get(k + 1)) : "Alista tus cosas y bájate.";
            v.add(new Aviso(BAJATE, "Bájate en " + r.baja, ve ? luego : "Por el horario ya estás llegando; mira el nombre de la parada. " + luego,
                    r.bajate.isEmpty() || ve ? r.bajate : "No tengo señal. Por el horario ya estás llegando; confirma la parada. " + r.bajate));
            k++; abordo = listo = estuvoCerca = paso = false; calculado = !ve; bajo = desde = ahora; s = 0; ritmo = marcha = 1; andado.clear(); camino.clear(); pasada.clear();
            return;
        }
        // Entre más tiempo lleve sin señal, menos exacta es la cuenta: avisa con más anticipación.
        double previo = antes + (ve ? 0 : Math.min(300, (ahora - (abordo ? visto : arranque(r))) / 1000.0 * .1));
        if (!listo && (f <= previo || n == 1 && f <= proxima)) {
            listo = true; calculado = !ve;
            String t = (n == 1 ? "Es la próxima parada" : "Faltan " + n + " paradas") + ", " + aproximado(ahora) + ".";
            v.add(new Aviso(ALISTATE, "Alístate: te bajas en " + r.baja, t + (k + 1 < tramos.size() ? " " + despues(tramos.get(k + 1)) : ""), contada(r.alistate, n, resta(ahora))));
        }
    }
    /** Pone en la frase lo que solo se sabe en el momento: {paradas} es "Es la próxima parada" o "Faltan 3 paradas", y {tiempo}, "unos 3 min". */
    private static String contada(String t, int n, double f) { return t.replace("{paradas}", n == 1 ? "Es la próxima parada" : "Faltan " + n + " paradas").replace("{tiempo}", minutos(f)); }
    private static String despues(Tramo r) { return "Luego toma " + r.bus + " en " + r.sube + (r.donde.isEmpty() ? "" : ", " + r.donde) + "."; }
    private static String minutos(double f) { int m = (int) Math.round(f / 60); return m <= 1 ? "menos de 2 min" : "unos " + (m > 20 ? (m + 4) / 5 * 5 : m) + " min"; }

    /** El número del bus que se espera, o -1 si ya va a bordo o ya llegó. */
    int espera() { return abordo || k >= tramos.size() ? -1 : k; }
    String bus() { return k < tramos.size() ? tramos.get(k).bus : ""; }
    /** Cuánto del viaje va andado, de 0 a 100, contando el tiempo en los buses. */
    int avance(long ahora) {
        double todo = 0, va = 0;
        for (int i = 0; i < tramos.size(); i++) { Tramo r = tramos.get(i); todo += r.dura; if (i < k) va += r.dura; else if (i == k && abordo) va += Math.max(0, r.dura - Math.min(r.dura, porAndar(ahora))); }
        return todo <= 0 ? 0 : (int) Math.round(va / todo * 100);
    }
    /** Hora estimada de la última bajada, en milisegundos. pasa: cuándo llega el bus que se espera, si se sabe en vivo; si no, 0. Devuelve 0 si no hay cómo saberlo. */
    long llegaria(long ahora, long pasa) {
        if (k < tramos.size() && !abordo && pasa <= 0 && !conSenal(ahora) && ahora > tramos.get(k).sale + 600000) return 0;
        double t = ahora;
        for (int i = k; i < tramos.size(); i++) {
            Tramo r = tramos.get(i);
            if (i == k && abordo) t += resta(ahora) * 1000; else t = Math.max(i == k && pasa > 0 ? pasa : r.sale, t + (i == k ? 0 : r.pie * 1000)) + r.dura * 1000;
        }
        return (long) t;
    }
    /** Lo que sigue después de la próxima bajada, o "". */
    String luego() { return abordo && k + 1 < tramos.size() ? despues(tramos.get(k + 1)) : ""; }
    /** Va a bordo y todavía no hay nada que hacer: se puede contar otra cosa sin tapar un aviso. */
    boolean tranquilo(long ahora) { return abordo && !listo && falta(ahora) > antes + 90 && paradas(ahora) > 2; }

    /** Lo que se ve en la notificación fija. */
    String titulo(long ahora) {
        if (k >= tramos.size()) return "Bájate en " + tramos.get(k - 1).baja;
        Tramo r = tramos.get(k);
        return !abordo ? "Toma " + r.bus + " en " + r.sube + (r.donde.isEmpty() ? "" : ", " + r.donde) : "Te bajas en " + r.baja;
    }
    String texto(long ahora) {
        if (k >= tramos.size()) return "Vas a " + destino;
        Tramo r = tramos.get(k);
        if (!abordo) return "Te aviso antes de " + r.baja;
        int n = paradas(ahora, porAndar(ahora));
        return (n == 1 ? "Es la próxima parada" : "Faltan " + n + " paradas" + (k + 1 < tramos.size() ? " para el transbordo" : "")) + ", " + aproximado(ahora);
    }
    /** Cada cuánto pedir la posición, en milisegundos: seguido solo cuando ya falta poco. */
    long cada(long ahora) {
        if (k >= tramos.size()) return 10000;
        double f = falta(ahora); return !abordo ? 15000 : f > 900 ? 30000 : f > 420 ? 15000 : 5000;
    }
}
