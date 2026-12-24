package co.busesenvivo.prototipo;
import java.nio.file.*; import java.util.*; import org.json.*;
/** Hace viajes simulados con recorridos de verdad y mide con cuánto tiempo avisa Seguidor. Uso: java Acompanar VIAJES.json [semilla] */
public class Acompanar {
  static final double KX = Math.cos(Math.toRadians(4.65)) * 111320, KY = 110574;
  enum Gps { BUENO, MALO, TUNEL_MITAD, SIN_FINAL, NADA_A_BORDO, NUNCA }
  static double[] en(JSONArray p, double t) throws Exception { int i = 1; while (i < p.length() - 1 && p.getJSONArray(i).getDouble(2) < t) i++; JSONArray a = p.getJSONArray(i - 1), b = p.getJSONArray(i); double L = b.getDouble(2) - a.getDouble(2), f = L <= 0 ? 1 : Math.max(0, Math.min(1, (t - a.getDouble(2)) / L)); return new double[] { a.getDouble(0) + (b.getDouble(0) - a.getDouble(0)) * f, a.getDouble(1) + (b.getDouble(1) - a.getDouble(1)) * f }; }
  static List<Double> alista, baja, cuenta, antigua; static int pudo, faltan, sobran, sinFin, pasadas; static List<String> malos = new ArrayList<>();
  /** vel: cuánto tarda de verdad frente al horario. sePasa: no se baja en la última. */
  static void viaje(JSONObject v, Gps gps, double vel, boolean sePasa, Random z, String nombre) throws Exception {
    JSONArray T = v.getJSONArray("tramos"); long t0 = (long) (T.getJSONObject(0).getLong("sale") - T.getJSONObject(0).getDouble("pie") * 1000 - 120000), ms = t0;
    Seguidor s = new Seguidor(v, ms); List<Object[]> avisos = new ArrayList<>(); long pide = 0; List<long[]> fines = new ArrayList<>(); double[] pos = en(T.getJSONObject(0).getJSONArray("puntos"), 0);
    for (int k = 0; k <= T.length(); k++) {
      boolean fuera = k == T.length(); JSONObject o = T.getJSONObject(fuera ? k - 1 : k); JSONArray p = o.getJSONArray("puntos"); double dura = o.getDouble("dura");
      double[] sube = en(p, 0), de = pos; double camina = Math.hypot((sube[0] - de[0]) * KY, (sube[1] - de[1]) * KX) / 1.3;
      long llegaPie = ms + (long) (camina * 1000), sale = fuera ? ms + 900000 : Math.max(llegaPie, o.getLong("sale")) + (long) (z.nextDouble() * 360000), ini = ms;
      double extra = fuera ? sePasa ? 300 : 0 : 0, desf = 0;
      long fin = fuera ? sale : sale + (long) (dura * vel * 1000);
      for (; ms < fin && !s.terminado(); ms += 1000) {
        double prog = fuera ? 0 : (ms - sale) / 1000.0 / vel; boolean abordo = !fuera && ms >= sale;
        if (fuera) pos = sePasa ? en(p, dura + (ms - ini) / 1000.0) : pos;
        else if (abordo) pos = en(p, prog); else { double f = camina <= 0 ? 1 : Math.min(1, (ms - ini) / 1000.0 / camina); pos = new double[] { de[0] + (sube[0] - de[0]) * f, de[1] + (sube[1] - de[1]) * f }; }
        double fr = abordo ? prog / dura : 0; boolean hay = gps == Gps.BUENO || gps == Gps.MALO && (ms / 60000) % 3 != 0 || gps == Gps.TUNEL_MITAD && !(fr > .3 && fr < .7) || gps == Gps.SIN_FINAL && (fuera || dura - prog > 420 || !abordo) || gps == Gps.NADA_A_BORDO && !abordo;
        List<Seguidor.Aviso> r;
        if (hay && ms >= pide) { double e = gps == Gps.MALO ? 45 : 12; pide = ms + s.cada(ms); r = s.ubicar(pos[0] + z.nextGaussian() * e / KY, pos[1] + z.nextGaussian() * e / KX, e * 1.5, ms); }
        else r = ms % 5000 < 1000 ? s.tic(ms) : Collections.<Seguidor.Aviso>emptyList();
        for (Seguidor.Aviso a : r) avisos.add(new Object[] { a, ms });
        if (abordo && ms % 60000 < 1000 && s.espera() < 0 && !s.terminado() && ms - sale > 180000 && s.falta(ms) < 1e8 && s.titulo(ms).endsWith(" en " + o.getString("baja"))) { cuenta.add(s.resta(ms) - (fin - ms) / 1000.0); if (System.getProperty("raro") != null && s.resta(ms) - (fin - ms) / 1000.0 > 1500) System.out.println("     RARO " + nombre + " tramo " + k + " min " + (ms - sale) / 60000 + " de " + (fin - sale) / 60000 + " resta " + (int) s.resta(ms) + " falta " + (int) s.falta(ms) + " " + s.estado()); antigua.add(s.falta(ms) - (fin - ms) / 1000.0); }
        if (ms % 60000 < 1000) { if (VER != null && nombre.equals("viaje " + VER)) System.out.println("    " + (ms - t0) / 1000 + " " + gps + vel + " falta " + Math.round(s.falta(ms)) + " " + s.estado()); s.titulo(ms); s.texto(ms); if (z.nextInt(6) == 0) { Seguidor n = new Seguidor(v, ms); n.retomar(new JSONObject(s.estado().toString())); s = n; } }
      }
      if (!fuera) { fines.add(new long[] { sale, fin }); pos = en(p, dura); }
    }
    if (VER != null && nombre.equals("viaje " + VER)) { for (long[] f : fines) System.out.println("  a bordo " + (f[0] - t0) / 1000 + " a " + (f[1] - t0) / 1000); for (Object[] a : avisos) System.out.println("  " + ((Long) a[1] - t0) / 1000 + " " + ((Seguidor.Aviso) a[0]).titulo + " · " + ((Seguidor.Aviso) a[0]).texto); }
    if (!s.terminado()) sinFin++;
    for (int k = 0; k < fines.size(); k++) {
      String b = T.getJSONObject(k).getString("baja"); long fin = fines.get(k)[1], sale = fines.get(k)[0]; Double A = null, B = null; int nA = 0;
      for (Object[] a : avisos) { Seguidor.Aviso x = (Seguidor.Aviso) a[0]; long m = (Long) a[1]; if (!x.titulo.endsWith(" en " + b)) continue; double d = (fin - m) / 1000.0; if (x.tipo == Seguidor.ALISTATE) { nA++; if (A == null || d > -60 ) A = d; } if (x.tipo == Seguidor.BAJATE) B = d; }
      if (A == null && B != null) A = B; if (A == null) { faltan++; malos.add("NO AVISÓ " + nombre + " tramo " + k + " " + T.getJSONObject(k).getString("bus")); continue; }
      double posible = (fin - sale) / 1000.0; if (A < Math.min(60, posible * .4)) malos.add(String.format("tarde %.0f s %s tramo %d %s dura %.0f", A, nombre, k, T.getJSONObject(k).getString("bus"), posible)); if (nA > 2) sobran++; alista.add(A); if (B != null) baja.add(B);
    }
    JSONObject u = T.getJSONObject(T.length() - 1); JSONArray up = u.getJSONArray("puntos"); if (sePasa && up.getJSONArray(up.length() - 1).getDouble(2) - u.getDouble("dura") > 90) pudo++;
    boolean aviso = false; for (Object[] a : avisos) if (((Seguidor.Aviso) a[0]).tipo == Seguidor.PASASTE) aviso = true; if (aviso) pasadas++;
  }
  static final String VER = System.getProperty("ver");
  static String q(List<Double> l) { Collections.sort(l); int n = l.size(); return n == 0 ? "-" : String.format("mín %4.0f  5%% %4.0f  mitad %4.0f  95%% %4.0f  máx %5.0f", l.get(0), l.get(n / 20), l.get(n / 2), l.get(n * 19 / 20), l.get(n - 1)); }
  public static void main(String[] a) throws Exception {
    JSONArray V = new JSONArray(new String(Files.readAllBytes(Paths.get(a[0])), "UTF-8")); boolean mal = false;
    for (boolean sePasa : new boolean[] { false, true }) for (Gps g : sePasa ? new Gps[] { Gps.BUENO, Gps.MALO } : Gps.values()) for (double vel : new double[] { .8, 1, 1.5 }) {
      alista = new ArrayList<>(); baja = new ArrayList<>(); cuenta = new ArrayList<>(); antigua = new ArrayList<>(); pudo = faltan = sobran = sinFin = pasadas = 0; malos.clear(); Random z = new Random(a.length > 1 ? Long.parseLong(a[1]) : 5);
      for (int i = 0; i < V.length(); i++) viaje(V.getJSONObject(i), g, vel, sePasa, z, "viaje " + i);
      System.out.printf("%-13s bus x%.1f%s%n   alístate (s antes): %s%n   bájate   (s antes): %s%n   sin aviso %d, repetidos %d, sin terminar %d, 'te pasaste' %d de %d posibles, tarde %d%n", g, vel, sePasa ? " SE PASA" : "", q(alista), q(baja), faltan, sobran, sinFin, pasadas, pudo, malos.size());
      System.out.printf("   minutos mostrados, error en s (menos: muestra de menos): %s%n   contando como los avisos:                               %s%n", q(cuenta), q(antigua));
      for (int i = 0; i < Math.min(4, malos.size()); i++) System.out.println("     " + malos.get(i));
    }
  }
}
