package com.yican.recipe;

import static org.junit.Assert.*;
import org.junit.Test;

public class AiPolicyTest {
    @Test public void acceptsRootAndV1BasesWithoutDuplicatingPath() {
        assertEquals("https://api.deepseek.com/chat/completions", AiPolicy.endpoint("https://api.deepseek.com/").toString());
        assertEquals("https://example.com/v1/chat/completions", AiPolicy.endpoint("https://example.com/v1/").toString());
    }

    @Test public void rejectsNonHttpsEmbeddedCredentialsQueriesAndUnsafePaths() {
        for (String value : new String[]{"http://api.deepseek.com", "file:///private", "https://user:key@example.com", "https://example.com?key=secret", "https://example.com#frag", "https://example.com/../v1", "https://example.com/%2e%2e/v1", "https://example.com/%0d%0a/v1", "https://example.com/chat/completions", "https://example.com:0"}) {
            assertThrows(value, IllegalArgumentException.class, () -> AiPolicy.endpoint(value));
        }
    }

    @Test public void disabledAndIncompleteConfigurationsBlockRequests() {
        assertEquals("disabled", AiPolicy.requestBlockReason(AiPolicy.Config.empty()));
        assertEquals("not_configured", AiPolicy.requestBlockReason(new AiPolicy.Config(true, AiPolicy.DEFAULT_BASE_URL, "", "test-key")));
        assertEquals("not_configured", AiPolicy.requestBlockReason(new AiPolicy.Config(true, AiPolicy.DEFAULT_BASE_URL, "example-model", "")));
        assertNull(AiPolicy.requestBlockReason(new AiPolicy.Config(true, AiPolicy.DEFAULT_BASE_URL, "example-model", "test-key")));
    }

    @Test public void refusesHeaderInjectionAndUnboundedInput() {
        assertThrows(IllegalArgumentException.class, () -> AiPolicy.validateForSave(new AiPolicy.Config(true, AiPolicy.DEFAULT_BASE_URL, "model", "key\r\nAuthorization: other")));
        assertThrows(IllegalArgumentException.class, () -> AiPolicy.validateForSave(new AiPolicy.Config(true, AiPolicy.DEFAULT_BASE_URL, "a".repeat(129), "key")));
        assertThrows(IllegalArgumentException.class, () -> AiPolicy.validateForSave(new AiPolicy.Config(true, AiPolicy.DEFAULT_BASE_URL, "model", "a".repeat(4097))));
        assertThrows(IllegalArgumentException.class, () -> AiPolicy.validateSource("字".repeat(30001), ""));
    }

    @Test public void linkAloneIsNotVideoEvidence() {
        assertThrows(IllegalArgumentException.class, () -> AiPolicy.validateSource("https://www.bilibili.com/video/BV1Uthv6fEKw/", ""));
        assertThrows(IllegalArgumentException.class, () -> AiPolicy.validateSource("https://b23.tv/abcdefghijklmnopqrstuvwxyzabcdef", ""));
        String text = "这次隋坡在北京探店，店名为测试饭店，他认为招牌菜值得推荐。";
        AiPolicy.validateSource(text, "https://www.bilibili.com/video/BV1Uthv6fEKw/");
        AiPolicy.validateSource(text, "https://b23.tv/example");
        assertThrows(IllegalArgumentException.class, () -> AiPolicy.validateSource(text, "https://example.com/video"));
        assertThrows(IllegalArgumentException.class, () -> AiPolicy.validateSource(text, "https://bilibili.com.evil.example/video"));
    }
}
