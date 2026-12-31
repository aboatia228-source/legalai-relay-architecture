package com.legalai.lawyerpro.main;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * جسر الواجهة لخادم الريلاي: الواجهة هي اللي بتقرر تشغّله (تليفون المدير
 * العام بس)، والجسر بينفّذ ويقول المنفذ الفعلي.
 */
@CapacitorPlugin(name = "RelayServer")
public class RelayServerPlugin extends Plugin {

    @PluginMethod
    public void start(PluginCall call) {
        int port = call.getInt("port", RelayServer.DEFAULT_PORT);
        String json = RelayServer.start(getContext(), port);
        call.resolve(toObject(json));
    }

    @PluginMethod
    public void stop(PluginCall call) {
        RelayServer.stop();
        call.resolve(toObject(RelayServer.statusJson()));
    }

    @PluginMethod
    public void status(PluginCall call) {
        call.resolve(toObject(RelayServer.statusJson()));
    }

    /** حالة الشاشة: العنوان والكود والأجهزة المربوطة. الكود ما بيتخدمش على الشبكة. */
    @PluginMethod
    public void state(PluginCall call) {
        call.resolve(toObject(RelayServer.stateJson()));
    }

    /** رد الخادم JSON جاهز؛ بنمرّره زي ما هو بدل ما نعيد تجميعه بمفاتيح. */
    private JSObject toObject(String json) {
        JSObject out = new JSObject();
        try {
            out.put("raw", json);
            org.json.JSONObject parsed = new org.json.JSONObject(json);
            out.put("ok", parsed.optBoolean("ok", false));
            out.put("running", parsed.optBoolean("running", false));
            out.put("port", parsed.optInt("port", 0));
            out.put("error", parsed.optString("error", ""));
            out.put("address", parsed.optString("address", ""));
            out.put("pairingCode", parsed.optString("pairingCode", ""));
            // toObject بيبني الكائن مفتاح مفتاح، فأي مفتاح مش مذكور هنا بيضيع
            // في الطريق — ووقت إصدار الكود ضاع كده، والكارت ما قدرش يحسب
            // انتهاء الـQR. المفتاح بقى بيتنقل صريح.
            out.put("codeIssuedAt", parsed.optLong("codeIssuedAt", 0L));
            org.json.JSONArray list = parsed.optJSONArray("devices");
            com.getcapacitor.JSArray devices = new com.getcapacitor.JSArray();
            if (list != null) {
                for (int i = 0; i < list.length(); i++) {
                    org.json.JSONObject item = list.optJSONObject(i);
                    if (item == null) continue;
                    JSObject device = new JSObject();
                    device.put("id", item.optString("id", ""));
                    device.put("name", item.optString("name", ""));
                    device.put("role", item.optString("role", ""));
                    device.put("pairedAt", item.optLong("pairedAt", 0L));
                    devices.put(device);
                }
            }
            out.put("devices", devices);
            org.json.JSONArray uploadList = parsed.optJSONArray("uploads");
            com.getcapacitor.JSArray uploads = new com.getcapacitor.JSArray();
            if (uploadList != null) {
                for (int i = 0; i < uploadList.length(); i++) {
                    org.json.JSONObject item = uploadList.optJSONObject(i);
                    if (item == null) continue;
                    JSObject upload = new JSObject();
                    upload.put("id", item.optString("id", ""));
                    upload.put("fileName", item.optString("fileName", ""));
                    upload.put("docType", item.optString("docType", ""));
                    upload.put("bytes", item.optLong("bytes", 0L));
                    upload.put("receivedAt", item.optLong("receivedAt", 0L));
                    upload.put("deviceName", item.optString("deviceName", ""));
                    upload.put("state", item.optString("state", ""));
                    uploads.put(upload);
                }
            }
            out.put("uploads", uploads);
        } catch (Exception error) {
            out.put("ok", false);
            out.put("running", false);
            out.put("port", 0);
            out.put("error", String.valueOf(error.getMessage()));
        }
        return out;
    }
}
