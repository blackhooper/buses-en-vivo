package co.busesenvivo.prototipo;

import java.io.IOException;
import java.util.ArrayList;
import java.util.List;

/** Lee los avisos de TransMilenio (GTFS Realtime, protobuf). Solo lo que hace falta para avisar. */
final class Alertas extends Pb {
    static final class Aviso {
        String titulo = "", detalle = "";
        int efecto = 8;
        final List<String> rutas = new ArrayList<String>(), paradas = new ArrayList<String>();
        final List<long[]> periodos = new ArrayList<long[]>();

        boolean vigente(long segundos) {
            if (periodos.isEmpty()) return true;
            for (long[] p : periodos) if ((p[0] == 0 || p[0] <= segundos) && (p[1] == 0 || p[1] > segundos)) return true;
            return false;
        }
        /** Desde cuándo rige, en segundos. 0 si no lo dice. */
        long empezo(long ahora) { long m = 0; for (long[] p : periodos) if (p[0] <= ahora && p[0] > m) m = p[0]; return m; }
        /** Identifica el aviso aunque TransMilenio lo repita por ruta, le cambie el orden o corrija el detalle. */
        String clave() { return Integer.toHexString((efecto + "|" + titulo.toLowerCase().replaceAll("\\W+", " ").trim()).hashCode()); }
        String tipo() {
            switch (efecto) {
                case 1: return "Sin servicio";
                case 2: return "Servicio reducido";
                case 3: return "Demoras";
                case 4: return "Desvío";
                case 5: return "Servicio adicional";
                case 6: return "Servicio modificado";
                case 9: return "Parada trasladada";
                default: return "Aviso";
            }
        }
    }

    long hora;
    final List<Aviso> avisos = new ArrayList<Aviso>();

    private Alertas(byte[] b) { super(b); }

    static Alertas leer(byte[] datos) throws IOException {
        Alertas a = new Alertas(datos);
        try { a.raiz(); } catch (IndexOutOfBoundsException e) { throw new IOException("datos incompletos"); }
        if (a.hora == 0) throw new IOException("los datos no traen hora");
        return a;
    }

    private void raiz() throws IOException {
        int[] p = { 0 };
        while (campo(p, b.length)) {
            if (tipo != 2) continue;
            int d = desde, h = hasta;
            if (n == 1) { int[] q = { d }; while (campo(q, h)) if (n == 3) hora = valor; }
            else if (n == 2) { int[] q = { d }; while (campo(q, h)) if (n == 5 && tipo == 2) aviso(desde, hasta); }
        }
    }
    private void aviso(int d, int h) throws IOException {
        Aviso a = new Aviso();
        int[] p = { d };
        while (campo(p, h)) {
            int x = desde, y = hasta;
            if (n == 7 && tipo == 0) a.efecto = (int) valor;
            if (tipo != 2) continue;
            if (n == 1) { long[] v = new long[2]; int[] q = { x }; while (campo(q, y)) if (n == 1 || n == 2) v[n - 1] = valor; a.periodos.add(v); }
            else if (n == 5) {
                int[] q = { x };
                while (campo(q, y)) {
                    if (tipo != 2) continue;
                    if (n == 2) a.rutas.add(texto());
                    else if (n == 5) a.paradas.add(texto());
                    else if (n == 4) { int fin = hasta; int[] t = { desde }; while (campo(t, fin)) if (n == 5 && tipo == 2) a.rutas.add(texto()); }
                }
            } else if (n == 10) a.titulo = traducido(x, y);
            else if (n == 11) a.detalle = traducido(x, y);
        }
        if (a.titulo.isEmpty()) a.titulo = a.detalle;
        avisos.add(a);
    }
    private String traducido(int d, int h) throws IOException { // prefiere español
        String mejor = null;
        int[] p = { d };
        while (campo(p, h)) {
            if (n != 1 || tipo != 2) continue;
            String t = "", idioma = "";
            int fin = hasta;
            int[] q = { desde };
            while (campo(q, fin)) { if (tipo != 2) continue; if (n == 1) t = texto(); if (n == 2) idioma = texto(); }
            if (mejor == null || idioma.startsWith("es")) mejor = t;
        }
        return mejor == null ? "" : mejor.replaceAll("<[^>]*>", " ").replace("&nbsp;", " ").replace("&amp;", "&").replaceAll("\\s+", " ").trim();
    }
}
