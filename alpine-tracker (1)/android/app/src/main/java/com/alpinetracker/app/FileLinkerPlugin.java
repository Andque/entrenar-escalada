package com.alpinetracker.app;

import android.content.Intent;
import android.net.Uri;
import androidx.activity.result.ActivityResult;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "FileLinker")
public class FileLinkerPlugin extends Plugin {

    @PluginMethod
    public void pickPersistentFile(PluginCall call) {
        Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT);
        intent.addCategory(Intent.CATEGORY_OPENABLE);
        intent.setType("*/*");
        intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        intent.addFlags(Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION);
        startActivityForResult(call, intent, "handlePickResult");
    }

    @ActivityCallback
    private void handlePickResult(PluginCall call, ActivityResult result) {
        if (call == null) return;

        if (result.getResultCode() == android.app.Activity.RESULT_OK) {
            Intent data = result.getData();
            if (data != null && data.getData() != null) {
                Uri uri = data.getData();

                try {
                    // Persist the permission so the app can access the file later
                    int takeFlags = Intent.FLAG_GRANT_READ_URI_PERMISSION;
                    if ((data.getFlags() & Intent.FLAG_GRANT_WRITE_URI_PERMISSION) != 0) {
                        takeFlags |= Intent.FLAG_GRANT_WRITE_URI_PERMISSION;
                    }
                    getContext().getContentResolver()
                        .takePersistableUriPermission(uri, takeFlags);

                    // Get file name and mime type
                    String mimeType = getContext().getContentResolver().getType(uri);
                    String name = "";
                    android.database.Cursor cursor = getContext().getContentResolver()
                        .query(uri, null, null, null, null);
                    if (cursor != null && cursor.moveToFirst()) {
                        int nameIndex = cursor.getColumnIndex(
                            android.provider.OpenableColumns.DISPLAY_NAME);
                        if (nameIndex >= 0) name = cursor.getString(nameIndex);
                        cursor.close();
                    }

                    JSObject ret = new JSObject();
                    ret.put("uri", uri.toString());
                    ret.put("mimeType", mimeType != null ? mimeType : "application/pdf");
                    ret.put("name", name);
                    call.resolve(ret);
                } catch (Exception e) {
                    call.reject("Error taking persistable permission: " + e.getMessage());
                }
            } else {
                call.reject("No file selected");
            }
        } else {
            call.reject("cancelled");
        }
    }

    @PluginMethod
    public void copyToCache(PluginCall call) {
        String uriString = call.getString("uri");
        if (uriString == null) {
            call.reject("URI is required");
            return;
        }
        try {
            android.net.Uri uri = android.net.Uri.parse(uriString);
            java.io.InputStream in = getContext().getContentResolver().openInputStream(uri);
            if (in == null) {
                call.reject("Could not open file stream");
                return;
            }
            // Get original file name
            String name = "temp_guide.pdf";
            android.database.Cursor cursor = getContext().getContentResolver()
                .query(uri, null, null, null, null);
            if (cursor != null && cursor.moveToFirst()) {
                int nameIndex = cursor.getColumnIndex(android.provider.OpenableColumns.DISPLAY_NAME);
                if (nameIndex >= 0) name = cursor.getString(nameIndex);
                cursor.close();
            }
            // Save temporarily in cache directory
            java.io.File tempFile = new java.io.File(getContext().getCacheDir(), name);
            java.io.FileOutputStream out = new java.io.FileOutputStream(tempFile);
            byte[] buffer = new byte[8192];
            int bytesRead;
            while ((bytesRead = in.read(buffer)) > 0) {
                out.write(buffer, 0, bytesRead);
            }
            out.close();
            in.close();
            JSObject ret = new JSObject();
            ret.put("path", tempFile.getAbsolutePath());
            call.resolve(ret);
        } catch (Exception e) {
            call.reject("Error copying to cache: " + e.getMessage());
        }
    }
}
