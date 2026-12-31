package com.legalai.lawyerpro.main;

import android.util.Log;

import java.io.BufferedReader;
import java.io.InputStreamReader;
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

    private static ServerSocket serverSocket;
    private static ExecutorService pool;
    private static Thread acceptThread;
    private static int boundPort = 0;
    private static String lastError = "";

    private RelayServer() {
    }

    /** تشغيل الخادم. بيرجع JSON الحالة، ولو المنفذ مشغول بيقول السبب مش بيسكت. */
    static synchronized String start(int port) {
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
            BufferedReader reader = new BufferedReader(
                new InputStreamReader(socket.getInputStream(), StandardCharsets.UTF_8));
            String requestLine = reader.readLine();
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
            while ((line = reader.readLine()) != null && !line.isEmpty() && guard++ < MAX_HEADER_LINES) {
                int colon = line.indexOf(':');
                if (colon <= 0) continue;
                String name = line.substring(0, colon).trim().toLowerCase();
                if ("content-length".equals(name)) {
                    try {
                        contentLength = Integer.parseInt(line.substring(colon + 1).trim());
                    } catch (NumberFormatException ignored) {
                        contentLength = 0;
                    }
                }
            }
            if (contentLength > MAX_BODY_BYTES) contentLength = MAX_BODY_BYTES;
            if (contentLength > 0) {
                char[] body = new char[contentLength];
                int read = 0;
                while (read < contentLength) {
                    int chunk = reader.read(body, read, contentLength - read);
                    if (chunk < 0) break;
                    read += chunk;
                }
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
