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
        String json = RelayServer.start(port);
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
        } catch (Exception error) {
            out.put("ok", false);
            out.put("running", false);
            out.put("port", 0);
            out.put("error", String.valueOf(error.getMessage()));
        }
        return out;
    }
}
