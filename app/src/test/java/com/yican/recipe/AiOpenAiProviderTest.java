package com.yican.recipe;

import static org.junit.Assert.*;
import org.json.JSONObject;
import org.json.JSONArray;
import org.junit.Test;
import java.net.SocketTimeoutException;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.atomic.AtomicInteger;

public class AiOpenAiProviderTest {
    private static final String SOURCE = "隋坡来到北京测试饭店的东街店，这家店的清蒸鱼值得推荐，人均大约八十元。";
    private static final String URL = "https://www.bilibili.com/video/BV1Uthv6fEKw/";
    private AiPolicy.Config config() { return new AiPolicy.Config(true, "https://api.deepseek.com", "test-model", "mock-private-key"); }
    private String validContent() throws Exception {
        return new JSONObject().put("restaurants", new JSONArray().put(new JSONObject().put("name", "测试饭店")
                .put("city", "北京").put("sentiment", "recommended").put("price", 80)
                .put("latitude", 39).put("longitude", 116).put("addressVerified", true)
                .put("evidence", new JSONArray().put("这家店的清蒸鱼值得推荐")))).toString();
    }
    private String envelope(String content) throws Exception {
        return new JSONObject().put("choices", new JSONArray().put(new JSONObject().put("finish_reason", "stop")
                .put("message", new JSONObject().put("content", content)))).toString();
    }
    private AiProvider.AiResult response(int code, String body) {
        return new AiOpenAiProvider((endpoint, key, request, token) -> new AiOpenAiProvider.Reply(code, body))
                .summarize(config(), SOURCE, URL, new AiProvider.Cancellation());
    }

    @Test public void disabledUnconfiguredOrUrlOnlyInputsNeverReachTransport() {
        AtomicInteger calls = new AtomicInteger();
        AiOpenAiProvider provider = new AiOpenAiProvider((endpoint, key, request, token) -> { calls.incrementAndGet();return new AiOpenAiProvider.Reply(200, "{}"); });
        assertEquals("disabled", provider.summarize(AiPolicy.Config.empty(), SOURCE, URL, new AiProvider.Cancellation()).status);
        assertEquals("disabled", provider.testConnection(AiPolicy.Config.empty(), new AiProvider.Cancellation()).status);
        assertEquals("not_configured", provider.summarize(new AiPolicy.Config(true, AiPolicy.DEFAULT_BASE_URL, "test", ""), SOURCE, URL, new AiProvider.Cancellation()).status);
        assertEquals("invalid_input", provider.summarize(config(), URL, URL, new AiProvider.Cancellation()).status);
        assertEquals(0, calls.get());
    }

    @Test public void sendsOneExplicitModelRequestAndReturnsUnverifiedDraftWithoutCoordinates() throws Exception {
        AtomicInteger calls = new AtomicInteger();
        AiOpenAiProvider provider = new AiOpenAiProvider((endpoint, key, bytes, token) -> {
            calls.incrementAndGet();assertEquals("https://api.deepseek.com/chat/completions", endpoint.toString());
            assertEquals("mock-private-key", key);
            JSONObject request = new JSONObject(new String(bytes, StandardCharsets.UTF_8));
            assertEquals("test-model", request.getString("model"));assertFalse(request.getBoolean("stream"));
            assertTrue(request.getJSONArray("messages").getJSONObject(1).getString("content").contains(SOURCE));
            assertFalse(request.toString().contains("mock-private-key"));
            return new AiOpenAiProvider.Reply(200, envelope(validContent()));
        });
        AiProvider.AiResult result = provider.summarize(config(), SOURCE, URL, new AiProvider.Cancellation());
        assertEquals("success", result.status);assertEquals(1, calls.get());
        JSONObject restaurant = result.draft.getJSONArray("restaurants").getJSONObject(0);
        assertFalse(restaurant.getBoolean("addressVerified"));assertFalse(restaurant.has("latitude"));assertFalse(restaurant.has("longitude"));
        assertEquals("needs_confirmation", result.draft.getString("reviewStatus"));assertEquals(URL, result.draft.getString("sourceUrl"));
        assertEquals("", restaurant.getString("address"));
    }

    @Test public void mapsAuthenticationBalanceRateLimitAndServiceFailuresWithoutLeakingResponse() {
        for (int code : new int[]{401, 402, 429, 500, 400, 302}) {
            String expected = code == 401 ? "unauthorized" : code == 402 ? "quota_exhausted" : code == 429 ? "rate_limited" : code == 500 ? "server_error" : code == 302 ? "redirect_blocked" : "request_rejected";
            AiProvider.AiResult result = response(code, "mock-private-key secret-source-content");
            assertEquals(expected, result.status);assertFalse(result.message.contains("mock-private-key"));assertNull(result.draft);
        }
    }

    @Test public void cancellationDisconnectsAndPreventsRetryOrSuccessfulDelivery() {
        AiProvider.Cancellation cancellation = new AiProvider.Cancellation();AtomicInteger disconnected = new AtomicInteger();
        cancellation.attach(disconnected::incrementAndGet);cancellation.cancel();cancellation.cancel();
        assertEquals(1, disconnected.get());
        AtomicInteger calls = new AtomicInteger();
        AiOpenAiProvider provider = new AiOpenAiProvider((uri, key, body, token) -> { calls.incrementAndGet();return new AiOpenAiProvider.Reply(200, "{}"); });
        assertEquals("cancelled", provider.summarize(config(), SOURCE, URL, cancellation).status);assertEquals(0, calls.get());
        AiProvider.Cancellation late = new AiProvider.Cancellation();
        AiOpenAiProvider lateProvider = new AiOpenAiProvider((uri, key, body, token) -> { token.cancel();return new AiOpenAiProvider.Reply(200, envelope(validContent())); });
        assertEquals("cancelled", lateProvider.summarize(config(), SOURCE, URL, late).status);
    }

    @Test public void timeoutAndNetworkErrorsDoNotExposeExceptionOrRetry() {
        AtomicInteger calls = new AtomicInteger();
        AiOpenAiProvider provider = new AiOpenAiProvider((uri, key, body, token) -> { calls.incrementAndGet();throw new SocketTimeoutException("mock-private-key"); });
        AiProvider.AiResult result = provider.summarize(config(), SOURCE, URL, new AiProvider.Cancellation());
        assertEquals("timeout", result.status);assertEquals(1, calls.get());assertFalse(result.message.contains("mock-private-key"));
        AiProvider.Cancellation timeout = new AiProvider.Cancellation();timeout.cancel(true);
        assertEquals("timeout", provider.summarize(config(), SOURCE, URL, timeout).status);
    }

    @Test public void rejectsNonJsonMissingFieldsAndUnverifiableEvidence() throws Exception {
        assertEquals("invalid_response", response(200, "not-json").status);
        assertEquals("invalid_response", response(200, envelope("{} ")).status);
        assertEquals("invalid_response", response(200, envelope("{\"restaurants\":[]}")).status);
        JSONObject wrong = new JSONObject(validContent());
        wrong.getJSONArray("restaurants").getJSONObject(0).put("evidence", new JSONArray().put("这是模型虚构的原文"));
        assertEquals("invalid_response", response(200, envelope(wrong.toString())).status);
        JSONObject truncated = new JSONObject(envelope(validContent()));truncated.getJSONArray("choices").getJSONObject(0).put("finish_reason", "length");
        assertEquals("invalid_response", response(200, truncated.toString()).status);
    }

    @Test public void missingOptionalFieldsStayUnknownAndBadPriceIsNotInvented() throws Exception {
        JSONObject raw = new JSONObject(validContent());JSONObject item = raw.getJSONArray("restaurants").getJSONObject(0);
        item.remove("city");item.put("price", "大约80");item.put("sentiment", "五星好评");
        AiProvider.AiResult result = response(200, envelope(raw.toString()));
        assertEquals("success", result.status);JSONObject cleaned = result.draft.getJSONArray("restaurants").getJSONObject(0);
        assertTrue(cleaned.isNull("price"));assertEquals("unknown", cleaned.getString("sentiment"));assertEquals("", cleaned.getString("city"));
    }

    @Test public void testConnectionHasNoRestaurantDraftOrSourceContent() throws Exception {
        AiOpenAiProvider provider = new AiOpenAiProvider((uri, key, bytes, token) -> {
            assertFalse(new String(bytes, StandardCharsets.UTF_8).contains(SOURCE));return new AiOpenAiProvider.Reply(200, envelope("连接成功"));
        });
        AiProvider.AiResult result = provider.testConnection(config(), new AiProvider.Cancellation());assertEquals("success", result.status);assertNull(result.draft);
    }

    @Test public void modelTextRemainsDataAndCannotInjectVerifiedCoordinatesOrArbitraryFields() throws Exception {
        String hostile = "<img src=x onerror=alert(1)>";
        JSONObject item = new JSONObject().put("name", hostile).put("addressVerified", true).put("latitude", 40).put("longitude", 110)
                .put("__proto__", new JSONObject().put("isAdmin", true)).put("evidence", new JSONArray().put(hostile));
        JSONObject result = AiOpenAiProvider.parseDraft(new JSONObject().put("restaurants", new JSONArray().put(item)).toString(), "原资料中的店名为" + hostile, "");
        JSONObject clean = result.getJSONArray("restaurants").getJSONObject(0);
        assertEquals(hostile, clean.getString("name"));
        assertFalse(clean.has("__proto__"));assertFalse(clean.has("latitude"));assertFalse(clean.getBoolean("addressVerified"));
        assertEquals("needs_confirmation", result.getString("reviewStatus"));
    }

    @Test public void truncationDoesNotLeaveHalfAnEmojiAtTextBoundary() throws Exception {
        String name = "店".repeat(119) + "🍜" + "超出部分";
        JSONObject item = new JSONObject().put("name", name).put("evidence", new JSONArray().put("原文明确的探店评价"));
        JSONObject result = AiOpenAiProvider.parseDraft(new JSONObject().put("restaurants", new JSONArray().put(item)).toString(), "原文明确的探店评价", "");
        String cleaned = result.getJSONArray("restaurants").getJSONObject(0).getString("name");
        assertEquals(120, cleaned.codePointCount(0, cleaned.length()));assertTrue(cleaned.endsWith("🍜"));
    }
}
