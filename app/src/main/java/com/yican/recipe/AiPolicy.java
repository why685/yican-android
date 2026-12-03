package com.yican.recipe;

import java.net.URI;

/** Request validation shared by the settings screen and providers. No Android or network dependency. */
final class AiPolicy {
    static final String DEFAULT_BASE_URL = "https://api.deepseek.com";
    static final int MAX_SOURCE_CHARS = 30000;
    static final int MAX_RESPONSE_BYTES = 1024 * 1024;
    static final int CONNECT_TIMEOUT_MS = 10000;
    static final int READ_TIMEOUT_MS = 20000;
    static final int TASK_TIMEOUT_SECONDS = 60;

    static final class Config {
        final boolean enabled;
        final String baseUrl;
        final String model;
        final String key;

        Config(boolean enabled, String baseUrl, String model, String key) {
            this.enabled = enabled;
            this.baseUrl = baseUrl == null ? DEFAULT_BASE_URL : baseUrl.trim();
            this.model = model == null ? "" : model.trim();
            this.key = key == null ? "" : key.trim();
        }

        static Config empty() { return new Config(false, DEFAULT_BASE_URL, "", ""); }
    }

    static URI endpoint(String baseUrl) {
        try {
            String value = baseUrl == null ? "" : baseUrl.trim();
            if (value.length() > 1000 || hasControl(value)) throw new IllegalArgumentException();
            URI uri = new URI(value);
            if (!"https".equalsIgnoreCase(uri.getScheme()) || uri.getHost() == null
                    || uri.getRawUserInfo() != null || uri.getRawQuery() != null || uri.getRawFragment() != null
                    || uri.getPort() == 0 || uri.getPort() > 65535) throw new IllegalArgumentException();
            String path = uri.getPath() == null ? "" : uri.getPath();
            if (hasControl(path) || path.contains("..") || path.contains("\\") || path.contains("%") || path.contains("//")) throw new IllegalArgumentException();
            while (value.endsWith("/")) value = value.substring(0, value.length() - 1);
            if (value.endsWith("/chat/completions")) throw new IllegalArgumentException();
            return new URI(value + "/chat/completions");
        } catch (Exception error) {
            throw new IllegalArgumentException("请输入不含密钥、参数或片段的HTTPS基础地址，不要填写完整的chat/completions路径");
        }
    }

    static void validateForSave(Config config) {
        endpoint(config.baseUrl);
        if (config.model.length() > 128 || hasControl(config.model)) throw new IllegalArgumentException("模型名称无效或过长");
        if (config.key.length() > 4096 || hasControl(config.key) || config.key.matches(".*\\s+.*")) throw new IllegalArgumentException("API Key不能包含空白字符或换行");
        if (config.enabled && (config.model.isEmpty() || config.key.isEmpty())) throw new IllegalArgumentException("启用前请填写模型名称和API Key");
    }

    static String requestBlockReason(Config config) {
        if (!config.enabled) return "disabled";
        if (config.model.isEmpty() || config.key.isEmpty()) return "not_configured";
        try { validateForSave(config); return null; }
        catch (IllegalArgumentException error) { return "invalid_configuration"; }
    }

    static void validateSource(String sourceText, String sourceUrl) {
        String text = sourceText == null ? "" : sourceText.trim();
        if (text.length() > MAX_SOURCE_CHARS) throw new IllegalArgumentException("资料不能超过30000字");
        String substantive = text.replaceAll("https?://\\S+", "").replaceAll("\\s+", "");
        if (substantive.length() < 20) throw new IllegalArgumentException("请补充至少20字探店字幕或文案；一个视频链接不能代替完整资料");
        if (sourceUrl != null && !sourceUrl.trim().isEmpty()) {
            try {
                URI uri = new URI(sourceUrl.trim());
                String host = uri.getHost();
                if (sourceUrl.length() > 1000 || !"https".equalsIgnoreCase(uri.getScheme()) || uri.getUserInfo() != null
                        || host == null || !(host.equals("bilibili.com") || host.endsWith(".bilibili.com") || host.equals("b23.tv"))) throw new IllegalArgumentException();
            } catch (Exception error) { throw new IllegalArgumentException("首版仅支持B站来源的HTTPS链接，也可留空后手动补充"); }
        }
    }

    private static boolean hasControl(String text) {
        for (int i = 0; i < text.length(); i++) if (text.charAt(i) < 32 || text.charAt(i) == 127) return true;
        return false;
    }
}
