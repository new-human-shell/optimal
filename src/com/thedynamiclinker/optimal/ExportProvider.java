package com.thedynamiclinker.optimal;

import android.content.ContentProvider;
import android.content.ContentValues;
import android.content.Context;
import android.database.Cursor;
import android.database.MatrixCursor;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import android.provider.OpenableColumns;

import java.io.File;
import java.io.FileNotFoundException;
import java.util.List;

/** Read-only access to the exact temporary document granted by the Android Sharesheet. */
public final class ExportProvider extends ContentProvider {
    static final String AUTHORITY = "com.thedynamiclinker.optimal.exports";

    static File directory(Context context) {
        return new File(context.getCacheDir(), "exports");
    }

    static Uri uriFor(ExportBuffer.Item item) {
        return new Uri.Builder().scheme("content").authority(AUTHORITY)
                .appendPath(item.file.getName()).appendPath(item.name)
                .appendQueryParameter("mime", item.mime).build();
    }

    private File resolve(Uri uri) {
        List<String> path = uri.getPathSegments();
        if (!AUTHORITY.equals(uri.getAuthority()) || path.size() != 2
                || !ExportBuffer.validId(path.get(0))) return null;
        File file = new File(directory(getContext()), path.get(0));
        return file.isFile() ? file : null;
    }

    @Override public boolean onCreate() { return true; }

    @Override public String getType(Uri uri) {
        return resolve(uri) == null ? null : ExportBuffer.cleanMime(uri.getQueryParameter("mime"));
    }

    @Override public Cursor query(Uri uri, String[] projection, String selection,
                                  String[] args, String sortOrder) {
        File file = resolve(uri);
        if (file == null) return null;
        String[] columns = projection == null ? new String[]{
                OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE} : projection;
        MatrixCursor result = new MatrixCursor(columns, 1);
        MatrixCursor.RowBuilder row = result.newRow();
        for (String column : columns) {
            if (OpenableColumns.DISPLAY_NAME.equals(column)) row.add(uri.getLastPathSegment());
            else if (OpenableColumns.SIZE.equals(column)) row.add(file.length());
            else if ("mime_type".equals(column)) row.add(getType(uri));
            else row.add(null);
        }
        return result;
    }

    @Override public ParcelFileDescriptor openFile(Uri uri, String mode) throws FileNotFoundException {
        File file = resolve(uri);
        if (file == null || !"r".equals(mode)) throw new FileNotFoundException();
        return ParcelFileDescriptor.open(file, ParcelFileDescriptor.MODE_READ_ONLY);
    }

    @Override public Uri insert(Uri uri, ContentValues values) { throw new UnsupportedOperationException(); }
    @Override public int update(Uri uri, ContentValues values, String where, String[] args) {
        throw new UnsupportedOperationException();
    }
    @Override public int delete(Uri uri, String where, String[] args) {
        throw new UnsupportedOperationException();
    }
}
