package co.busesenvivo.prototipo;

import android.content.ContentProvider;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.database.Cursor;
import android.database.MatrixCursor;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import android.provider.OpenableColumns;
import android.util.Base64;
import java.io.File;
import java.io.FileNotFoundException;
import java.io.FileOutputStream;
import java.io.IOException;

/** Presta a otra app la imagen que la persona decidió compartir. Solo existe esa imagen, y solo la lee la app que la persona escoge. */
public class Compartido extends ContentProvider {
    private static final long MAXIMO = 8L * 1024 * 1024;
    private static final Uri IMAGEN = Uri.parse("content://co.busesenvivo.prototipo.compartido/imagen.png");
    private static int sigue;

    private static File archivo(Context c) { return new File(c.getCacheDir(), "compartir.png"); }
    /** La imagen llega de la página en pedazos, en orden, porque una dirección tiene un largo máximo. */
    static synchronized boolean recibir(Context c, int i, String pedazo) {
        File f = archivo(c);
        if (i == 0) { f.delete(); sigue = 0; }
        if (i != sigue) return false;
        try {
            byte[] b = Base64.decode(pedazo, Base64.URL_SAFE);
            if (i == 0 && !(b.length > 8 && (b[0] & 255) == 0x89 && b[1] == 'P' && b[2] == 'N' && b[3] == 'G') || f.length() + b.length > MAXIMO) return false;
            FileOutputStream o = new FileOutputStream(f, true);
            try { o.write(b); } finally { o.close(); }
            sigue++;
            return true;
        } catch (IOException e) { return false; }
        catch (IllegalArgumentException e) { return false; }
    }
    /** El menú de compartir de Android, con la imagen, el texto o los dos. null si no hay nada. */
    static synchronized Intent menu(Context c, String texto, boolean imagen) {
        if (imagen && (sigue == 0 || !archivo(c).exists()) || !imagen && texto.isEmpty()) return null;
        Intent i = new Intent(Intent.ACTION_SEND).setType(imagen ? "image/png" : "text/plain");
        if (!texto.isEmpty()) i.putExtra(Intent.EXTRA_TEXT, texto);
        if (imagen) { i.putExtra(Intent.EXTRA_STREAM, IMAGEN).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION); i.setClipData(android.content.ClipData.newRawUri("", IMAGEN)); sigue = 0; }
        return Intent.createChooser(i, null);
    }

    @Override public boolean onCreate() { return true; }
    @Override public String getType(Uri u) { return IMAGEN.equals(u) ? "image/png" : null; }
    @Override public ParcelFileDescriptor openFile(Uri u, String modo) throws FileNotFoundException {
        if (!IMAGEN.equals(u) || !"r".equals(modo)) throw new FileNotFoundException();
        return ParcelFileDescriptor.open(archivo(getContext()), ParcelFileDescriptor.MODE_READ_ONLY);
    }
    @Override public Cursor query(Uri u, String[] columnas, String s, String[] a, String orden) {
        if (!IMAGEN.equals(u)) return null;
        MatrixCursor m = new MatrixCursor(new String[] { OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE });
        m.addRow(new Object[] { "viaje.png", archivo(getContext()).length() });
        return m;
    }
    @Override public Uri insert(Uri u, ContentValues v) { return null; }
    @Override public int delete(Uri u, String s, String[] a) { return 0; }
    @Override public int update(Uri u, ContentValues v, String s, String[] a) { return 0; }
}
