package com.thedynamiclinker.optimal;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.app.AlertDialog;
import android.content.ClipData;
import android.content.Intent;
import android.graphics.Insets;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.MediaStore;
import android.provider.Settings;
import android.util.AtomicFile;
import android.view.ViewGroup;
import android.view.WindowInsets;
import android.webkit.JavascriptInterface;
import android.webkit.MimeTypeMap;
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
import java.io.InputStream;
import java.io.OutputStream;
import java.io.OutputStreamWriter;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Locale;

public final class MainActivity extends Activity {
    private static final int OPEN_FILE = 10;
    private static final int SAVE_FILE = 11;
    private static final int CAMERA = 12;
    private static final int MAX_IMAGE = 64 * 1024 * 1024;
    private static final int CAMERA_GRANTS = Intent.FLAG_GRANT_READ_URI_PERMISSION
            | Intent.FLAG_GRANT_WRITE_URI_PERMISSION;
    private static final int CREAM = 0xfff7f3e8;
    private WebView web;
    private org.yhwh.runtime.NativeCapabilities capabilities;
    private FolderStream folders;
    private ChatAssistant assistant;
    private Bridge bridge;
    private ValueCallback<Uri[]> fileCallback;
    private boolean allowMultiple;
    private ExportBuffer.Item pendingSave;
    private volatile boolean exporting;
    private LocalAssets local;
    private File capture;
    private File pendingImage;
    private String pendingMime;
    private boolean imagesReady;
    private int incomingSerial;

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
        if (state != null && ExportBuffer.validId(state.getString("cameraId"))) {
            capture = new File(CaptureProvider.directory(this), state.getString("cameraId"));
        }
        new ExportBuffer(CaptureProvider.directory(this)).purgeExpired();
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
        local = new LocalAssets(getAssets());
        web.setWebViewClient(local);
        web.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback,
                                                       FileChooserParams params) {
                return pickFile(callback, params);
            }
        });
        web.addJavascriptInterface(bridge, "Native");
        assistant = ChatAssistant.attach(this, web);
        web.addJavascriptInterface(assistant, "Plan");
        folders=new FolderStream(this,web);
        web.addJavascriptInterface(folders,"FolderStream");
        DeviceTools.install(this,web);
        capabilities=org.yhwh.runtime.NativeCapabilities.install(this,web,LocalAssets.HOME);
        root.addView(web, new FrameLayout.LayoutParams(-1, -1));
        setContentView(root);
        if (Build.VERSION.SDK_INT >= 33) {
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(
                    OnBackInvokedDispatcher.PRIORITY_DEFAULT, this::handleBack);
        }
        web.loadUrl(LocalAssets.HOME);
        if (state == null) receive(getIntent());
    }

    @Override protected void onResume() {
        super.onResume();
        if(assistant!=null)assistant.onResume(this);
    }

    @Override protected void onPause() {
        if(assistant!=null)assistant.onPause(this);
        super.onPause();
    }

    @Override protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        receive(intent);
    }

    // Shared images become File objects for the same preview used by the
    // editor. Never navigate to a sender URI or auto-apply a shared design.
    private void receive(Intent intent) {
        if (intent == null || !Intent.ACTION_SEND.equals(intent.getAction())
                || (intent.getFlags() & Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) != 0
                || intent.getType() == null || !intent.getType().startsWith("image/")) return;
        try {
            Uri shared = intent.getParcelableExtra(Intent.EXTRA_STREAM);
            if (shared == null && intent.getClipData() != null && intent.getClipData().getItemCount() > 0)
                shared = intent.getClipData().getItemAt(0).getUri();
            if (!externalDocument(shared)) {
                notifyUser("Choose a picture in Photos or Files.");
                return;
            }
            final Uri source = shared;
            final int ticket = ++incomingSerial;
            new Thread(() -> copyImage(source, intent.getType(), ticket), "Optimal-image").start();
        } catch (RuntimeException badShare) {
            notifyUser("Choose a picture in Photos or Files.");
        }
    }

    // Android may understand phone camera formats the WebView cannot decode.
    private static boolean nativePhoto(String mime) {
        return mime != null && mime.matches("image/(heic|heif|heic-sequence|heif-sequence|avif|x-adobe-dng)");
    }

    private File convertPhoneImage(File source) throws IOException {
        android.graphics.Bitmap image = android.graphics.ImageDecoder.decodeBitmap(
                android.graphics.ImageDecoder.createSource(source), (decoder, info, src) -> {
                    int width=info.getSize().getWidth(), height=info.getSize().getHeight();
                    double ratio=Math.min(1.0,2400.0/Math.max(width,height));
                    decoder.setTargetSize(Math.max(1,(int)(width*ratio)), Math.max(1,(int)(height*ratio)));
                    decoder.setAllocator(android.graphics.ImageDecoder.ALLOCATOR_SOFTWARE);
                });
        File target = null;
        try {
            target=CaptureProvider.create(this);
            try (OutputStream stream=new FileOutputStream(target)) {
                if (!image.compress(android.graphics.Bitmap.CompressFormat.PNG,100,stream)) throw new IOException();
            }
            source.delete();
            return target;
        } catch(IOException | RuntimeException e) {
            if(target!=null)target.delete();
            throw e;
        } finally { image.recycle(); }
    }

    private void copyImage(Uri source, String fallback, int ticket) {
        File temp = null;
        try {
            String type = getContentResolver().getType(source);
            if (type == null || !type.startsWith("image/")) type = fallback;
            final String mime = nativePhoto(type) ? "image/png" : ExportBuffer.cleanMime(type);
            temp = CaptureProvider.create(this);
            try (InputStream in = getContentResolver().openInputStream(source);
                 OutputStream out = new FileOutputStream(temp)) {
                if (in == null) throw new IOException();
                byte[] block = new byte[64 * 1024];
                int count = 0;
                for (int n; (n = in.read(block)) != -1;) {
                    count += n;
                    if (count > MAX_IMAGE) throw new IOException();
                    out.write(block, 0, n);
                }
                if (count == 0) throw new IOException();
            }
            if(nativePhoto(type))temp=convertPhoneImage(temp);
            final File file = temp;
            runOnUiThread(() -> {
                if (ticket != incomingSerial || isDestroyed() || isFinishing()) file.delete();
                else queueImage(file, mime);
            });
        } catch (SecurityException denied) {
            if (temp != null) temp.delete();
            notifyUser("Picture access expired. Choose it again in Files.");
        } catch (IOException | RuntimeException failed) {
            if (temp != null) temp.delete();
            notifyUser("Could not open the shared picture. Try a local image under 64 MB.");
        }
    }

    private void queueImage(File file, String mime) {
        if (pendingImage != null) pendingImage.delete();
        pendingImage = file;
        pendingMime = mime;
        deliverImage();
    }

    private void deliverImage() {
        if (!imagesReady || pendingImage == null || isDestroyed() || isFinishing()) return;
        String path = local.offer(pendingImage);
        pendingImage = null;
        String extension = MimeTypeMap.getSingleton().getExtensionFromMimeType(pendingMime);
        String name = extension == null ? "Shared design" : "Shared design." + extension;
        web.evaluateJavascript("fetch(" + JSONObject.quote(path) + ").then(r=>{"
                + "if(!r.ok)throw Error();return r.blob()}).then(b=>{"
                + "let f=new File([b]," + JSONObject.quote(name) + ",{type:" + JSONObject.quote(pendingMime)
                + "});window.dispatchEvent(new CustomEvent('loom-image',{detail:f}))"
                + "}).catch(()=>Native.toast('Could not open photo. Choose it from Files.'))", null);
    }

    @Override public void onBackPressed() { handleBack(); }

    private void handleBack() {
        web.evaluateJavascript("Boolean((window.Workshop && window.Workshop.back()) || typeof window.loomBack==='function' && window.loomBack())",
                value -> {
                    if (!"true".equals(value) && !moveTaskToBack(true)) finish();
                });
    }

    private boolean pickFile(ValueCallback<Uri[]> callback, WebChromeClient.FileChooserParams params) {
        if (fileCallback != null || capture != null) {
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
        if (params.isCaptureEnabled() && type.startsWith("image/")) {
            try {
                capture = CaptureProvider.create(this);
                Uri output = CaptureProvider.uriFor(capture);
                Intent camera = new Intent(MediaStore.ACTION_IMAGE_CAPTURE)
                        .putExtra(MediaStore.EXTRA_OUTPUT, output).addFlags(CAMERA_GRANTS);
                camera.setClipData(ClipData.newRawUri(CaptureProvider.NAME, output));
                startActivityForResult(camera, CAMERA);
                return true;
            } catch (IOException | RuntimeException unavailable) {
                if (capture != null) capture.delete();
                capture = null;
                notifyUser("The camera is unavailable. Choose a picture instead.");
            }
        }
        // Both pickers grant access to the selected items only. Optimal never needs
        // library-wide storage permission or direct access to the camera.
        Intent picker = new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                .setType(type).putExtra(Intent.EXTRA_ALLOW_MULTIPLE, allowMultiple)
                .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        try {
            startActivityForResult(picker, OPEN_FILE);
        } catch (RuntimeException unavailable) {
            try {
                startActivityForResult(picker.setAction(Intent.ACTION_GET_CONTENT), OPEN_FILE);
            } catch (RuntimeException blocked) {
                fileCallback = null;
                callback.onReceiveValue(null);
                pickerSettings("Enable Files or a compatible picker in Android Settings, then choose your file again.");
            }
        }
        return true;
    }

    // Android's picker owns the temporary grant. A permission toggle on Optimal
    // cannot re-enable a disabled system picker.
    private void pickerSettings(String message) {
        if (isFinishing() || isDestroyed()) return;
        new AlertDialog.Builder(this).setTitle("File picker unavailable").setMessage(message)
                .setNegativeButton(android.R.string.cancel, null)
                .setPositiveButton("Apps settings", (dialog, which) -> {
                    try { startActivity(new Intent(Settings.ACTION_MANAGE_APPLICATIONS_SETTINGS)); }
                    catch (RuntimeException unavailable) { notifyUser("Open Android Settings and choose Apps."); }
                }).show();
    }

    private static boolean externalDocument(Uri uri) {
        return uri != null && "content".equals(uri.getScheme()) && uri.getAuthority() != null
                && !ExportProvider.AUTHORITY.equals(uri.getHost())
                && !CaptureProvider.AUTHORITY.equals(uri.getHost());
    }

    @Override protected void onActivityResult(int request, int result, Intent data) {
        super.onActivityResult(request, result, data);
        if(capabilities!=null&&capabilities.onActivityResult(request,result,data))return;
        if(folders!=null)folders.result(request,result,data);
        Uri uri = result == RESULT_OK && data != null ? data.getData() : null;
        if (request == CAMERA && capture != null) {
            File shot = capture;
            capture = null;
            Uri output = CaptureProvider.uriFor(shot);
            revokeUriPermission(output, CAMERA_GRANTS);
            ValueCallback<Uri[]> callback = fileCallback;
            fileCallback = null;
            if (result == RESULT_OK && shot.length() > 0 && shot.length() <= MAX_IMAGE) {
                if (callback != null) callback.onReceiveValue(new Uri[]{output});
                else queueImage(shot, "image/jpeg"); // Activity restored while the camera was open.
            } else {
                shot.delete();
                if (callback != null) callback.onReceiveValue(null);
                if (result == RESULT_OK) notifyUser("No usable picture. Choose a photo under 64 MB.");
            }
        } else if (request == OPEN_FILE && fileCallback != null) {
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
            if(files.size()==1) {
                Uri picked=files.get(0);
                String mime=null;
                try { mime=getContentResolver().getType(picked); } catch(RuntimeException ignored) {}
                if(nativePhoto(mime)) {
                    callback.onReceiveValue(null);
                    final String type=mime;
                    final int ticket=++incomingSerial;
                    new Thread(() -> copyImage(picked,type,ticket),"Optimal-photo").start();
                    return;
                }
            }
            if (result == RESULT_OK && files.isEmpty())
                notifyUser("Android did not share a readable file. Choose it again in Files.");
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
        if (capture != null) state.putString("cameraId", capture.getName());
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
                    if (!subject.isEmpty()) send.putExtra(Intent.EXTRA_SUBJECT, subject);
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
            if ("save".equals(item.action))
                pickerSettings("Enable Android Files in Settings to save a copy, or use Share instead.");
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

    @Override public void onRequestPermissionsResult(int request,String[] permissions,int[] results) {
        super.onRequestPermissionsResult(request,permissions,results);
        if(capabilities!=null)capabilities.onRequestPermissionsResult(request,permissions,results);
    }

    @Override protected void onDestroy() {
        if(capabilities!=null)capabilities.close();
        if (pendingImage != null) pendingImage.delete();
        if (fileCallback != null) fileCallback.onReceiveValue(null);
        web.removeJavascriptInterface("Native");
        web.removeJavascriptInterface("Plan");
        web.removeJavascriptInterface("FolderStream");
            web.removeJavascriptInterface("DeviceTools");
        if(folders!=null)folders.close();
        assistant.detach(this);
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

        @JavascriptInterface public void imagesReady() {
            runOnUiThread(() -> {
                imagesReady = true;
                deliverImage();
            });
        }

        @JavascriptInterface public synchronized boolean finishAssist(String prompt) {
            if (prompt == null || prompt.isEmpty() || prompt.length() > 6000) return false;
            return finishExport("", "", prompt);
        }

        // Explicit user gesture opens a chooser. Only that app can request
        // the file. No mail is sent by Optimal.
        @JavascriptInterface public synchronized boolean finishQuote(String address, String subject, String message) {
            if (address == null || subject == null || message == null
                    || address.length() > 254 || subject.length() > 256 || message.length() > 6000
                    || (!address.isEmpty() && !android.util.Patterns.EMAIL_ADDRESS.matcher(address).matches())
                    || subject.indexOf('\n') >= 0 || subject.indexOf('\r') >= 0) return false;
            return finishExport(address, subject, message);
        }

        @JavascriptInterface public boolean copyRecipients(String list) {
            if (list == null || list.length() > 4096 || list.isEmpty()) return false;
            String[] addresses = list.split(", ", -1);
            if(addresses.length>40)return false;
            for(String address:addresses)if(!android.util.Patterns.EMAIL_ADDRESS.matcher(address).matches())return false;
            try {
                android.content.ClipboardManager clipboard=getSystemService(android.content.ClipboardManager.class);
                clipboard.setPrimaryClip(ClipData.newPlainText("Optimal factory emails",list));
                return true;
            } catch(RuntimeException unavailable) { return false; }
        }

        @JavascriptInterface public void reference(String key) {
            final String url;
            switch (key) {
                case "mill-matex": url = "https://matexexport.com/contact/"; break;
                case "mill-velora": url = "https://velorafabric.com/"; break;
                case "mill-lenny": url = "https://en.lennylamb.com/baby-sling-wholesale"; break;
                case "mill-jacquard": url = "https://jacquardworks.com/pages/contact"; break;
                case "mill-ee": url = "https://www.ee-exclusives.com/contact/"; break;
                case "mill-vanamo": url = "https://wearababy.com/page/45/custom-made-vanamo"; break;
                case "mill-qifu": url = "https://qifu2023.com/contact/"; break;
                case "mill-joy": url = "https://www.joyandjoebaby.com/contact-us.html"; break;
                case "mill-cedl": url = "https://en.cedlfabric.com/contact_us.html"; break;
                case "mill-ferguson": url = "https://fergusonsirishlinen.com/pages/bespoke-services"; break;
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
