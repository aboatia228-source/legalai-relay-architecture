package com.legalai.lawyerpro.main;

import android.content.Context;
import android.util.Log;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.security.SecureRandom;

import java.io.OutputStream;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.ServerSocket;
import java.net.Socket;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;

/**
 * خادم الريلاي: تليفون المدير العام بيخدم المحامين على الشبكة المحلية بنفسه.
 *
 * ده الخادم الوحيد على الجهاز. مش بيعتمد على أي مكتب: لو المكتب مقفول،
 * المحامي بيكلّم التليفون ده وبيوصل شغله، والتليفون هو اللي يوصّله للمكتب
 * لما يبقى متاح. المنفذ ثابت ومعروف عشان العنوان اللي بيتعرض على الشاشة
 * يبقى هو اللي المحامي بيكتبه فعلًا.
 *
 * الخادم مابيقراش ولا بيكتب بيانات لوحده: كل مسار بيرجّع حالته، والبيانات
 * بتبقى في مخزن التطبيق. القرار في الواجهة، والخادم ناقل.
 */
public final class RelayServer {

    static final String TAG = "LegalAIRelay";
    static final int DEFAULT_PORT = 8099;
    private static final int MAX_HEADER_LINES = 60;
    private static final int MAX_BODY_BYTES = 64 * 1024;

    private static Context appContext;
    private static final String STATE_FILE = "relay-state.json";
    private static final long CODE_TTL_MS = 10L * 60L * 1000L;
    private static String pairingCode = "";
    private static long codeIssuedAt = 0L;
    private static final JSONArray devices = new JSONArray();
    private static final JSONArray uploads = new JSONArray();
    private static final String UPLOADS_DIR = "relay-uploads";
    private static final SecureRandom random = new SecureRandom();

    private static ServerSocket serverSocket;
    private static ExecutorService pool;
    private static Thread acceptThread;
    private static int boundPort = 0;
    private static String lastError = "";

    private RelayServer() {
    }

    /** تشغيل الخادم. بيرجع JSON الحالة، ولو المنفذ مشغول بيقول السبب مش بيسكت. */
    static synchronized String start(Context context, int port) {
        if (context != null && appContext == null) {
            appContext = context.getApplicationContext();
            loadState();
        }
        refreshCodeIfStale();
        if (serverSocket != null && !serverSocket.isClosed()) {
            return statusJson();
        }
        lastError = "";
        int wanted = port > 0 ? port : DEFAULT_PORT;
        try {
            ServerSocket candidate = new ServerSocket();
            candidate.setReuseAddress(true);
            candidate.bind(new InetSocketAddress(InetAddress.getByName("0.0.0.0"), wanted));
            serverSocket = candidate;
            boundPort = candidate.getLocalPort();
            pool = Executors.newFixedThreadPool(3);
            final ServerSocket serving = candidate;
            acceptThread = new Thread(new Runnable() {
                @Override
                public void run() {
                    acceptLoop(serving);
                }
            }, "legalai-relay-accept");
            acceptThread.setDaemon(true);
            acceptThread.start();
            Log.i(TAG, "relay server listening on 0.0.0.0:" + boundPort);
        } catch (Exception error) {
            lastError = String.valueOf(error.getMessage() == null ? error : error.getMessage());
            boundPort = 0;
            serverSocket = null;
            Log.e(TAG, "relay server failed to bind: " + lastError);
        }
        return statusJson();
    }

    static synchronized void stop() {
        try {
            if (serverSocket != null) serverSocket.close();
        } catch (Exception ignored) {
            /* الإغلاق مش محتاج تقرير */
        }
        serverSocket = null;
        boundPort = 0;
        if (pool != null) {
            pool.shutdownNow();
            try {
                pool.awaitTermination(500, TimeUnit.MILLISECONDS);
            } catch (InterruptedException ignored) {
                Thread.currentThread().interrupt();
            }
            pool = null;
        }
        acceptThread = null;
        Log.i(TAG, "relay server stopped");
    }

    /** كود الربط بيتعرض على شاشة المدير العام بس — مابيتخدمش على الشبكة أبدًا. */
    static synchronized String pairingCode() {
        refreshCodeIfStale();
        return pairingCode;
    }

    static synchronized String address() {
        return localIpv4() + ":" + boundPort;
    }

    private static void refreshCodeIfStale() {
        long now = System.currentTimeMillis();
        if (!pairingCode.isEmpty() && now - codeIssuedAt < CODE_TTL_MS) return;
        pairingCode = newCode();
        codeIssuedAt = now;
        saveState();
    }

    /** كود من ستة حروف/أرقام، من غير حروف بتتلخبط في الكتابة (0/O, 1/I). */
    private static String newCode() {
        final String alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
        StringBuilder out = new StringBuilder();
        for (int i = 0; i < 6; i++) {
            if (i == 3) out.append('-');
            out.append(alphabet.charAt(random.nextInt(alphabet.length())));
        }
        return out.toString();
    }

    private static String localIpv4() {
        try {
            java.util.Enumeration<java.net.NetworkInterface> nets = java.net.NetworkInterface.getNetworkInterfaces();
            while (nets.hasMoreElements()) {
                java.net.NetworkInterface net = nets.nextElement();
                if (!net.isUp() || net.isLoopback()) continue;
                java.util.Enumeration<java.net.InetAddress> addresses = net.getInetAddresses();
                while (addresses.hasMoreElements()) {
                    java.net.InetAddress address = addresses.nextElement();
                    if (address instanceof java.net.Inet4Address && !address.isLoopbackAddress()) {
                        String host = address.getHostAddress();
                        if (host != null && !host.startsWith("127.")) return host;
                    }
                }
            }
        } catch (Exception ignored) {
            /* العنوان مش متاح: الشاشة هتقول كده بدل ما تكتب عنوان غلط */
        }
        return "";
    }

    /** رد الربط: بيقارن الكود ويتحقق منه، وبيرجّع توكن للجهاز. */
    private static String pair(String body) {
        String code = "";
        String deviceName = "";
        try {
            JSONObject parsed = new JSONObject(body == null || body.isEmpty() ? "{}" : body);
            // الكود بيتكتب بإيد المحامي، فالشُرَط والمسافات وحروف صغيرة كلها نفس
            // الكود. التطبيع لازم يكون على الطرفين بنفس القاعدة، وإلا كل ربط من
            // التطبيق الحقيقي بيرجع «bad_code» والكود شكله صح على الشاشة.
            code = parsed.optString("code", "").trim().toUpperCase().replaceAll("[^A-Z0-9]", "");
            deviceName = parsed.optString("deviceName", "").trim();
        } catch (Exception error) {
            return "{\"ok\":false,\"error\":\"bad_json\"}";
        }
        refreshCodeIfStale();
        String expected = pairingCode == null ? "" : pairingCode.toUpperCase().replaceAll("[^A-Z0-9]", "");
        if (code.isEmpty() || !code.equals(expected)) {
            return "{\"ok\":false,\"error\":\"bad_code\"}";
        }
        String token = newToken();
        String deviceId = "dev-" + newToken().substring(0, 12);
        try {
            JSONObject device = new JSONObject();
            device.put("id", deviceId);
            device.put("name", deviceName.isEmpty() ? "جهاز محامي" : deviceName);
            device.put("role", "assistant_lawyer");
            device.put("pairedAt", System.currentTimeMillis());
            device.put("token", token);
            synchronized (devices) {
                devices.put(device);
            }
        } catch (Exception ignored) {
            /* السجل مش حرج: التوكن هو اللي بيفتح */
        }
        // الكود بيتغيّر بعد أول ربط ناجح: كود اتقال ما يفضلش صالح لغيره.
        pairingCode = newCode();
        codeIssuedAt = System.currentTimeMillis();
        saveState();
        return "{\"ok\":true,\"token\":" + jsonString(token) + ",\"deviceId\":" + jsonString(deviceId)
            + ",\"role\":\"assistant_lawyer\"}";
    }

    /** التوكن اللي الجهاز بيبعته في الهيدر، أو نص فاضي. */
    private static String tokenOf(JSONObject headers) {
        String raw = headers.optString("authorization", "");
        if (raw == null) return "";
        String value = raw.trim();
        if (value.toLowerCase().startsWith("bearer ")) value = value.substring(7).trim();
        return value;
    }

    /** الجهاز المربوط صاحب التوكن، أو null لو التوكن مش معروف. */
    private static JSONObject deviceForToken(String token) {
        if (token == null || token.isEmpty()) return null;
        synchronized (devices) {
            for (int i = 0; i < devices.length(); i++) {
                JSONObject device = devices.optJSONObject(i);
                if (device == null) continue;
                if (token.equals(device.optString("token", ""))) return device;
            }
        }
        return null;
    }

    /**
     * استلام مستند من محامي مربوط. الملف بيتحفظ على التليفون نفسه، وحالته
     * بتبدأ «مستلم» — المكتب ما شافوش لسه. ده كل الفرق: الشغل بيقف هنا.
     */
    private static String upload(String token, String body) {
        JSONObject device = deviceForToken(token);
        if (device == null) {
            return "{\"ok\":false,\"error\":\"unauthorized\"}";
        }
        String fileName = "";
        String docType = "";
        String mimeType = "application/pdf";
        String data = "";
        try {
            JSONObject parsed = new JSONObject(body == null || body.isEmpty() ? "{}" : body);
            fileName = parsed.optString("fileName", "").trim();
            docType = parsed.optString("docType", "").trim();
            mimeType = parsed.optString("mimeType", mimeType);
            data = parsed.optString("dataBase64", "");
        } catch (Exception error) {
            return "{\"ok\":false,\"error\":\"bad_json\"}";
        }
        if (data.isEmpty()) return "{\"ok\":false,\"error\":\"empty_file\"}";
        if (fileName.isEmpty()) return "{\"ok\":false,\"error\":\"missing_name\"}";
        byte[] bytes;
        try {
            bytes = android.util.Base64.decode(data, android.util.Base64.DEFAULT);
        } catch (Exception error) {
            return "{\"ok\":false,\"error\":\"bad_base64\"}";
        }
        if (bytes.length == 0) return "{\"ok\":false,\"error\":\"empty_file\"}";
        if (bytes.length > 8 * 1024 * 1024) return "{\"ok\":false,\"error\":\"too_large\"}";
        String id = "up-" + newToken().substring(0, 12);
        try {
            if (appContext == null) return "{\"ok\":false,\"error\":\"no_store\"}";
            File dir = new File(appContext.getFilesDir(), UPLOADS_DIR);
            if (!dir.exists() && !dir.mkdirs()) return "{\"ok\":false,\"error\":\"no_store\"}";
            File target = new File(dir, id + ".pdf");
            FileOutputStream out = new FileOutputStream(target);
            out.write(bytes);
            out.close();
            JSONObject record = new JSONObject();
            record.put("id", id);
            record.put("fileName", fileName);
            record.put("docType", docType);
            record.put("mimeType", mimeType);
            record.put("bytes", bytes.length);
            record.put("receivedAt", System.currentTimeMillis());
            record.put("deviceId", device.optString("id", ""));
            record.put("deviceName", device.optString("name", ""));
            record.put("state", "received");
            synchronized (uploads) {
                uploads.put(record);
            }
            saveState();
            Log.i(TAG, "upload stored " + id + " " + bytes.length + " bytes from " + device.optString("id", ""));
            return "{\"ok\":true,\"id\":" + jsonString(id) + ",\"state\":\"received\",\"bytes\":" + bytes.length + "}";
        } catch (Exception error) {
            Log.w(TAG, "upload failed: " + error.getMessage());
            return "{\"ok\":false,\"error\":\"store_failed\"}";
        }
    }

    /** قائمة المستندات المستلمة على التليفون (للمدير العام). */
    static synchronized String uploadsJson(String token) {
        if (deviceForToken(token) == null) return "{\"ok\":false,\"error\":\"unauthorized\"}";
        return "{\"ok\":true,\"uploads\":" + uploads.toString() + "}";
    }

    /** نفس القائمة للواجهة عبر الجسر، من غير توكن. */
    static synchronized String uploadsStateJson() {
        return uploads.toString();
    }

    private static String newToken() {
        byte[] bytes = new byte[16];
        random.nextBytes(bytes);
        StringBuilder out = new StringBuilder();
        for (byte b : bytes) out.append(String.format("%02x", b));
        return out.toString();
    }

    /** حالة الشاشة: العنوان والكود والأجهزة المربوطة. بتوصل للواجهة عن طريق الجسر بس. */
    static synchronized String stateJson() {
        refreshCodeIfStale();
        return "{\"ok\":true,\"running\":" + (serverSocket != null && !serverSocket.isClosed())
            + ",\"port\":" + boundPort
            + ",\"address\":" + jsonString(address())
            + ",\"pairingCode\":" + jsonString(pairingCode)
            // وقت إصدار الكود لازم يوصل للواجهة: منه بيتحسب وقت انتهاء الـQR،
            // والـQR ما بيعيشش أطول من الكود المكتوب. من غيره الكارت ما يقدرش
            // يرسم كود صالح، وكان بيقول «لسه بيتجهّز» على طول.
            + ",\"codeIssuedAt\":" + codeIssuedAt
            + ",\"devices\":" + devices.toString()
            + ",\"uploads\":" + uploads.toString() + "}";
    }

    private static void saveState() {
        if (appContext == null) return;
        try {
            JSONObject state = new JSONObject();
            state.put("pairingCode", pairingCode);
            state.put("codeIssuedAt", codeIssuedAt);
            state.put("devices", devices);
            state.put("uploads", uploads);
            File file = new File(appContext.getFilesDir(), STATE_FILE);
            FileOutputStream out = new FileOutputStream(file);
            out.write(state.toString().getBytes(StandardCharsets.UTF_8));
            out.close();
        } catch (Exception error) {
            Log.w(TAG, "state save failed: " + error.getMessage());
        }
    }

    private static void loadState() {
        if (appContext == null) return;
        File file = new File(appContext.getFilesDir(), STATE_FILE);
        if (!file.exists()) return;
        try {
            FileInputStream in = new FileInputStream(file);
            byte[] buffer = new byte[(int) file.length()];
            int read = in.read(buffer);
            in.close();
            if (read <= 0) return;
            JSONObject state = new JSONObject(new String(buffer, 0, read, StandardCharsets.UTF_8));
            pairingCode = state.optString("pairingCode", "");
            codeIssuedAt = state.optLong("codeIssuedAt", 0L);
            JSONArray stored = state.optJSONArray("devices");
            if (stored != null) {
                synchronized (devices) {
                    for (int i = 0; i < stored.length(); i++) devices.put(stored.optJSONObject(i));
                }
            }
            JSONArray storedUploads = state.optJSONArray("uploads");
            if (storedUploads != null) {
                synchronized (uploads) {
                    for (int i = 0; i < storedUploads.length(); i++) uploads.put(storedUploads.optJSONObject(i));
                }
            }
        } catch (Exception error) {
            Log.w(TAG, "state load failed: " + error.getMessage());
        }
    }

    static synchronized String statusJson() {
        boolean running = serverSocket != null && !serverSocket.isClosed();
        return "{\"ok\":" + running
            + ",\"running\":" + running
            + ",\"port\":" + boundPort
            + ",\"error\":" + jsonString(lastError) + "}";
    }

    private static void acceptLoop(ServerSocket serving) {
        while (!serving.isClosed()) {
            Socket client = null;
            try {
                client = serving.accept();
            } catch (Exception error) {
                if (!serving.isClosed()) Log.w(TAG, "accept failed: " + error.getMessage());
                continue;
            }
            final Socket socket = client;
            ExecutorService workers = pool;
            if (workers == null) {
                closeQuietly(socket);
                continue;
            }
            try {
                workers.submit(new Runnable() {
                    @Override
                    public void run() {
                        handle(socket);
                    }
                });
            } catch (Exception rejected) {
                closeQuietly(socket);
            }
        }
    }

    private static void handle(Socket socket) {
        try {
            socket.setSoTimeout(8000);
            // القراءة بايت بايت للهيدرز، والجسم بعدد البايتات اللي الهيدر قاله.
            // القراءة بالحروف كانت بتعلّق على أي جسم فيه عربي: الطول بالبايتات
            // أكبر من عدد الحروف، فالسيرفر يستنى حروف مش موجودة والقارئ يعلّق
            // لحد المهلة والمحامي ما ياخدش رد خالص.
            java.io.InputStream raw = new java.io.BufferedInputStream(socket.getInputStream());
            String requestLine = readLine(raw);
            if (requestLine == null) {
                closeQuietly(socket);
                return;
            }
            String[] parts = requestLine.split(" ");
            String method = parts.length > 0 ? parts[0] : "";
            String path = parts.length > 1 ? parts[1] : "/";
            int query = path.indexOf('?');
            if (query >= 0) path = path.substring(0, query);

            int contentLength = 0;
            String line;
            int guard = 0;
            JSONObject headers = new JSONObject();
            while ((line = readLine(raw)) != null && !line.isEmpty() && guard++ < MAX_HEADER_LINES) {
                int colon = line.indexOf(':');
                if (colon <= 0) continue;
                String name = line.substring(0, colon).trim().toLowerCase();
                String value = line.substring(colon + 1).trim();
                try {
                    headers.put(name, value);
                } catch (Exception ignored) {
                    /* هيدر غريب ما يوقفش الطلب */
                }
                if ("content-length".equals(name)) {
                    try {
                        contentLength = Integer.parseInt(value);
                    } catch (NumberFormatException ignored) {
                        contentLength = 0;
                    }
                }
            }
            if (contentLength > MAX_BODY_BYTES) contentLength = MAX_BODY_BYTES;
            String body = "";
            if (contentLength > 0) {
                byte[] buffer = new byte[contentLength];
                int read = 0;
                while (read < contentLength) {
                    int chunk = raw.read(buffer, read, contentLength - read);
                    if (chunk < 0) break;
                    read += chunk;
                }
                body = new String(buffer, 0, read, StandardCharsets.UTF_8);
            }

            Log.i(TAG, method + " " + path);
            if ("OPTIONS".equals(method)) {
                respond(socket, 204, "");
                return;
            }
            if ("GET".equals(method) && "/api/relay/health".equals(path)) {
                respond(socket, 200, "{\"ok\":true,\"server\":\"legalai-relay\",\"role\":\"office_host\""
                    + ",\"port\":" + boundPort
                    + ",\"device\":\"gm-phone\"}");
                return;
            }
            if ("POST".equals(method) && "/api/relay/pair".equals(path)) {
                respond(socket, 200, pair(body));
                return;
            }
            if ("POST".equals(method) && "/api/relay/upload".equals(path)) {
                respond(socket, 200, upload(tokenOf(headers), body));
                return;
            }
            if ("GET".equals(method) && "/api/relay/uploads".equals(path)) {
                respond(socket, 200, uploadsJson(tokenOf(headers)));
                return;
            }
            if ("GET".equals(method) && "/api/relay/ping".equals(path)) {
                respond(socket, 200, "{\"ok\":true,\"pong\":true}");
                return;
            }
            respond(socket, 404, "{\"ok\":false,\"error\":\"not_found\",\"path\":" + jsonString(path) + "}");
        } catch (Exception error) {
            Log.w(TAG, "request failed: " + error.getMessage());
            closeQuietly(socket);
        }
    }

    /** سطر واحد من البايتات لحد CRLF، بـISO-8859-1 (الهيدرز إنجليزي دايمًا). */
    private static String readLine(java.io.InputStream in) {
        try {
            java.io.ByteArrayOutputStream out = new java.io.ByteArrayOutputStream();
            int value;
            while ((value = in.read()) != -1) {
                if (value == '\n') break;
                if (value != '\r') out.write(value);
                if (out.size() > 8192) break;
            }
            if (value == -1 && out.size() == 0) return null;
            return new String(out.toByteArray(), StandardCharsets.ISO_8859_1);
        } catch (Exception error) {
            return null;
        }
    }

    private static void respond(Socket socket, int status, String body) {
        try {
            byte[] bytes = body.getBytes(StandardCharsets.UTF_8);
            String head = "HTTP/1.1 " + status + " " + reason(status) + "\r\n"
                + "Content-Type: application/json; charset=utf-8\r\n"
                + "Content-Length: " + bytes.length + "\r\n"
                + "Access-Control-Allow-Origin: *\r\n"
                + "Access-Control-Allow-Headers: *\r\n"
                + "Access-Control-Allow-Methods: GET,POST,OPTIONS\r\n"
                + "Connection: close\r\n\r\n";
            OutputStream out = socket.getOutputStream();
            out.write(head.getBytes(StandardCharsets.UTF_8));
            out.write(bytes);
            out.flush();
        } catch (Exception error) {
            Log.w(TAG, "respond failed: " + error.getMessage());
        } finally {
            closeQuietly(socket);
        }
    }

    private static String reason(int status) {
        if (status == 200) return "OK";
        if (status == 204) return "No Content";
        if (status == 400) return "Bad Request";
        if (status == 404) return "Not Found";
        return "OK";
    }

    private static String jsonString(String value) {
        if (value == null) return "null";
        StringBuilder out = new StringBuilder("\"");
        for (int i = 0; i < value.length(); i++) {
            char c = value.charAt(i);
            if (c == '"' || c == '\\') out.append('\\').append(c);
            else if (c == '\n') out.append("\\n");
            else if (c == '\r') out.append("\\r");
            else if (c < 0x20) out.append(' ');
            else out.append(c);
        }
        return out.append('"').toString();
    }

    private static void closeQuietly(Socket socket) {
        try {
            if (socket != null) socket.close();
        } catch (Exception ignored) {
            /* مفيش حاجة تتعمل */
        }
    }
}
