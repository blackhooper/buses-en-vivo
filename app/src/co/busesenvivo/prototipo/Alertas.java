package co.busesenvivo.prototipo;

import java.io.IOException;
import java.util.ArrayList;
import java.util.List;

/** Lee los avisos de TransMilenio (GTFS Realtime, protobuf). Solo lo que hace falta para avisar. */
final class Alertas {
    static final class Aviso {
        String titulo = "", detalle = "";
        int efecto = 8;
        final List<String> rutas = new ArrayList<String>();
        final List<long[]> periodos = new ArrayList<long[]>();

        boolean vigente(long segundos) {
            if (periodos.isEmpty()) return true;
            for (long[] p : periodos) if ((p[0] == 0 || p[0] <= segundos) && (p[1] == 0 || p[1] > segundos)) return true;
            return false;
        }
        /** Identifica el aviso aunque TransMilenio lo repita por ruta o le cambie el orden. */
        String clave() { return Integer.toHexString((efecto + "|" + titulo + "|" + detalle).hashCode()); }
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
    private final byte[] b;
    // Campo que se está leyendo.
    private int n, tipo, desde, hasta;
    private long valor;

    private Alertas(byte[] b) { this.b = b; }

    static Alertas leer(byte[] datos) throws IOException {
        Alertas a = new Alertas(datos);
        try { a.raiz(); } catch (IndexOutOfBoundsException e) { throw new IOException("datos incompletos"); }
        if (a.hora == 0) throw new IOException("los datos no traen hora");
        return a;
    }

    private long varint(int[] p, int fin) throws IOException {
        long r = 0;
        for (int d = 0; d < 64; d += 7) {
            if (p[0] >= fin) throw new IOException("datos incompletos");
            byte x = b[p[0]++];
            r |= (long) (x & 127) << d;
            if (x >= 0) return r;
        }
        throw new IOException("número no válido");
    }
    private boolean campo(int[] p, int fin) throws IOException {
        if (p[0] >= fin) return false;
        long k = varint(p, fin);
        n = (int) (k >>> 3); tipo = (int) (k & 7); valor = 0; desde = hasta = 0;
        if (tipo == 0) valor = varint(p, fin);
        else if (tipo == 2) {
            long l = varint(p, fin);
            if (l < 0 || l > fin - p[0]) throw new IOException("datos incompletos");
            desde = p[0]; hasta = p[0] += (int) l;
        } else if (tipo == 5 || tipo == 1) { p[0] += tipo == 5 ? 4 : 8; if (p[0] > fin) throw new IOException("datos incompletos"); }
        else throw new IOException("no son avisos");
        return true;
    }
    private String texto() throws IOException { return new String(b, desde, hasta - desde, "UTF-8"); }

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
