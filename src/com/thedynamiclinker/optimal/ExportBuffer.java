package com.thedynamiclinker.optimal;

import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.util.Base64;
import java.util.Locale;
import java.util.UUID;

/** One in-progress export. The public display name is never used as a file path. */
final class ExportBuffer {
    static final int MAX_BYTES = 120 * 1024 * 1024;
    static final int CHUNK_BYTES = 96 * 1024;

    static final class Item {
        final File file;
        final String name, mime, action;

        Item(File file, String name, String mime, String action) {
            this.file = file;
            this.name = cleanName(name);
            this.mime = cleanMime(mime);
            this.action = action;
        }
    }

    private final File directory;
    private Item item;
    private FileOutputStream output;
    private int size;

    ExportBuffer(File directory) {
        this.directory = directory;
    }

    static String cleanName(String input) {
        String name = input == null ? "" : input.trim()
                .replaceAll("[\\p{Cc}\\p{Cf}\\\\/:*?\"<>|]", "_")
                .replaceFirst("^\\.+", "");
        if (name.isEmpty()) return "Optimal";
        if (name.length() > 96) {
            int dot = name.lastIndexOf('.');
            String suffix = dot > 0 && name.length() - dot <= 12 ? name.substring(dot) : "";
            name = name.substring(0, 96 - suffix.length()) + suffix;
        }
        return name;
    }

    static String cleanMime(String input) {
        String type = input == null ? "" : input.split(";", 2)[0].trim().toLowerCase(Locale.ROOT);
        return type.matches("[a-z0-9.+_-]{1,40}/[a-z0-9.+_-]{1,96}")
                ? type : "application/octet-stream";
    }

    static boolean validId(String id) {
        return id != null && id.matches("[a-f0-9]{32}");
    }

    boolean begin(String name, String mime, String action) {
        if (item != null || !("save".equals(action) || "share".equals(action))) return false;
        try {
            if (!directory.isDirectory() && !directory.mkdirs()) return false;
            String id = UUID.randomUUID().toString().replace("-", "");
            File file = new File(directory, id);
            if (!file.createNewFile()) return false;
            item = new Item(file, name, mime, action);
            size = 0;
            output = new FileOutputStream(file);
            return true;
        } catch (IOException | RuntimeException e) {
            abort();
            return false;
        }
    }

    boolean append(String encoded) {
        if (output == null) return false;
        try {
            if (encoded == null || encoded.length() > CHUNK_BYTES / 3 * 4) {
                abort();
                return false;
            }
            byte[] chunk = Base64.getDecoder().decode(encoded);
            if (size + chunk.length > MAX_BYTES) {
                abort();
                return false;
            }
            output.write(chunk);
            size += chunk.length;
            return true;
        } catch (IOException | RuntimeException e) {
            abort();
            return false;
        }
    }

    Item finish() {
        if (output == null || size == 0) {
            abort();
            return null;
        }
        try {
            output.close();
            Item result = item;
            item = null;
            output = null;
            return result;
        } catch (IOException e) {
            abort();
            return null;
        }
    }

    void abort() {
        if (output != null) {
            try { output.close(); } catch (IOException ignored) {}
        }
        if (item != null) item.file.delete();
        item = null;
        output = null;
    }

    void purgeExpired() {
        File[] files = directory.listFiles();
        if (files == null) return;
        long cutoff = System.currentTimeMillis() - 24 * 60 * 60 * 1000L;
        for (File file : files) {
            if (validId(file.getName()) && file.lastModified() < cutoff) file.delete();
        }
    }
}
