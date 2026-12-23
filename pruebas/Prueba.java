package co.busesenvivo.prototipo;
import java.io.*;import java.nio.file.*;import java.util.*;
public class Prueba{
 static Path web=Paths.get("/tmp/ot/web");static int bajadas;static boolean caido;
 static void ok(boolean b,String m){System.out.println((b?"OK    ":"FALLA ")+m);if(!b)System.exit(1);}
 static String lee(InputStream i)throws Exception{return new String(i.readAllBytes(),"UTF-8");}
 static void publicar(int n,int nat,String js,boolean mala)throws Exception{Files.write(web.resolve("app.js"),js.getBytes());
  StringBuilder s=new StringBuilder();for(String f:new String[]{"app.js","otro.css"}){byte[] h=java.security.MessageDigest.getInstance("SHA-256").digest(Files.readAllBytes(web.resolve(f)));StringBuilder x=new StringBuilder();for(byte b:h)x.append(String.format("%02x",b));s.append(s.length()>0?",":"").append("\""+f+"\":\""+(mala?"00":x)+"\"");}
  Files.write(web.resolve("version.json"),("{\"version\":\"0."+n+"\",\"numero\":"+n+",\"nativo\":"+nat+",\"archivos\":{"+s+"}}").getBytes());}
 public static void main(String[] a)throws Exception{
  Files.createDirectories(web);Path raiz=Files.createTempDirectory("ota");
  Map<String,String> apk=new HashMap<>();apk.put("app.js","apk");apk.put("otro.css","css");apk.put("version.json","{\"version\":\"0.2\",\"numero\":2}");Files.write(web.resolve("otro.css"),"css".getBytes());
  Actualizador.Incluidos inc=n->{if(!apk.containsKey(n))throw new IOException();return new ByteArrayInputStream(apk.get(n).getBytes());};
  com.sun.net.httpserver.HttpServer h=com.sun.net.httpserver.HttpServer.create(new java.net.InetSocketAddress("127.0.0.1",8199),0);
  h.createContext("/",e->{bajadas++;Path p=web.resolve(e.getRequestURI().getPath().substring(1));if(caido||!Files.exists(p)){e.sendResponseHeaders(404,-1);}else{byte[] b=Files.readAllBytes(p);e.sendResponseHeaders(200,b.length);e.getResponseBody().write(b);}e.close();});h.start();
  String U="http://127.0.0.1:8199/";Actualizador x=new Actualizador(raiz.toFile(),U,inc);
  x.arrancar();ok(lee(x.abrir("app.js")).equals("apk"),"abre la copia del APK");
  try{x.buscar();ok(false,"x");}catch(IOException e){ok(true,"sin repositorio: error controlado");}
  publicar(3,2,"tres",false);bajadas=0;String r=x.buscar();ok(r.contains("nueva"),"detecta la 3 "+r);ok(bajadas==2,"solo baja lo que cambió");
  ok(lee(x.abrir("app.js")).equals("apk"),"no mezcla versiones antes de recargar");ok(x.buscar().contains("nueva"),"sigue pendiente");
  x.arrancar();ok(lee(x.abrir("app.js")).equals("tres"),"al recargar abre la 3");x.arrancoBien();ok(x.buscar().contains("al-dia"),"queda al día, sin bucle");
  caido=true;x=new Actualizador(raiz.toFile(),U,inc);x.arrancar();ok(lee(x.abrir("app.js")).equals("tres"),"sin internet abre la 3 guardada");caido=false;x.arrancoBien();
  publicar(4,2,"cuatro",true);try{x.buscar();ok(false,"x");}catch(IOException e){ok(true,"huella mala: "+e.getMessage());}x.arrancar();ok(lee(x.abrir("app.js")).equals("tres"),"conserva la 3");x.arrancoBien();
  publicar(5,9,"cinco",false);ok(x.buscar().contains("instalar-apk"),"pide APK si hace falta");
  publicar(6,2,"rota",false);ok(x.buscar().contains("nueva"),"instala la 6");x.arrancar();x.arrancar();x.arrancar();ok(lee(x.abrir("app.js")).equals("apk"),"si no arranca 2 veces vuelve al APK");ok(x.buscar().contains("al-dia"),"no reinstala la rota");
  publicar(7,2,"siete",false);x.buscar();x.arrancar();ok(lee(x.abrir("app.js")).equals("siete"),"toma la 7 corregida");
  apk.put("version.json","{\"version\":\"0.8\",\"numero\":8}");x=new Actualizador(raiz.toFile(),U,inc);x.arrancar();ok(lee(x.abrir("app.js")).equals("apk"),"un APK más nuevo manda");
  for(String m:new String[]{"../activa","a/b",".x"})try{x.abrir(m);ok(false,m);}catch(IOException e){}ok(true,"rechaza rutas raras");System.exit(0);}}
