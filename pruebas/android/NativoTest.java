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

  static byte[] cierre(long desde, int efecto, String t, String ruta, String... paradas) throws Exception { ByteArrayOutputStream o = new ByteArrayOutputStream(); o.write(m(1, m(1, desde), 7, efecto, 10, tr(t))); if (ruta != null) o.write(m(5, m(2, ruta))); for (String x : paradas) o.write(m(5, m(5, x))); return m(1, "p" + desde, 5, o.toByteArray()); }
  static final byte[] RUIDO() throws Exception { return aviso(ya() - 90 * 86400, 4, "Obras de hace meses", "", "10"); }
  static String salida(int h, String dias) { return "{\"festivos\":[20261225],\"salidas\":[{\"id\":\"abc\",\"n\":\"A la casa\",\"dias\":" + dias + ",\"h\":" + h + ",\"planes\":[{\"l\":\"1\",\"m\":26,\"r\":[\"10\",\"11\"],\"rl\":[\"1\",\"1\"],\"p\":[\"s1\",\"s2\",\"s3\"],\"e\":{\"s1\":\"Modelia\",\"s3\":\"Universidades\"}},"
    + "{\"l\":\"B23\",\"m\":30,\"r\":[\"20\"],\"rl\":[\"B23\"],\"p\":[\"s1\",\"s9\"],\"e\":{\"s1\":\"Modelia\",\"s9\":\"Otra\"}},{\"l\":\"L149 y GL519\",\"m\":76,\"r\":[\"30\"],\"rl\":[\"L149\"],\"p\":[\"s7\"],\"e\":{\"s7\":\"Calle 26\"}}]}]}"; }
  static long en(String fecha, int min) { return java.time.LocalDate.parse(fecha).atStartOfDay(java.time.ZoneId.of("America/Bogota")).toInstant().toEpochMilli() + min * 60000L; }
  Notification una(String tag) { return Shadows.shadowOf(n).getNotification(tag, 1); }
  static String hoy() { return java.time.LocalDate.now(java.time.ZoneId.of("America/Bogota")).toString(); }

  @Test public void cuandoRevisa() throws Exception {
    assertEquals(0, Salidas.proxima(c, en("2026-12-23", 0))); Salidas.guardar(c, salida(390, "[1,2,3,4,5]"));
    assertEquals("una hora antes", en("2026-12-23", 330), Salidas.proxima(c, en("2026-12-23", 100))); assertEquals("y 15 minutos antes", en("2026-12-23", 375), Salidas.proxima(c, en("2026-12-23", 330)));
    assertEquals("mañana", en("2026-12-24", 330), Salidas.proxima(c, en("2026-12-23", 400))); assertEquals("salta el festivo y el fin de semana", en("2026-12-28", 330), Salidas.proxima(c, en("2026-12-24", 400)));
    Salidas.guardar(c, salida(20, "[3]")); assertEquals("de madrugada, desde la noche anterior", en("2026-12-29", 1400), Salidas.proxima(c, en("2026-12-29", 600)));
    ShadowAlarmManager al = Shadows.shadowOf((AlarmManager) c.getSystemService(Context.ALARM_SERVICE)); assertEquals(1, al.getScheduledAlarms().size()); assertTrue(al.getScheduledAlarms().get(0).allowWhileIdle);
    Salidas.guardar(c, "{\"salidas\":[]}"); assertEquals("apagado no queda ninguna alarma", 0, al.getScheduledAlarms().size());
    try { Salidas.guardar(c, "{\"salidas\":[{\"id\":\"x\"}]}"); fail(); } catch (org.json.JSONException bien) { }
  }
  @Test public void antesDeSalir() throws Exception {
    // La salida se pone 30 minutos después de ahora, cualquier día
    long ahora = System.currentTimeMillis(), hoy0 = Salidas.medianoche(ahora, 0); int min = (int) ((ahora - hoy0) / 60000) + 30; long menos = min >= 1440 ? 60 * 60000L : 0; ahora -= menos; min -= (int) (menos / 60000);
    Salidas.guardar(c, salida(min, "[0,1,2,3,4,5,6]"));
    Salidas.aplicar(c, feed(RUIDO()), ahora); assertEquals("un desvío de hace meses no se avisa", 0, cuantas());
    try { Salidas.aplicar(c, feed(), ahora); fail(); } catch (IOException bien) { } assertEquals("vacío no dice nada", 0, cuantas());
    Salidas.aplicar(c, feed(cierre(ya() - 7800, 4, "Desvío en otra parte", "10", "s8")), ahora); assertEquals("en una parada por la que no pasa", 0, cuantas());
    byte[] malo = cierre(ya() - 7800, 1, "Cierre por manifestación en la calle 26", null, "s1");
    Salidas.aplicar(c, feed(RUIDO(), malo), ahora); assertEquals(1, cuantas()); Notification x = una("salida|abc");
    System.out.println(x.extras.getString("android.title") + " / " + x.extras.getString("android.text"));
    assertEquals("A la casa: Modelia está cerrada", x.extras.getString("android.title")); String t = x.extras.getString("android.text"); assertTrue(t, t.contains("Puedes ir en L149 y GL519, unos 50 min más, o salir más tarde.")); assertFalse(t.contains("B23"));
    assertEquals("busesenvivo:fav/abc", Shadows.shadowOf(x.contentIntent).getSavedIntent().getDataString());
    n.cancelAll(); Salidas.aplicar(c, feed(RUIDO(), malo), ahora + 60000); assertEquals("no repite", 0, cuantas());
    Salidas.aplicar(c, feed(RUIDO()), ahora + 120000); assertEquals("una sola lectura limpia no basta", 0, cuantas()); Salidas.aplicar(c, feed(RUIDO(), malo), ahora + 180000); Salidas.aplicar(c, feed(RUIDO()), ahora + 240000); assertEquals(0, cuantas());
    Salidas.aplicar(c, feed(RUIDO()), ahora + 300000); assertEquals("Tu ruta de siempre vuelve a servir", una("salida|abc").extras.getString("android.title"));
    n.cancelAll(); Salidas.aplicar(c, feed(cierre(ya() - 60, 4, "Desvío nuevo", "11")), ahora); assertEquals("A la casa: la 1 tiene desvío", una("salida|abc").extras.getString("android.title")); assertTrue(una("salida|abc").extras.getString("android.text").contains("Puedes ir en B23."));
  }
  @Test public void noRepiteLoDeFavoritos() throws Exception {
    Vigia.seguir(c, "{\"avisos\":true,\"cada\":30,\"rutas\":[{\"id\":\"10\",\"ids\":[\"10\",\"11\"],\"l\":\"1\",\"c\":\"#000000\",\"t\":\"#ffffff\",\"n\":\"x\"}]}"); Vigia.aplicar(c, feed(RUIDO()));
    byte[] a = aviso(ya() - 60, 4, "Desvío de hoy", "Detalle uno", "11"); Vigia.aplicar(c, feed(RUIDO(), a)); assertEquals("cuenta con cualquiera de sus códigos", 1, cuantas());
    Vigia.aplicar(c, feed(RUIDO(), aviso(ya() - 60, 4, "Desvío de hoy", "Detalle corregido", "10"))); assertEquals("cambió el detalle, no el aviso", 1, cuantas());
    Vigia.aplicar(c, feed(RUIDO())); Vigia.aplicar(c, feed(RUIDO(), a)); assertEquals("lo quitaron un momento y volvió", 1, cuantas());
    long ahora = System.currentTimeMillis(); int min = (int) ((ahora - Salidas.medianoche(ahora, 0)) / 60000) + 20; if (min < 1440) { Salidas.guardar(c, salida(min, "[0,1,2,3,4,5,6]")); Salidas.aplicar(c, feed(RUIDO(), a), ahora); assertEquals("ya lo dijo el de favoritos", 1, cuantas()); }
  }
  @Test public void recordatorio() throws Exception {
    ShadowAlarmManager al = Shadows.shadowOf((AlarmManager) c.getSystemService(Context.ALARM_SERVICE)); long vence = System.currentTimeMillis() + 80 * 60000L;
    assertFalse(Avisador.recordar(c, System.currentTimeMillis() - 5)); assertFalse(Avisador.recordar(c, System.currentTimeMillis() + 30 * 3600000L)); assertEquals(0, al.getScheduledAlarms().size());
    assertTrue(Avisador.recordar(c, vence)); assertEquals(vence - 20 * 60000L, al.getScheduledAlarms().get(0).triggerAtTime); assertEquals(vence, Avisador.recordando(c));
    new Avisador().onReceive(c, new Intent("co.busesenvivo.prototipo.TRANSBORDO")); Notification x = una("transbordo"); assertEquals("Se te va a vencer el transbordo", x.extras.getString("android.title")); System.out.println(x.extras.getString("android.text")); assertEquals(0, Avisador.recordando(c));
    n.cancelAll(); new Avisador().onReceive(c, new Intent("co.busesenvivo.prototipo.TRANSBORDO")); assertEquals(0, cuantas());
    Avisador.recordar(c, vence); assertEquals(1, al.getScheduledAlarms().size()); Avisador.recordar(c, 0); assertEquals(0, al.getScheduledAlarms().size());
    Avisador.recordar(c, vence); new Avisador().onReceive(c, new Intent(Intent.ACTION_BOOT_COMPLETED)); assertEquals("vuelve al prender el celular", 1, al.getScheduledAlarms().size());
  }

  static byte[] f32(int k, float v) { int x = Float.floatToIntBits(v); return new byte[] { (byte) (k << 3 | 5), (byte) x, (byte) (x >> 8), (byte) (x >> 16), (byte) (x >> 24) }; }
  static byte[] bus(String ruta, double lat, long hora) throws Exception { ByteArrayOutputStream p = new ByteArrayOutputStream(); p.write(f32(1, (float) lat)); p.write(f32(2, (float) LON)); return m(1, "b" + lat, 4, m(1, m(5, ruta), 2, p.toByteArray(), 5, hora)); }
  /** Un recorrido de 4 km al norte, 8 minutos; la parada está a 3 km. */
  static String favoritos(long ahora, boolean doble) {
    int min = (int) ((ahora - Salidas.medianoche(ahora, 0)) / 60000); StringBuilder v = new StringBuilder(); for (int i = 0; i <= 20; i++) v.append(i > 0 ? "," : "").append("[" + (LAT + i * .2 / 110.574) + "," + LON + "," + (i <= 15 ? (15 - i) * 24 : -1) + "]"); if (doble) v.append(",[" + (LAT + 1 / 110.574) + "," + LON + ",-1]");
    String s = "[" + (min + 12) % 1440 + "," + (min + 40) % 1440 + "]";
    return "{\"festivos\":[],\"filas\":[{\"id\":\"abc\",\"tipo\":\"viaje\",\"n\":\"A la casa\",\"ops\":[{\"l\":\"G52\",\"c\":\"#00a5e3\",\"t\":\"#1c2430\",\"pie\":120,\"dura\":1800,\"sale\":[" + s + "," + s + "," + s + "],\"ids\":[\"5\",\"6\"],\"v\":[" + v + "]}]},"
      + "{\"id\":\"d\",\"tipo\":\"lugar\",\"n\":\"Universidad Nacional de Colombia\"},{\"id\":\"e\",\"tipo\":\"bus\",\"ruta\":\"1\",\"n\":\"Portal Norte\",\"l\":\"B46\",\"c\":\"#80ba27\",\"t\":\"#1c2430\"}]}"; }
  @Test public void widgetFavoritos() throws Exception {
    long ahora = System.currentTimeMillis(); String f = favoritos(ahora, false); JSONObjectos o = new JSONObjectos(f);
    Llegadas.Paso p = Llegadas.proximo(o.ops(), null, null, ahora); assertFalse(p.vivo); assertTrue(Math.abs(p.cuando - ahora - 11.5 * 60000) < 60000);
    double km1 = LAT + 1 / 110.574; Llegadas l = Llegadas.leer(feed(bus("6", km1, ya()), bus("99", LAT + 2.6 / 110.574, ya()), bus("5", LAT + 3.6 / 110.574, ya()), bus("5", LAT + 2.9 / 110.574, ya()))); assertEquals(4, l.buses.size());
    p = Llegadas.proximo(o.ops(), null, l, ahora); assertTrue("4 min: el de 1 km, porque al más cercano no alcanzas a llegar", p.vivo && Math.abs(p.cuando - ahora - 240000) < 15000);
    assertFalse("si pasa dos veces por ahí no se adivina", Llegadas.proximo(new JSONObjectos(favoritos(ahora, true)).ops(), null, Llegadas.leer(feed(bus("6", km1, ya()))), ahora).vivo);
    assertFalse("reporte viejo", Llegadas.proximo(o.ops(), null, Llegadas.leer(feed(bus("6", km1, ya() - 900))), ahora).vivo);
    Widget.guardar(c, f); Vigia.seguir(c, pedido(false)); Vigia.aplicar(c, feed(aviso(0, 4, "Desvío", "", "1"))); foto("w-fav", 320, 150, null);
    Vigia.guardado(c).edit().putString("vivos", Widget.enVivo(c, l, ahora).toString()).commit(); foto("w-fav-vivo", 320, 150, null); foto("w-fav-bajo", 220, 80, null);
    try { Widget.guardar(c, "{}"); fail(); } catch (org.json.JSONException bien) { }
  }
  // Voz, viaje a oídas, dictado, compartir y letra grande
  static void idle() { Shadows.shadowOf(android.os.Looper.getMainLooper()).idle(); }
  static ShadowTextToSpeech tts() { android.speech.tts.TextToSpeech t = ShadowTextToSpeech.getLastTextToSpeechInstance(); return t == null ? null : Shadows.shadowOf(t); }
  static void lista() { idle(); tts().getOnInitListener().onInit(0); idle(); }
  @After public void cierra() throws Exception { Principal.visible = false; Principal.viva = false; Field f = Principal.class.getDeclaredField("actual"); f.setAccessible(true); f.set(null, null); Voz.escuchar(null); Voz.apagar(); idle(); Field a = Viajero.class.getDeclaredField("activo"); a.setAccessible(true); a.set(null, null); Voz.apagar(); idle(); ShadowTextToSpeech.reset(); }
  static void espanol() { ShadowTextToSpeech.addLanguageAvailability(new Locale("es", "US")); }

  @Test public void voz() throws Exception {
    espanol(); Principal p = Robolectric.buildActivity(Principal.class).setup().get(); WebView w = (WebView) ((android.view.ViewGroup) p.findViewById(android.R.id.content)).getChildAt(0);
    String e = pide(p, "app/estado"); assertTrue(e, e.contains("\"voz\":\"apagada\"") && e.contains("\"lector\":false") && e.contains("\"audifonos\":false") && e.contains("\"dictado\":false")); assertNull("preguntar no la enciende", tts());
    StringBuilder largo = new StringBuilder(); for (int i = 0; i < 501; i++) largo.append('a'); assertTrue(pide(p, "app/voz/decir?t=" + largo).contains("false")); assertNull(tts());
    pide(p, "app/voz/decir?t=Hola&id=p1"); assertTrue(pide(p, "app/estado").contains("cargando")); assertNull("espera a que cargue", tts().getLastSpokenText());
    lista(); assertEquals("Hola", tts().getLastSpokenText()); assertTrue(pide(p, "app/estado").contains("\"voz\":\"lista\"")); idle(); System.out.println("VOZ " + Shadows.shadowOf(w).getLastEvaluatedJavascript()); assertTrue(Shadows.shadowOf(w).getLastEvaluatedJavascript().contains("\"termino\":\"p1\""));
    pide(p, "app/voz/decir?t=Otra"); assertEquals(1, tts().getQueueMode()); assertFalse(tts().isStopped()); pide(p, "app/voz/decir?t=Ya&urgente=1"); assertEquals("Ya", tts().getLastSpokenText());
    pide(p, "app/voz/callar"); assertTrue(tts().isStopped());
  }
  @Test public void sinVozEnEspanol() throws Exception {
    Principal p = Robolectric.buildActivity(Principal.class).setup().get(); WebView w = (WebView) ((android.view.ViewGroup) p.findViewById(android.R.id.content)).getChildAt(0);
    pide(p, "app/voz/decir?t=Hola"); android.speech.tts.TextToSpeech t = ShadowTextToSpeech.getLastTextToSpeechInstance(); Shadows.shadowOf(t).getOnInitListener().onInit(-1); idle();
    assertTrue(Shadows.shadowOf(w).getLastEvaluatedJavascript().contains("\"estado\":\"no\"")); assertNull(tts().getLastSpokenText()); pide(p, "app/voz/decir?t=Hola"); assertNotSame("prueba otra vez, por si ya la instaló", t, ShadowTextToSpeech.getLastTextToSpeechInstance());
  }
  String conGuia(String voz, long sale, String extra) { String v = viajeFalso(sale); return v.substring(0, v.length() - 1).replace("\"pie\":0", "\"pie\":0,\"dice\":{\"alistate\":\"{paradas}, {tiempo}. Te bajas en Calle 100.\",\"bajate\":\"Calle 100. Aquí te bajas.\"}") + ",\"guia\":{\"voz\":\"" + voz + "\",\"veces\":2,\"golpes\":{\"alistate\":[0,70,90,70],\"bajate\":[0,9999]}}" + extra + "}"; }
  org.robolectric.android.controller.ServiceController<Viajero> anda(String viaje, double hasta) {
    Shadows.shadowOf((Application) c).grantPermissions("android.permission.ACCESS_FINE_LOCATION"); Viajero.empezar(c, viaje);
    org.robolectric.android.controller.ServiceController<Viajero> k = Robolectric.buildService(Viajero.class, Shadows.shadowOf((Application) c).getNextStartedService()).create().startCommand(0, 1); idle();
    if (tts() != null) lista();
    for (double km = 0; km <= hasta; km += .1) { k.get().llego(en(km, System.currentTimeMillis())); pasan(15000); } return k;
  }
  @Test public void viajeQueHabla() throws Exception {
    espanol(); long ya = System.currentTimeMillis(); org.robolectric.android.controller.ServiceController<Viajero> k = anda(conGuia("siempre", ya, ""), 5.2);
    ShadowVibrator b = Shadows.shadowOf((android.os.Vibrator) c.getSystemService(Context.VIBRATOR_SERVICE)); List<String> d = tts().getSpokenTextList(); System.out.println("DICE " + d);
    assertEquals("dos veces", 2, d.size()); assertTrue(d.get(0), d.get(0).matches("(Es la próxima parada|Faltan \\d paradas), .*\\. Te bajas en Calle 100\\.")); assertArrayEquals(new long[] { 0, 70, 90, 70 }, b.getPattern());
    Notification f = Shadows.shadowOf(n).getNotification(20); assertEquals(2, f.actions.length); assertEquals("Repetir", f.actions[1].title);
    k.get().onStartCommand(Shadows.shadowOf(f.actions[1].actionIntent).getSavedIntent(), 0, 2); idle(); assertTrue(tts().getLastSpokenText().startsWith("Te bajas en Calle 100. ")); int van = tts().getSpokenTextList().size(), avisos = cuantas();
    // las mismas paradas con otras frases: no vuelve a avisar ni pierde por dónde va
    Viajero.empezar(c, conGuia("siempre", ya, ",\"sigue\":true").replace("Aquí te bajas.", "Baja ya.")); k.get().onStartCommand(Shadows.shadowOf((Application) c).getNextStartedService(), 0, 3); idle(); pasan(6000); k.get().llego(en(5.3, 0)); pasan(6000);
    assertEquals(van, tts().getSpokenTextList().size()); assertEquals(avisos, cuantas()); assertEquals("Te bajas en Calle 100", Shadows.shadowOf(n).getNotification(20).extras.getString("android.title"));
    for (double km = 5.4; km <= 5.9; km += .1) { k.get().llego(en(km, 0)); pasan(15000); } assertEquals("Calle 100. Baja ya.", tts().getLastSpokenText()); assertArrayEquals("una vibración mal escrita no se usa", new long[] { 0, 900, 250, 900, 250, 900 }, b.getPattern());
    k.destroy(); idle(); assertEquals("apagada", Voz.estado()); assertTrue(tts().isShutdown());
  }
  @Test public void viajeCallado() throws Exception {
    espanol(); long ya = System.currentTimeMillis(); anda(conGuia("no", ya, ""), 5.9).destroy(); assertNull("no enciende la voz", tts()); assertTrue(cuantas() > 0); idle();
    n.cancelAll(); org.robolectric.android.controller.ServiceController<Viajero> v = anda(viajeFalso(System.currentTimeMillis()), 5.9); assertNull("sin guía, como siempre", tts()); assertEquals(1, Shadows.shadowOf(n).getNotification(20).actions.length); assertArrayEquals(new long[] { 0, 900, 250, 900, 250, 900 }, Shadows.shadowOf((android.os.Vibrator) c.getSystemService(Context.VIBRATOR_SERVICE)).getPattern()); v.destroy();
    v = anda(conGuia("audifonos", System.currentTimeMillis(), ""), 5.9); assertNull("sin audífonos puestos", tts().getLastSpokenText()); v.destroy(); idle();
  }
  @Test public void unaSolaVoz() throws Exception {
    espanol(); Shadows.shadowOf((android.view.accessibility.AccessibilityManager) c.getSystemService(Context.ACCESSIBILITY_SERVICE)).setTouchExplorationEnabled(true); ShadowPowerManager w = Shadows.shadowOf((android.os.PowerManager) c.getSystemService(Context.POWER_SERVICE));
    w.turnScreenOn(true); org.robolectric.android.controller.ServiceController<Viajero> v = anda(conGuia("siempre", System.currentTimeMillis(), ""), 5.3); assertNull("TalkBack ya lo lee", tts().getLastSpokenText());
    w.turnScreenOn(false); for (double km = 5.4; km <= 5.9; km += .1) { v.get().llego(en(km, 0)); pasan(15000); } assertEquals("Calle 100. Aquí te bajas.", tts().getLastSpokenText()); v.destroy(); idle();
  }
  @Test public void conLaAppALaVista() throws Exception {
    espanol(); Principal p = Robolectric.buildActivity(Principal.class).setup().get(); WebView w = (WebView) ((android.view.ViewGroup) p.findViewById(android.R.id.content)).getChildAt(0); assertTrue(Principal.visible);
    org.robolectric.android.controller.ServiceController<Viajero> v = anda(conGuia("siempre", System.currentTimeMillis(), ""), 5.9); assertNull(tts().getLastSpokenText()); String j = Shadows.shadowOf(w).getLastEvaluatedJavascript(); assertTrue(j, j.contains("\"tipo\":\"aviso\"") && j.contains("\"clase\":\"bajate\"") && j.contains("\"voz\":\"Calle 100. Aquí te bajas.\"")); v.destroy(); idle();
  }
  @Test public void dictarYCompartir() throws Exception {
    Principal p = Robolectric.buildActivity(Principal.class).setup().get(); WebView w = (WebView) ((android.view.ViewGroup) p.findViewById(android.R.id.content)).getChildAt(0);
    pide(p, "app/dictar"); ShadowActivity.IntentForResult r = Shadows.shadowOf(p).getNextStartedActivityForResult(); assertEquals("android.speech.action.RECOGNIZE_SPEECH", r.intent.getAction());
    p.onActivityResult(4, Activity.RESULT_OK, new Intent().putStringArrayListExtra("android.speech.extra.RESULTS", new ArrayList<>(Arrays.asList("portal norte", "portal sur")))); idle(); assertTrue(Shadows.shadowOf(w).getLastEvaluatedJavascript().contains("\"textos\":[\"portal norte\",\"portal sur\"]"));
    p.onActivityResult(4, Activity.RESULT_CANCELED, null); idle(); assertTrue(Shadows.shadowOf(w).getLastEvaluatedJavascript().contains("\"falla\":\"no\""));
    pide(p, "app/abrir?q=bemyeyes"); assertEquals("https://play.google.com/store/apps/details?id=com.bemyeyes.bemyeyes", Shadows.shadowOf(p).getNextStartedActivity().getDataString());
    byte[] png = new byte[5000]; new Random(3).nextBytes(png); System.arraycopy(new byte[] { (byte) 0x89, 'P', 'N', 'G', 13, 10, 26, 10 }, 0, png, 0, 8); Base64.Encoder b = Base64.getUrlEncoder();
    assertTrue(pide(p, "app/compartir").contains("false")); assertTrue(pide(p, "app/compartir?imagen=1").contains("false")); assertTrue("no es una imagen", pide(p, "app/compartir/parte?i=0&d=" + b.encodeToString("<html>hola</html>".getBytes())).contains("false"));
    assertTrue(pide(p, "app/compartir/parte?i=0&d=" + b.encodeToString(Arrays.copyOf(png, 3000))).contains("true")); assertTrue("en orden", pide(p, "app/compartir/parte?i=2&d=AAAA").contains("false")); assertTrue(pide(p, "app/compartir/parte?i=1&d=" + b.encodeToString(Arrays.copyOfRange(png, 3000, 5000))).contains("true"));
    while (Shadows.shadowOf(p).getNextStartedActivity() != null); assertTrue(pide(p, "app/compartir?imagen=1&t=Mi%20viaje").contains("true")); Intent i = Shadows.shadowOf(p).getNextStartedActivity().getParcelableExtra(Intent.EXTRA_INTENT); assertEquals("image/png", i.getType()); assertEquals("Mi viaje", i.getStringExtra(Intent.EXTRA_TEXT)); assertTrue((i.getFlags() & Intent.FLAG_GRANT_READ_URI_PERMISSION) != 0);
    Uri u = i.getParcelableExtra(Intent.EXTRA_STREAM); Compartido q = Robolectric.setupContentProvider(Compartido.class, u.getAuthority()); assertArrayEquals(png, new FileInputStream(q.openFile(u, "r").getFileDescriptor()).readAllBytes()); // sin cerrarlo: el simulador no puede con Java 21
    for (String malo : new String[] { "content://" + u.getAuthority() + "/../shared_prefs/vigia.xml", "content://" + u.getAuthority() + "/otra" }) try { q.openFile(Uri.parse(malo), "r"); fail(); } catch (FileNotFoundException bien) { } try { q.openFile(u, "rw"); fail(); } catch (FileNotFoundException bien) { }
  }
  @Test public void widgetLetraGrande() throws Exception {
    long ahora = System.currentTimeMillis(); String f = favoritos(ahora, false); Widget.guardar(c, f); Vigia.seguir(c, pedido(false)); Vigia.aplicar(c, feed(aviso(0, 4, "Desvío", "", "1")));
    Vigia.guardado(c).edit().putString("vivos", Widget.enVivo(c, Llegadas.leer(feed(bus("6", LAT + 1 / 110.574, ya()))), ahora).toString()).commit();
    for (float e : new float[] { 1, 1.3f, 2 }) { RuntimeEnvironment.setFontScale(e); foto("w-letra-" + e, 320, 150, null); foto("w-letra-alto-" + e, 320, 250, null);
      View v = Widget.vista(c, 250, null).apply(c, new FrameLayout(c)); v.measure(View.MeasureSpec.makeMeasureSpec(320, View.MeasureSpec.EXACTLY), View.MeasureSpec.makeMeasureSpec(250, View.MeasureSpec.EXACTLY)); v.layout(0, 0, 320, 250); int alto = 0; ViewGroupes g = new ViewGroupes((android.view.ViewGroup) v);
      for (View x : g.hijos) if (x.getVisibility() == View.VISIBLE) assertTrue(e + " " + x.getBottom(), x.getBottom() <= 250); assertTrue(g.hijos.get(0).getContentDescription().toString().startsWith("G52, A la casa, En vivo ")); assertEquals("sin leer la estrella", "Universidad Nacional de Colombia", String.valueOf(((TextView) v.findViewById(R.id.nombre2)).getText())); }
  }
  static class ViewGroupes { final List<View> hijos = new ArrayList<>(); ViewGroupes(android.view.ViewGroup g) { for (int i = 0; i < g.getChildCount(); i++) hijos.add(g.getChildAt(i)); } }
  static class JSONObjectos { final org.json.JSONObject o; JSONObjectos(String s) throws Exception { o = new org.json.JSONObject(s); } org.json.JSONArray ops() throws Exception { return o.getJSONArray("filas").getJSONObject(0).getJSONArray("ops"); } }
  // Tiquete de viaje
  String conTiquete(long sale, String extra) { String v = viajeFalso(sale); return v.substring(0, v.length() - 1) + ",\"medir\":{\"destino\":[" + (LAT + 6.3 * .00904) + "," + LON + "],\"espera\":600" + extra + "}}"; }
  @Test public void tiquete() throws Exception {
    Principal p = Robolectric.buildActivity(Principal.class).setup().get(); WebView w = (WebView) ((android.view.ViewGroup) p.findViewById(android.R.id.content)).getChildAt(0);
    org.robolectric.android.controller.ServiceController<Viajero> k = anda(viajeFalso(System.currentTimeMillis()), 1); assertTrue("sin pedirlo no se guarda nada", pide(p, "app/estado").contains("\"tiquete\":\"\"")); k.destroy(); assertNull(Shadows.shadowOf(n).getNotification(22)); assertTrue(pide(p, "app/tiquete").endsWith("{}"));
    k = anda(conTiquete(System.currentTimeMillis(), ""), 5.95); String e = pide(p, "app/estado"); assertTrue(e, e.contains("\"tiquete\":\"midiendo\"") && e.contains("\"aviso\":\"bajate\"") && e.contains("\"midiendo\":true"));
    for (int i = 0; i < 20; i++) { k.get().llego(en(6, 0)); pasan(15000); } assertFalse("sigue midiendo la caminata", Shadows.shadowOf(k.get()).isStoppedBySelf());
    // Android lo cierra y lo vuelve a abrir: no pierde lo guardado
    int antes = Recorrido.leer(c).getJSONArray("puntos").length(); k.get().onStartCommand(null, 0, 5); assertEquals(antes, Recorrido.leer(c).getJSONArray("puntos").length());
    k.get().llego(en(6.28, 0)); pasan(6000); assertTrue("al llegar se apaga", Shadows.shadowOf(k.get()).isStoppedBySelf()); k.destroy(); idle();
    assertEquals("Tu tiquete de viaje está listo", Shadows.shadowOf(n).getNotification(22).extras.getString("android.title")); assertEquals("busesenvivo:tiquete", Shadows.shadowOf(Shadows.shadowOf(n).getNotification(22).contentIntent).getSavedIntent().getDataString()); assertTrue(Shadows.shadowOf(w).getLastEvaluatedJavascript().contains("\"tipo\":\"tiquete\""));
    org.json.JSONObject o = Recorrido.leer(c); assertTrue(o.getBoolean("fin")); assertEquals("x", o.getString("clave")); org.json.JSONArray v = o.getJSONArray("puntos"); assertTrue("guardó " + v.length(), v.length() > 70); assertEquals(LAT, v.getJSONArray(0).getDouble(1), 1e-4); assertEquals(10, v.getJSONArray(0).getInt(3));
    assertTrue(pide(p, "app/estado").contains("\"tiquete\":\"listo\"")); pide(p, "app/tiquete/borrar"); assertTrue(pide(p, "app/estado").contains("\"tiquete\":\"\"")); assertFalse(new File(c.getFilesDir(), "recorrido.txt").exists());
    // Las mismas paradas con voz, o un cambio de bus en pleno viaje: el tiquete sigue siendo el mismo
    k = anda(conTiquete(System.currentTimeMillis(), ""), 1); antes = Recorrido.leer(c).getJSONArray("puntos").length(); Viajero.empezar(c, conTiquete(System.currentTimeMillis(), ",\"sigue\":true")); k.get().onStartCommand(Shadows.shadowOf((Application) c).getNextStartedService(), 0, 3); assertEquals(antes, Recorrido.leer(c).getJSONArray("puntos").length());
    // Un viaje nuevo empieza de cero; uno terminado a mano también da tiquete
    Viajero.empezar(c, conTiquete(System.currentTimeMillis(), "")); k.get().onStartCommand(Shadows.shadowOf((Application) c).getNextStartedService(), 0, 4); assertEquals(0, Recorrido.leer(c).getJSONArray("puntos").length());
    k.get().llego(en(1, 0)); pasan(15000); k.get().llego(en(1.1, 0)); k.destroy(); assertTrue(Recorrido.leer(c).getBoolean("fin"));
    // Sin nada guardado no hay tiquete
    n.cancelAll(); k = anda(conTiquete(System.currentTimeMillis(), ""), -1); k.destroy(); assertNull(Recorrido.leer(c)); assertNull(Shadows.shadowOf(n).getNotification(22));
  }
  // La notificación fija: progreso, hora de llegada, el bus que viene y curiosidades
  String dos(long sale) throws Exception { org.json.JSONObject v = new org.json.JSONObject(viajeFalso(sale)); org.json.JSONObject a = v.getJSONArray("tramos").getJSONObject(0), b = new org.json.JSONObject(a.toString()).put("bus", "B12").put("sube", "Calle 100").put("donde", "vagón 2").put("baja", "Portal Norte").put("sale", sale + 1000000);
    org.json.JSONArray p = new org.json.JSONArray(); for (int i = 0; i <= 6; i++) p.put(new org.json.JSONArray().put(LAT + (6 + i) * .00904).put(LON).put(i * 150)); b.put("puntos", p);
    org.json.JSONArray m = new org.json.JSONArray(); for (int i = 0; i <= 30; i++) m.put(new org.json.JSONArray().put(LAT + i * .2 * .00904).put(LON).put((30 - i) * 30)); b.put("vivo", new org.json.JSONObject().put("ids", new org.json.JSONArray().put("6")).put("v", m));
    v.getJSONArray("tramos").put(b); return v.put("datos", new org.json.JSONArray().put("Dato uno.").put("Dato dos.")).toString(); }
  String fijaTexto(String que) { CharSequence x = Shadows.shadowOf(n).getNotification(20).extras.getCharSequence(que); return x == null ? "" : x.toString(); }
  int progreso() { return Shadows.shadowOf(n).getNotification(20).extras.getInt("android.progress"); }
  @Test public void notificacionDelViaje() throws Exception {
    long ya = System.currentTimeMillis(); Viajero.empezar(c, dos(ya)); org.robolectric.android.controller.ServiceController<Viajero> k = Robolectric.buildService(Viajero.class, Shadows.shadowOf((Application) c).getNextStartedService()).create().startCommand(0, 1); Viajero v = k.get(); n.cancel(21);
    Set<String> datos = new HashSet<>(); int antes = 0; boolean conAviso = false;
    for (double km = 0; km < 5.99; km += .0667) { v.llego(en(km, 0)); pasan(10000); if (Shadows.shadowOf(n).getNotification(20) == null) continue; int x = progreso(); assertTrue("no se devuelve: " + antes + " a " + x, x >= antes - 2); antes = Math.max(antes, x); String g = fijaTexto("android.bigText"); boolean dato = g.contains("¿Sabías que…? "); if (dato) datos.add(g.substring(g.indexOf("Dato")));
      if (km > 1 && km < 5) assertTrue(g, g.contains("Luego toma B12 en Calle 100, vagón 2.")); if (Shadows.shadowOf(n).getNotification(21) != null) { conAviso = true; assertFalse("un dato no tapa el aviso: " + g, dato); } assertTrue(fijaTexto("android.subText").matches("Llegas hacia las? \\d+:\\d[05].*")); assertEquals("viaje", Shadows.shadowOf(n).getNotification(20).getChannelId()); assertTrue((Shadows.shadowOf(n).getNotification(20).flags & Notification.FLAG_ONLY_ALERT_ONCE) != 0); }
    assertEquals("cambian en el camino", 2, datos.size()); assertTrue(conAviso); assertTrue("va por la mitad: " + antes, antes >= 45 && antes <= 52);
    // Ya bajó y espera el otro: si se sabe dónde viene, lo dice
    v.llego(en(6, 0)); pasan(10000); assertTrue(fijaTexto("android.title"), fijaTexto("android.title").startsWith("Toma B12 en Calle 100")); assertFalse(fijaTexto("android.text").contains("en vivo"));
    org.json.JSONObject o = new org.json.JSONObject(dos(ya)).getJSONArray("tramos").getJSONObject(1).getJSONObject("vivo"); long ahora = System.currentTimeMillis(), llega = Llegadas.enVivo(o, Llegadas.leer(feed(bus("6", LAT + 3 * .00904, ya()))), ahora, ahora); assertTrue("" + (llega - ahora), Math.abs(llega - ahora - 450000) < 40000);
    for (Object[] x : new Object[][] { { "pasa", Long.valueOf(reloj() + 450000) }, { "bajando", Long.valueOf(reloj()) }, { "pasaDe", Integer.valueOf(1) } }) { java.lang.reflect.Field f = Viajero.class.getDeclaredField((String) x[0]); f.setAccessible(true); f.set(v, x[1]); }
    pasan(5000); assertTrue(fijaTexto("android.text"), fijaTexto("android.text").matches("B12 llega en \\d+ a \\d+ min · en vivo")); assertEquals(50, progreso()); k.destroy();
  }
  long reloj() throws Exception { java.lang.reflect.Method m = Viajero.class.getDeclaredMethod("ahora"); m.setAccessible(true); return (Long) m.invoke(null); }
  // Un bus más lento que el horario: los minutos se calculan por donde va, y sin señal son un rango. En el transbordo se dice que son hasta ahí.
  @Test public void minutosSegunDondeVa() throws Exception {
    long t = System.currentTimeMillis(); Seguidor g = new Seguidor(new org.json.JSONObject(dos(t)), t); double km = 0; // va a 4 m/s; el horario dice 6,7
    for (; km < 3; km += .04) { t += 10000; g.ubicar(LAT + km * .00904, LON, 10, t); }
    double real = (6 - km) * 1000 / 4; assertTrue(g.resta(t) + " de " + real, Math.abs(g.resta(t) - real) < real * .2); assertTrue("antes se quedaba corto", g.falta(t) < real * .75);
    assertTrue(g.texto(t), g.texto(t).matches("Faltan \\d+ paradas para el transbordo, unos 1\\d min")); assertTrue(g.texto(t + 240000), g.texto(t + 240000).matches(".*, entre \\d+ y \\d+ min"));
    Seguidor h = new Seguidor(new org.json.JSONObject(dos(t)), t); h.retomar(new org.json.JSONObject(g.estado().toString())); assertEquals(g.resta(t), h.resta(t), 1); org.json.JSONObject viejo = g.estado(); viejo.remove("marcha"); h.retomar(viejo);
  }
}
