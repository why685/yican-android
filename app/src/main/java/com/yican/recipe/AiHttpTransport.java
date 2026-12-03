package com.yican.recipe;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.URI;
import java.net.SocketTimeoutException;
import java.nio.charset.StandardCharsets;
import javax.net.ssl.HttpsURLConnection;

final class AiHttpTransport implements AiOpenAiProvider.Transport {
    @Override public AiOpenAiProvider.Reply post(URI endpoint, String key, byte[] body, AiProvider.Cancellation cancellation) throws Exception {
        if (!"https".equalsIgnoreCase(endpoint.getScheme())) throw new IllegalArgumentException("HTTPS required");
        HttpsURLConnection connection = (HttpsURLConnection) endpoint.toURL().openConnection();
        cancellation.attach(connection::disconnect);
        try {
            if (cancellation.isCancelled()) throw new java.io.InterruptedIOException();
            connection.setInstanceFollowRedirects(false);
            connection.setConnectTimeout(AiPolicy.CONNECT_TIMEOUT_MS);
            connection.setReadTimeout(AiPolicy.READ_TIMEOUT_MS);
            connection.setRequestMethod("POST");
            connection.setRequestProperty("Authorization", "Bearer " + key);
            connection.setRequestProperty("Content-Type", "application/json; charset=utf-8");
            connection.setRequestProperty("Accept", "application/json");
            connection.setDoOutput(true);
            connection.setFixedLengthStreamingMode(body.length);
            try (OutputStream output = connection.getOutputStream()) { output.write(body); }
            int code = connection.getResponseCode();
            // Never read or display arbitrary error bodies, and never forward credentials through redirects.
            if (code < 200 || code >= 300) return new AiOpenAiProvider.Reply(code, "");
            if (connection.getContentLengthLong() > AiPolicy.MAX_RESPONSE_BYTES) throw new IllegalArgumentException("Response too large");
            long deadline = System.nanoTime() + AiPolicy.TASK_TIMEOUT_SECONDS * 1_000_000_000L;
            try (InputStream input = connection.getInputStream(); ByteArrayOutputStream output = new ByteArrayOutputStream()) {
                byte[] buffer = new byte[4096]; int count;
                while ((count = input.read(buffer)) != -1) {
                    if (cancellation.isCancelled()) throw new java.io.InterruptedIOException();
                    if (System.nanoTime() > deadline) throw new SocketTimeoutException();
                    if (output.size() + count > AiPolicy.MAX_RESPONSE_BYTES) throw new IllegalArgumentException("Response too large");
                    output.write(buffer, 0, count);
                }
                return new AiOpenAiProvider.Reply(code, output.toString(StandardCharsets.UTF_8.name()));
            }
        } finally { cancellation.attach(null); connection.disconnect(); }
    }
}
