package com.thedynamiclinker.optimal;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.ClipData;
import android.content.Intent;
import android.graphics.Insets;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.util.AtomicFile;
import android.view.ViewGroup;
import android.view.WindowInsets;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.widget.FrameLayout;
import android.widget.Toast;
import android.window.OnBackInvokedDispatcher;

import org.json.JSONObject;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.OutputStream;
import java.io.OutputStreamWriter;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Locale;

public final class MainActivity extends Activity {
    private static final int OPEN_FILE = 10;
    private static final int SAVE_FILE = 11;
    private static final int CREAM = 0xfff7f3e8;
    private WebView web;
    private Bridge bridge;
    private ValueCallback<Uri[]> fileCallback;
    private boolean allowMultiple;
    private ExportBuffer.Item pendingSave;
    private volatile boolean exporting;

    @SuppressLint("SetJavaScriptEnabled")
    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(CREAM);
        // Android 10 still fits system windows itself. From 11 on, fit bars, cutouts
        // and the keyboard exactly once, even when edge-to-edge is mandatory.
        if (Build.VERSION.SDK_INT >= 30) {
            getWindow().setDecorFitsSystemWindows(false);
            root.setOnApplyWindowInsetsListener((view, insets) -> {
                Insets safe = insets.getInsets(WindowInsets.Type.systemBars()
                        | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
                view.setPadding(safe.left, safe.top, safe.right, safe.bottom);
                return WindowInsets.CONSUMED;
            });
        }

        restorePendingSave(state);
        bridge = new Bridge();
        web = new WebView(this);
        web.setBackgroundColor(CREAM);
        WebSettings settings = web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setBlockNetworkLoads(true);
        settings.setGeolocationEnabled(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        web.setWebViewClient(new LocalAssets(getAssets()));
        web.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback,
                                                       FileChooserParams params) {
                return pickFile(callback, params);
            }
        });
        web.addJavascriptInterface(bridge, "Native");
        root.addView(web, new FrameLayout.LayoutParams(-1, -1));
        setContentView(root);
        if (Build.VERSION.SDK_INT >= 33) {
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(
                    OnBackInvokedDispatcher.PRIORITY_DEFAULT, this::handleBack);
        }
        web.loadUrl(LocalAssets.HOME);
    }

    @Override public void onBackPressed() { handleBack(); }

    private void handleBack() {
        web.evaluateJavascript("Boolean(typeof window.loomBack==='function' && window.loomBack())",
                value -> {
                    if (!"true".equals(value) && !moveTaskToBack(true)) finish();
                });
    }

    private boolean pickFile(ValueCallback<Uri[]> callback, WebChromeClient.FileChooserParams params) {
        if (fileCallback != null) {
            callback.onReceiveValue(null);
            return true;
        }
        // Unknown extensions, especially project documents and TIFFs, can be
        // catalogued as application/octet-stream by Android storage providers.
        String[] accepts = params.getAcceptTypes();
        String type = "*/*";
        if (accepts != null && accepts.length == 1 && accepts[0] != null) {
            String only = accepts[0].trim().toLowerCase(Locale.ROOT);
            if (only.matches("image/(\\*|jpeg|png|webp|gif|bmp|heic)")) type = only;
        }
        allowMultiple = params.getMode() == WebChromeClient.FileChooserParams.MODE_OPEN_MULTIPLE;
        fileCallback = callback;
        Intent picker = new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                .setType(type).putExtra(Intent.EXTRA_ALLOW_MULTIPLE, allowMultiple)
                .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        try {
            startActivityForResult(picker, OPEN_FILE);
        } catch (RuntimeException e) {
            fileCallback = null;
            callback.onReceiveValue(null);
            notifyUser("No file picker is available.");
        }
        return true;
    }

    private static boolean externalDocument(Uri uri) {
        return uri != null && "content".equals(uri.getScheme()) && uri.getAuthority() != null
                && !ExportProvider.AUTHORITY.equals(uri.getAuthority());
    }

    @Override protected void onActivityResult(int request, int result, Intent data) {
        super.onActivityResult(request, result, data);
        Uri uri = result == RESULT_OK && data != null ? data.getData() : null;
        if (request == OPEN_FILE && fileCallback != null) {
            ValueCallback<Uri[]> callback = fileCallback;
            fileCallback = null;
            ArrayList<Uri> files = new ArrayList<>();
            if (externalDocument(uri)) files.add(uri);
            if (result == RESULT_OK && data != null && data.getClipData() != null) {
                ClipData clip = data.getClipData();
                for (int i = 0; i < clip.getItemCount() && (allowMultiple || files.isEmpty()); i++) {
                    Uri chosen = clip.getItemAt(i).getUri();
                    if (externalDocument(chosen) && !files.contains(chosen)) files.add(chosen);
                }
            }
            callback.onReceiveValue(files.isEmpty() ? null : files.toArray(new Uri[0]));
        } else if (request == SAVE_FILE && pendingSave != null) {
            ExportBuffer.Item item = pendingSave;
            pendingSave = null;
            if (result == RESULT_OK && externalDocument(uri)) {
                new Thread(() -> copyToDocument(item, uri), "Optimal-save").start();
            } else {
                item.file.delete();
                complete(item, result == RESULT_OK ? "error" : "cancelled");
            }
        }
    }

    // Restore the spool after Android reclaims the activity while DocumentsUI is in front.
    private void restorePendingSave(Bundle state) {
        if (state == null) return;
        String id = state.getString("saveId");
        if (ExportBuffer.validId(id)) {
            pendingSave = new ExportBuffer.Item(new File(ExportProvider.directory(this), id),
                    state.getString("saveName"), state.getString("saveMime"), "save");
            exporting = true;
        }
    }

    @Override protected void onSaveInstanceState(Bundle state) {
        super.onSaveInstanceState(state);
        if (pendingSave != null) {
            state.putString("saveId", pendingSave.file.getName());
            state.putString("saveName", pendingSave.name);
            state.putString("saveMime", pendingSave.mime);
        }
    }

    private void present(ExportBuffer.Item item, String address, String subject, String message) {
        if (isFinishing() || isDestroyed()) {
            item.file.delete();
            return;
        }
        try {
            if ("save".equals(item.action)) {
                pendingSave = item;
                Intent save = new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                        .setType(item.mime).putExtra(Intent.EXTRA_TITLE, item.name);
                startActivityForResult(save, SAVE_FILE);
            } else {
                Uri uri = ExportProvider.uriFor(item);
                Intent send = new Intent(Intent.ACTION_SEND).setType(item.mime)
                        .putExtra(Intent.EXTRA_STREAM, uri)
                        .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                if (message != null) {
                    if (!address.isEmpty()) send.putExtra(Intent.EXTRA_EMAIL, new String[]{address});
                    send.putExtra(Intent.EXTRA_SUBJECT, subject);
                    send.putExtra(Intent.EXTRA_TEXT, message);
                }
                send.setClipData(ClipData.newRawUri(item.name, uri));
                startActivity(Intent.createChooser(send, "Share " + item.name));
                complete(item, "shared");
            }
        } catch (RuntimeException e) {
            pendingSave = null;
            item.file.delete();
            complete(item, "error");
        }
    }

    private void copyToDocument(ExportBuffer.Item item, Uri uri) {
        boolean saved;
        try (FileInputStream in = new FileInputStream(item.file);
             OutputStream out = getContentResolver().openOutputStream(uri, "w")) {
            if (out == null) throw new IOException("Storage provider unavailable");
            byte[] block = new byte[64 * 1024];
            for (int n; (n = in.read(block)) != -1;) out.write(block, 0, n);
            saved = true;
        } catch (IOException | RuntimeException e) {
            saved = false;
        } finally {
            item.file.delete();
        }
        String status = saved ? "saved" : "error";
        runOnUiThread(() -> complete(item, status));
    }

    private void complete(ExportBuffer.Item item, String status) {
        exporting = false;
        if ("error".equals(status)) notifyUser("Couldn’t export. Check storage and try again.");
        if (isDestroyed() || isFinishing()) return;
        String detail = "{action:" + JSONObject.quote(item.action)
                + ",name:" + JSONObject.quote(item.name) + ",status:" + JSONObject.quote(status) + "}";
        web.evaluateJavascript("window.dispatchEvent(new CustomEvent('loom-export',{detail:"
                + detail + "}))", null);
    }

    private void notifyUser(String message) {
        runOnUiThread(() -> Toast.makeText(getApplicationContext(), message, Toast.LENGTH_SHORT).show());
    }

    @Override protected void onDestroy() {
        if (fileCallback != null) fileCallback.onReceiveValue(null);
        web.removeJavascriptInterface("Native");
        if (web.getParent() instanceof ViewGroup) ((ViewGroup) web.getParent()).removeView(web);
        web.destroy();
        bridge.cancel();
        super.onDestroy();
    }

    public final class Bridge {
        private final AtomicFile draft = new AtomicFile(new File(getFilesDir(), "draft.b64"));
        private final ExportBuffer stream = new ExportBuffer(ExportProvider.directory(MainActivity.this));

        Bridge() { stream.purgeExpired(); }

        @JavascriptInterface public synchronized boolean begin(String name, String mime, String action) {
            return !exporting && stream.begin(name, mime, action);
        }

        @JavascriptInterface public synchronized boolean append(String chunk) {
            return stream.append(chunk);
        }

        @JavascriptInterface public synchronized boolean finish() {
            return finishExport("", "", null);
        }

        // Explicit user gesture opens a chooser. Only that app can request
        // the file. There is no mail transport or network permission here.
        @JavascriptInterface public synchronized boolean finishQuote(String address, String subject, String message) {
            if (address == null || subject == null || message == null
                    || address.length() > 254 || subject.length() > 256 || message.length() > 6000
                    || (!address.isEmpty() && !android.util.Patterns.EMAIL_ADDRESS.matcher(address).matches())
                    || subject.indexOf('\n') >= 0 || subject.indexOf('\r') >= 0) return false;
            return finishExport(address, subject, message);
        }

        @JavascriptInterface public void reference(String key) {
            final String url;
            switch (key) {
                case "wrap": url = "https://en.lennylamb.com/baby-sling-wholesale"; break;
                case "ee": url = "https://www.ee-exclusives.com/faq/"; break;
                case "wovns": url = "https://www.wovns.com/newdesign"; break;
                case "specs": url = "https://www.wovns.com/specs"; break;
                case "ada": url = "https://adacad.org/"; break;
                default: return;
            }
            runOnUiThread(() -> {
                try {
                    startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url)).addCategory(Intent.CATEGORY_BROWSABLE));
                } catch (RuntimeException e) { notifyUser("Open " + url + " in your browser."); }
            });
        }

        private boolean finishExport(String address, String subject, String message) {
            ExportBuffer.Item item = stream.finish();
            if (item == null) return false;
            exporting = true;
            runOnUiThread(() -> present(item, address, subject, message));
            return true;
        }

        @JavascriptInterface public synchronized void cancel() { stream.abort(); }

        @JavascriptInterface public synchronized boolean saveDraft(String base64) {
            if (base64 == null || base64.length() > ExportBuffer.MAX_BYTES / 3 * 4) return false;
            FileOutputStream output = null;
            try {
                if (base64.isEmpty()) {
                    draft.delete();
                    return true;
                }
                output = draft.startWrite();
                OutputStreamWriter writer = new OutputStreamWriter(output, StandardCharsets.US_ASCII);
                writer.write(base64);
                writer.flush();
                draft.finishWrite(output);
                return true;
            } catch (IOException | RuntimeException e) {
                if (output != null) draft.failWrite(output);
                return false;
            }
        }

        @JavascriptInterface public synchronized String loadDraft() {
            try {
                return new String(draft.readFully(), StandardCharsets.US_ASCII);
            } catch (IOException | RuntimeException e) {
                return "";
            }
        }

        @JavascriptInterface public void toast(String message) {
            if (message != null) notifyUser(message.substring(0, Math.min(180, message.length())));
        }
    }
}
