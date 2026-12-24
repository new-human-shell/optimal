package com.thedynamiclinker.optimal;

import android.content.res.AssetManager;
import android.net.Uri;
import android.webkit.MimeTypeMap;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import java.io.ByteArrayInputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;

/** The HTTPS origin is virtual. All of its resources come from the installed APK. */
final class LocalAssets extends WebViewClient {
    @Override public void onPageFinished(WebView view,String url){
        super.onPageFinished(view,url);
        org.yhwh.surface.FeatureSurfaceProvider.navigation(view,url,HOME);
        org.yhwh.surface.FeatureSurfaceProvider.documentReady(view);
    }
    @Override public void onPageStarted(WebView view,String url,android.graphics.Bitmap icon){
        org.yhwh.surface.FeatureSurfaceProvider.navigation(view,url,HOME);
        super.onPageStarted(view,url,icon);
    }

    private static final String HOST = "appassets.androidplatform.net";
    static final String HOME = "https://" + HOST + "/index.html";

    private final AssetManager assets;
    private File incoming;

    // One use only. Never expose local paths, provider URIs, or an arbitrary
    // file reader to the WebView. Only the bridge can issue the random ticket.
    synchronized String offer(File image) {
        if (incoming != null) incoming.delete();
        incoming = image;
        return "incoming/" + image.getName();
    }

    private synchronized WebResourceResponse takeImage(String name) {
        if (incoming == null || !name.equals("incoming/" + incoming.getName())) return missing();
        File image = incoming;
        incoming = null;
        try {
            Map<String, String> headers = new HashMap<>();
            headers.put("Cache-Control", "no-store");
            headers.put("Content-Security-Policy", "default-src 'none'; sandbox");
            headers.put("X-Content-Type-Options", "nosniff");
            return new WebResourceResponse("application/octet-stream", null, 200, "OK",
                    headers, new FileInputStream(image));
        } catch (IOException e) {
            return missing();
        } finally {
            // Android keeps the open file descriptor valid after unlink.
            image.delete();
        }
    }

    LocalAssets(AssetManager assets) {
        this.assets = assets;
    }

    private static boolean isHome(Uri url) {
        return HOME.equals(url.buildUpon().fragment(null).build().toString());
    }

    @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
        return !request.isForMainFrame() || !isHome(request.getUrl());
    }

    @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
        Uri url = request.getUrl();
        String path = url.getPath();
        if (!"GET".equals(request.getMethod()) || !"https".equals(url.getScheme())
                || !HOST.equals(url.getAuthority()) || path == null || !path.startsWith("/")
                || path.contains("..") || path.indexOf('\\') != -1 || path.indexOf(0) != -1
                || (request.isForMainFrame() && !isHome(url))) return missing();

        String name = path.substring(1);
        if (name.startsWith("incoming/")) return takeImage(name);
        try {
            InputStream data = assets.open(name, AssetManager.ACCESS_STREAMING);
            String type = mime(name);
            String encoding = type.startsWith("text/") || type.equals("application/json")
                    || type.equals("application/javascript") ? "UTF-8" : null;
            Map<String, String> headers = new HashMap<>();
            headers.put("Cache-Control", "no-store");
            headers.put("X-Content-Type-Options", "nosniff");
            headers.put("Content-Security-Policy",
                    "default-src 'none'; script-src 'self' 'unsafe-inline'; "
                    + "style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; "
                    + "font-src 'self' data:; connect-src 'self' blob: data:; worker-src 'self' blob:; "
                    + "frame-ancestors 'none'; base-uri 'none'; form-action 'none'");
            return new WebResourceResponse(type, encoding, 200, "OK", headers, data);
        } catch (IOException e) {
            return missing();
        }
    }

    private static String mime(String name) {
        String extension = name.substring(name.lastIndexOf('.') + 1).toLowerCase(Locale.ROOT);
        switch (extension) {
            case "js":
            case "mjs": return "application/javascript";
            case "css": return "text/css";
            case "html": return "text/html";
            case "json": return "application/json";
            case "svg": return "image/svg+xml";
            case "woff2": return "font/woff2";
            case "woff": return "font/woff";
            case "ttf": return "font/ttf";
            case "otf": return "font/otf";
            default:
                String type = MimeTypeMap.getSingleton().getMimeTypeFromExtension(extension);
                return type != null ? type : "application/octet-stream";
        }
    }

    private static WebResourceResponse missing() {
        return new WebResourceResponse("text/plain", "UTF-8", 404, "Not Found",
                null, new ByteArrayInputStream(new byte[0]));
    }
}
