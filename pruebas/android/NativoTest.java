// Prueba la parte Android con Robolectric 4.11.1: avisos, widget, puente con la interfaz y órdenes NFC permitidas. Datos inventados.
package co.busesenvivo.prototipo;
import static org.junit.Assert.*;
import android.app.*; import android.content.*; import android.graphics.*; import android.net.Uri; import android.view.View; import android.widget.*; import android.app.job.*; import android.webkit.*;
import java.io.*; import java.util.*; import java.lang.reflect.*;
import org.junit.*; import org.junit.runner.RunWith; import org.robolectric.*; import org.robolectric.annotation.*; import org.robolectric.shadows.*;
@RunWith(RobolectricTestRunner.class) @Config(sdk = 34) @GraphicsMode(GraphicsMode.Mode.NATIVE)
public class NativoTest {
  static void var(ByteArrayOutputStream o, long v) { while (v > 127) { o.write((int) (v & 127 | 128)); v >>>= 7; } o.write((int) v); }
  static byte[] m(Object... x) throws Exception { ByteArrayOutputStream o = new ByteArrayOutputStream(); for (int i = 0; i < x.length; i += 2) { int n = (Integer) x[i]; Object v = x[i + 1]; if (v instanceof Number) { var(o, n << 3); var(o, ((Number) v).longValue()); } else { byte[] b = v instanceof String ? ((String) v).getBytes("UTF-8") : (byte[]) v; var(o, n << 3 | 2); var(o, b.length); o.write(b); } } return o.toByteArray(); }
  static byte[] tr(String t) throws Exception { return m(1, m(1, "English", 2, "en"), 1, m(1, t, 2, "es")); }
  static byte[] aviso(long desde, int efecto, String t, String d, String... rutas) throws Exception { ByteArrayOutputStream o = new ByteArrayOutputStream(); o.write(m(1, m(1, desde), 7, efecto, 10, tr(t), 11, tr(d))); for (String r : rutas) o.write(m(5, m(2, r))); return m(1, "x", 5, o.toByteArray()); }
  static long ya() { return System.currentTimeMillis() / 1000; }
  static byte[] feed(byte[]... e) throws Exception { ByteArrayOutputStream o = new ByteArrayOutputStream(); o.write(m(1, m(1, "2.0", 3, ya()))); for (byte[] x : e) o.write(m(2, x)); return o.toByteArray(); }
  Context c; NotificationManager n;
  String pedido(boolean a) { return "{\"avisos\":" + a + ",\"cada\":30,\"wifi\":false,\"rutas\":[{\"id\":\"1\",\"l\":\"B46\",\"c\":\"#80ba27\",\"t\":\"#1c2430\",\"n\":\"Portal Norte\"},{\"id\":\"2\",\"l\":\"H116/C116\",\"c\":\"#00608b\",\"t\":\"#ffffff\",\"n\":\"San Carlos ↔ Fontanar del Río\"},{\"id\":\"3\",\"l\":\"F19\",\"c\":\"#e51a23\",\"t\":\"#ffffff\",\"n\":\"Portal Américas\"}]}"; }
  @Before public void a() { c = RuntimeEnvironment.getApplication(); n = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE); }
  int cuantas() { return Shadows.shadowOf(n).size(); }

  @Test public void avisos() throws Exception {
    Vigia.seguir(c, pedido(true));
    JobInfo j = ((JobScheduler) c.getSystemService(Context.JOB_SCHEDULER_SERVICE)).getPendingJob(1); assertNotNull(j); assertEquals(1800000, j.getIntervalMillis()); assertTrue(j.isPersisted());
    byte[] viejo = aviso(0, 4, "Desvío por obras", "Va por la <b>calle 13</b>", "1");
    Vigia.aplicar(c, feed(viejo)); assertEquals("lo que ya estaba no se notifica", 0, cuantas());
    byte[] nuevo = aviso(ya() - 60, 1, "Sin servicio en F19", "", "3", "99"), ajeno = aviso(0, 4, "Otra ruta", "", "77"), luego = aviso(ya() + 9999, 4, "Mañana cambia", "", "2");
    Vigia.aplicar(c, feed(viejo, nuevo, ajeno, luego)); assertEquals(1, cuantas());
    Notification x = Shadows.shadowOf(n).getAllNotifications().get(0); assertEquals("F19: Sin servicio", x.extras.getString("android.title")); assertEquals("Sin servicio en F19", x.extras.getString("android.text"));
    Vigia.aplicar(c, feed(viejo, nuevo, ajeno, luego)); assertEquals("no se repite", 1, cuantas());
    Vigia.aplicar(c, feed(nuevo, aviso(ya() - 5, 4, "Mañana cambia", "", "2"))); assertEquals("avisa cuando empieza", 2, cuantas()); Vigia.aplicar(c, feed()); Vigia.aplicar(c, feed(nuevo)); assertEquals("un archivo vacío no hace repetir", 2, cuantas());
    assertEquals("Varios avisos", new org.json.JSONObject(estados(feed(viejo, aviso(0, 3, "Demoras", "", "1")))).getString("1"));
    int k = cuantas(); Vigia.seguir(c, pedido(false)); Vigia.aplicar(c, feed(aviso(0, 3, "Nuevo", "", "1"))); assertEquals(k, cuantas());
    assertNull("sin avisos ni widget no gasta datos", ((JobScheduler) c.getSystemService(Context.JOB_SCHEDULER_SERVICE)).getPendingJob(1));
    try { Vigia.aplicar(c, "<html>".getBytes()); fail(); } catch (IOException bien) { }
    byte[] corto = Arrays.copyOf(feed(nuevo), 40); try { Vigia.aplicar(c, corto); fail(); } catch (IOException bien) { }
  }
  String estados(byte[] f) throws Exception { Vigia.aplicar(c, f); return Vigia.guardado(c).getString("estados", ""); }

  void foto(String nombre, int w, int h, String pie) throws Exception {
    RemoteViews r = Widget.vista(c, h, pie); View v = r.apply(c, new FrameLayout(c)); int e = 1;
    v.measure(View.MeasureSpec.makeMeasureSpec(w * e, View.MeasureSpec.EXACTLY), View.MeasureSpec.makeMeasureSpec(h * e, View.MeasureSpec.EXACTLY)); v.layout(0, 0, w * e, h * e);
    Bitmap b = Bitmap.createBitmap(w * 3, h * 3, Bitmap.Config.ARGB_8888); Canvas k = new Canvas(b); k.drawColor(0xff556677); k.scale(3, 3); v.draw(k); FileOutputStream o = new FileOutputStream(System.getProperty("java.io.tmpdir") + "/" + nombre + ".png"); b.compress(Bitmap.CompressFormat.PNG, 90, o); o.close();
  }
  @Test public void widget() throws Exception {
    foto("w-vacio", 300, 130, null); Vigia.seguir(c, pedido(false)); foto("w-sin-revisar", 300, 150, null);
    Vigia.aplicar(c, feed(aviso(0, 4, "Desvío", "", "1"), aviso(0, 3, "x", "", "3"), aviso(0, 4, "y", "", "3"))); foto("w-normal", 320, 150, null); foto("w-bajo", 320, 80, null);
    Vigia.guardado(c).edit().putLong("revisado", ya() - 5 * 3600).putBoolean("falla", true).commit(); foto("w-viejo", 320, 150, null);
  }
  @Test @Config(qualifiers = "night") public void widgetNoche() throws Exception { Vigia.seguir(c, pedido(false)); Vigia.aplicar(c, feed(aviso(0, 4, "Desvío", "", "1"))); foto("w-noche", 320, 150, null); }

  @Test public void ordenes() {
    for (String s : "00A4040007D4100000030001,904C000004,00B0860042,00A40000024200,00B201242E,00B20A242E".split(",")) assertTrue(s, Lector.permitida(s));
    for (String s : "00D6000001FF,00DC010404,90400000,80E2000000,00A4,00200000,null,904C000005,00a4040007".split(",")) assertFalse(s, Lector.permitida(s));
    assertEquals("00B20AFF", Lector.hex(Lector.bytes("00B20AFF")));
  }
  Object llamar(Principal p, String m, Class<?>[] t, Object... a) throws Exception { Method x = Principal.class.getDeclaredMethod(m, t); x.setAccessible(true); return x.invoke(p, a); }
  String pide(Principal p, String u) throws Exception { WebResourceResponse r = (WebResourceResponse) llamar(p, "responder", new Class<?>[] { Uri.class }, Uri.parse("https://appassets.androidplatform.net/" + u)); Shadows.shadowOf(android.os.Looper.getMainLooper()).idle(); byte[] b = r.getData().readAllBytes(); return r.getStatusCode() + " " + new String(b, 0, Math.min(400, b.length), "UTF-8"); }
  @Test public void puente() throws Exception {
    Principal p = Robolectric.buildActivity(Principal.class, new Intent(Intent.ACTION_VIEW, Uri.parse("busesenvivo:avisos"))).setup().get();
    WebView w = (WebView) ((android.view.ViewGroup) p.findViewById(android.R.id.content)).getChildAt(0);
    assertEquals("https://appassets.androidplatform.net/index.html#avisos", Shadows.shadowOf(w).getLastLoadedUrl());
    System.out.println(pide(p, "app/estado")); System.out.println(pide(p, "app/lista"));
    pide(p, "app/copiar?t=1010000012345678"); assertEquals("1010000012345678", ((ClipboardManager) p.getSystemService(Context.CLIPBOARD_SERVICE)).getPrimaryClip().getItemAt(0).getText().toString());
    assertTrue(pide(p, "app/copiar?t=hola").contains("false"));
    pide(p, "app/nfc/leer?o=904C000004"); System.out.println(Shadows.shadowOf(w).getLastEvaluatedJavascript());
    pide(p, "app/permiso/avisos"); assertArrayEquals(new String[] { "android.permission.POST_NOTIFICATIONS" }, Shadows.shadowOf(p).getLastRequestedPermission().requestedPermissions);
    assertTrue(pide(p, "app/seguir?d=" + Uri.encode(pedido(true))).startsWith("0 ")); assertEquals(3, Vigia.rutas(p).length()); assertTrue(pide(p, "app/seguir?d=x").startsWith("400"));
    pide(p, "app/abrir?q=nequi"); assertEquals("https://play.google.com/store/apps/details?id=com.nequi.MobileApp", Shadows.shadowOf(p).getNextStartedActivity().getDataString());
    while (Shadows.shadowOf(p).getNextStartedActivity() != null); pide(p, "app/abrir?q=https://malo.com"); assertNull(Shadows.shadowOf(p).getNextStartedActivity()); assertTrue(pide(p, "app/otro").startsWith("404"));
    pide(p, "app/abrir?q=nfc"); assertEquals("android.settings.NFC_SETTINGS", Shadows.shadowOf(p).getNextStartedActivity().getAction());
    Method m = Principal.class.getDeclaredMethod("onNewIntent", Intent.class); m.setAccessible(true); m.invoke(p, new Intent(Intent.ACTION_VIEW, Uri.parse("busesenvivo:ruta/14089"))); Shadows.shadowOf(android.os.Looper.getMainLooper()).idle();
    assertEquals("window.alNativo && alNativo({\"tipo\":\"abrir\",\"que\":\"ruta\\/14089\"})", Shadows.shadowOf(w).getLastEvaluatedJavascript());
    m.invoke(p, new Intent(Intent.ACTION_VIEW, Uri.parse("busesenvivo:ruta/1');alert(1"))); assertTrue(Shadows.shadowOf(w).getLastEvaluatedJavascript().contains("14089"));
  }

  static final double LAT = 4.6, LON = -74.1;
  /** Un bus de 6 km al norte en 15 minutos, con parada cada kilómetro. */
  String viajeFalso(long sale) { StringBuilder p = new StringBuilder(), q = new StringBuilder(); for (int i = 0; i <= 6; i++) { p.append(i > 0 ? "," : "").append("[" + (LAT + i * .00904) + "," + LON + "," + i * 150 + "]"); q.append(i > 0 ? "," : "").append(i); }
    return "{\"clave\":\"x\",\"destino\":\"Casa\",\"tramos\":[{\"bus\":\"B46\",\"sube\":\"Terreros\",\"donde\":\"vagón 1\",\"baja\":\"Calle 100\",\"sale\":" + sale + ",\"dura\":900,\"pie\":0,\"puntos\":[" + p + "],\"paradas\":[" + q + "]}]}"; }
  android.location.Location en(double km, long ms) { android.location.Location l = new android.location.Location("gps"); l.setLatitude(LAT + km * .00904); l.setLongitude(LON); l.setAccuracy(10); l.setTime(ms); l.setElapsedRealtimeNanos(android.os.SystemClock.elapsedRealtimeNanos()); return l; }
  void pasan(long ms) { org.robolectric.shadows.ShadowSystemClock.advanceBy(java.time.Duration.ofMillis(ms)); Shadows.shadowOf(android.os.Looper.getMainLooper()).idle(); }
  @Test public void acompana() throws Exception {
    Principal p = Robolectric.buildActivity(Principal.class).setup().get(); ShadowApplication app = Shadows.shadowOf(p.getApplication()); WebView w = (WebView) ((android.view.ViewGroup) p.findViewById(android.R.id.content)).getChildAt(0);
    String d = "app/viaje/seguir?d=" + Uri.encode(viajeFalso(System.currentTimeMillis()));
    assertTrue(pide(p, "app/viaje/seguir?d=x").startsWith("400")); assertTrue(pide(p, "app/viaje/seguir?d=" + Uri.encode("{\"destino\":\"a\",\"tramos\":[]}")).startsWith("400"));
    assertTrue(pide(p, d).startsWith("0 ")); assertEquals("pide todos los permisos juntos", 3, Shadows.shadowOf(p).getLastRequestedPermission().requestedPermissions.length); assertNull(app.getNextStartedService());
    p.onRequestPermissionsResult(3, new String[0], new int[0]); Shadows.shadowOf(android.os.Looper.getMainLooper()).idle(); assertTrue(Shadows.shadowOf(w).getLastEvaluatedJavascript().contains("\"falla\":\"ubicacion\""));
    app.grantPermissions("android.permission.ACCESS_FINE_LOCATION", "android.permission.ACCESS_COARSE_LOCATION", "android.permission.POST_NOTIFICATIONS");
    android.location.LocationManager lm = (android.location.LocationManager) c.getSystemService(Context.LOCATION_SERVICE);
    Shadows.shadowOf(lm).setProviderEnabled("gps", false); pide(p, d); assertTrue(Shadows.shadowOf(w).getLastEvaluatedJavascript().contains("\"falla\":\"gps\"")); assertNull(app.getNextStartedService());
    Shadows.shadowOf(lm).setProviderEnabled("gps", true); pide(p, d); assertTrue(Shadows.shadowOf(w).getLastEvaluatedJavascript().contains("\"falla\":null"));
    Intent i = app.getNextStartedService(); assertEquals(Viajero.class.getName(), i.getComponent().getClassName());
    org.robolectric.android.controller.ServiceController<Viajero> k = Robolectric.buildService(Viajero.class, i).create().startCommand(0, 1); Viajero v = k.get();
    assertEquals(android.content.pm.ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION, v.getForegroundServiceType()); assertFalse(Shadows.shadowOf(lm).getRequestLocationUpdateListeners().isEmpty());
    Notification f = Shadows.shadowOf(v).getLastForegroundNotification(); assertEquals("Toma B46 en Terreros, vagón 1", f.extras.getString("android.title")); assertEquals("Terminar", f.actions[0].title.toString()); assertTrue((f.flags & Notification.FLAG_ONGOING_EVENT) != 0);
    assertTrue(ShadowPowerManager.getLatestWakeLock().isHeld()); assertTrue(pide(p, "app/estado").contains("Toma B46"));
    long t = System.currentTimeMillis(); ShadowVibrator vib = Shadows.shadowOf((android.os.Vibrator) c.getSystemService(Context.VIBRATOR_SERVICE));
    List<String> vistos = new ArrayList<>(); double km = 0;
    for (; km < 5.99; km += .0667) { v.llego(en(km, 0)); pasan(10000); Notification a = Shadows.shadowOf(n).getNotification(21); String x = a == null ? "" : a.extras.getString("android.title"); if (!x.isEmpty() && (vistos.isEmpty() || !vistos.get(vistos.size() - 1).startsWith(x))) { vistos.add(x + " @" + String.format("%.1f", km)); assertTrue("vibra", vib.isVibrating() || vib.getPattern() != null); assertEquals("llegada", a.getChannelId()); } }
    System.out.println("AVISOS " + vistos); assertEquals(2, vistos.size()); assertTrue(vistos.get(0).startsWith("Alístate: te bajas en Calle 100")); assertTrue(vistos.get(1).startsWith("Bájate en Calle 100"));
    for (int j = 0; j < 30 && !Shadows.shadowOf(v).isStoppedBySelf(); j++) { v.llego(en(6, 0)); pasan(10000); }
    assertTrue("se apaga solo", Shadows.shadowOf(v).isStoppedBySelf()); k.destroy(); assertFalse(ShadowPowerManager.getLatestWakeLock().isHeld()); assertTrue(Shadows.shadowOf(lm).getRequestLocationUpdateListeners().isEmpty()); assertTrue(pide(p, "app/estado").contains("\"viaje\":null"));
    // Android lo cierra a mitad del viaje y lo vuelve a abrir sin decirle nada: sigue donde iba.
    Viajero.empezar(c, viajeFalso(System.currentTimeMillis())); Viajero v1 = Robolectric.buildService(Viajero.class).create().startCommand(0, 1).get(); for (km = 0; km < 3; km += .0667) { v1.llego(en(km, 0)); pasan(10000); }
    Viajero v2 = Robolectric.buildService(Viajero.class, null).create().get(); v2.onStartCommand(null, 0, 2); assertTrue(pide(p, "app/estado").contains("Te bajas en Calle 100"));
    v2.onStartCommand(new Intent().setAction("terminar"), 0, 3); assertTrue(Shadows.shadowOf(v2).isStoppedBySelf()); v2.onDestroy(); v1.onDestroy();
  }
}
