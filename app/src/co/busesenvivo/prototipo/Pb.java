package co.busesenvivo.prototipo;

import java.io.IOException;

/** Lector mínimo de protobuf, para los archivos GTFS Realtime. */
class Pb {
    final byte[] b;
    // Campo que se está leyendo.
    int n, tipo, desde, hasta;
    long valor;

    Pb(byte[] b) { this.b = b; }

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
    /** Avanza al campo siguiente. En los de tipo 5, valor trae los bits del número decimal. */
    boolean campo(int[] p, int fin) throws IOException {
        if (p[0] >= fin) return false;
        long k = varint(p, fin);
        n = (int) (k >>> 3); tipo = (int) (k & 7); valor = 0; desde = hasta = 0;
        if (tipo == 0) valor = varint(p, fin);
        else if (tipo == 2) {
            long l = varint(p, fin);
            if (l < 0 || l > fin - p[0]) throw new IOException("datos incompletos");
            desde = p[0]; hasta = p[0] += (int) l;
        } else if (tipo == 5 || tipo == 1) {
            int a = p[0];
            p[0] += tipo == 5 ? 4 : 8;
            if (p[0] > fin) throw new IOException("datos incompletos");
            if (tipo == 5) valor = b[a] & 255 | (b[a + 1] & 255) << 8 | (b[a + 2] & 255) << 16 | (b[a + 3] & 255) << 24;
        } else throw new IOException("formato desconocido");
        return true;
    }
    String texto() throws IOException { return new String(b, desde, hasta - desde, "UTF-8"); }
}
