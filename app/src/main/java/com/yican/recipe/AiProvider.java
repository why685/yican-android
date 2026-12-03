package com.yican.recipe;

import org.json.JSONObject;

import java.util.concurrent.atomic.AtomicBoolean;

interface AiProvider {
    AiResult summarize(AiPolicy.Config config, String text, String sourceUrl, Cancellation cancellation);
    AiResult testConnection(AiPolicy.Config config, Cancellation cancellation);

    final class Cancellation {
        private final AtomicBoolean cancelled = new AtomicBoolean(false);
        private volatile Runnable action;
        private volatile boolean timedOut;

        void cancel() { cancel(false); }
        synchronized void cancel(boolean timeout) {
            if (cancelled.get()) return;
            timedOut = timeout;
            cancelled.set(true);
            Runnable callback = action;
            if (callback != null) callback.run();
        }
        synchronized void attach(Runnable callback) {
            action = callback;
            if (cancelled.get() && callback != null) callback.run();
        }
        boolean isCancelled() { return cancelled.get(); }
        AiResult result() { return AiResult.error(timedOut ? "timeout" : "cancelled"); }
    }

    final class AiResult {
        final String status;
        final String message;
        final JSONObject draft;

        AiResult(String status, String message, JSONObject draft) {
            this.status = status; this.message = message; this.draft = draft;
        }

        static AiResult error(String status) {
            String message;
            switch (status) {
                case "disabled": message = "AI尚未启用，可先手动整理"; break;
                case "not_configured": message = "请在我的→AI设置填写模型名称及API Key"; break;
                case "invalid_configuration": message = "AI配置无效，请检查HTTPS地址、模型名称及Key"; break;
                case "unauthorized": message = "API Key无效或已失效，请在AI设置中检查"; break;
                case "quota_exhausted": message = "API余额或额度不足，已停止请求；草稿仍保留"; break;
                case "rate_limited": message = "接口请求过于频繁，请稍后手动重试"; break;
                case "timeout": message = "AI请求超时，未自动重试；原资料仍保留"; break;
                case "cancelled": message = "已取消AI请求，原资料仍保留"; break;
                case "invalid_response": message = "AI结果无法解析或缺少有效原文依据，请补充资料或手动整理"; break;
                case "redirect_blocked": message = "接口发生重定向，已阻止发送凭证；请检查基础地址"; break;
                case "server_error": message = "模型服务暂不可用，请稍后手动重试"; break;
                case "invalid_input": message = "请补充探店字幕或文案；资料不超过30000字，首版仅支持B站来源"; break;
                case "request_rejected": message = "接口拒绝请求，请检查模型和接口兼容性"; break;
                default: message = "无法连接AI接口，请检查网络及HTTPS地址";
            }
            return new AiResult(status, message, null);
        }
    }
}
