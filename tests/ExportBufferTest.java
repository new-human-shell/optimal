package com.thedynamiclinker.optimal;

import java.io.File;
import java.nio.file.Files;
import java.util.Arrays;
import java.util.Base64;
import java.util.Random;

/** Host-side tests. Run from the project directory with bash tests/export-buffer.sh. */
public final class ExportBufferTest {
    private static void check(boolean condition, String reason) {
        if (!condition) throw new AssertionError(reason);
    }

    public static void main(String[] args) throws Exception {
        File folder = new File(args[0], "spool");
        ExportBuffer stream = new ExportBuffer(folder);
        check(!stream.begin("design", "text/plain", "open"), "Unsupported operation");
        check(!stream.append("YQ==") && stream.finish() == null, "Missing start");
        check(stream.begin("../design:\\name.tif", "image/tiff", "save"), "Start transfer");
        check(!stream.begin("other", "text/plain", "share"), "No interleaving transfers");
        byte[] block = new byte[ExportBuffer.CHUNK_BYTES];
        new Random(2026).nextBytes(block);
        String chunk = Base64.getEncoder().encodeToString(block);
        check(stream.append(chunk) && stream.append("AP8="), "Append full and partial chunks");
        ExportBuffer.Item item = stream.finish();
        check(item != null && item.file.isFile(), "Finish");
        check(item.name.equals("_design__name.tif") && item.mime.equals("image/tiff"), "Metadata");
        check(ExportBuffer.validId(item.file.getName()) && !ExportBuffer.validId("../draft.b64"),
                "Only random IDs are file paths");
        byte[] bytes = Files.readAllBytes(item.file.toPath());
        check(bytes.length == block.length + 2 && bytes[block.length] == 0 && bytes[block.length + 1] == -1,
                "Final bytes");
        check(Arrays.equals(block, Arrays.copyOf(bytes, block.length)), "First chunk round trip");
        check(item.file.setLastModified(1L), "Simulate expired export");
        stream.purgeExpired();
        check(!item.file.exists(), "Purge expired exports");

        check(stream.begin("file", "text/plain", "share") && !stream.append("bad!"), "Bad Base64");
        check(stream.begin("file", "text/plain", "share") && !stream.append(chunk + "AAAA"),
                "Oversized chunk");
        check(stream.begin("file", "text/plain", "share") && stream.finish() == null, "Empty export");
        check(stream.begin("file", "text/plain", "share") && stream.append("YQ=="), "Before cancel");
        stream.abort();
        check(folder.list().length == 0 && stream.finish() == null, "Cancellation removes the file");

        check(stream.begin(null, null, "save"), "New transfer");
        for (int n = 0; n < ExportBuffer.MAX_BYTES / ExportBuffer.CHUNK_BYTES; n++) {
            check(stream.append(chunk), "Chunk " + n);
        }
        check(folder.listFiles()[0].length() == 120L * 1024 * 1024, "Exactly 120 MiB accepted");
        check(!stream.append("YQ==") && stream.finish() == null && folder.list().length == 0,
                "One byte over the limit removes the partial file");
        System.out.println("Android export buffer tests passed.");
    }
}
