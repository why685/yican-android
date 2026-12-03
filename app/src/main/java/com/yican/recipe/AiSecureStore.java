package com.yican.recipe;

import android.content.Context;
import android.content.SharedPreferences;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;

import org.json.JSONObject;

import java.nio.charset.StandardCharsets;
import java.security.KeyStore;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;

/** Entire configuration is encrypted; no plaintext key accessor is exposed to JavaScript. */
final class AiSecureStore {
    static final String PREFS = "yican_ai_private_v1";
    private static final String ALIAS = "yican_ai_config_aes_v1";
    private final SharedPreferences preferences;

    AiSecureStore(Context context) { preferences = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE); }

    AiPolicy.Config load() throws Exception {
        String encrypted = preferences.getString("ciphertext", "");
        if (encrypted == null || encrypted.isEmpty()) return AiPolicy.Config.empty();
        String iv = preferences.getString("iv", "");
        Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
        cipher.init(Cipher.DECRYPT_MODE, key(false), new GCMParameterSpec(128, Base64.decode(iv, Base64.NO_WRAP)));
        JSONObject json = new JSONObject(new String(cipher.doFinal(Base64.decode(encrypted, Base64.NO_WRAP)), StandardCharsets.UTF_8));
        AiPolicy.Config config = new AiPolicy.Config(json.optBoolean("enabled", false), json.optString("baseUrl", AiPolicy.DEFAULT_BASE_URL), json.optString("model", ""), json.optString("key", ""));
        AiPolicy.validateForSave(config);
        return config;
    }

    void save(AiPolicy.Config config) throws Exception {
        AiPolicy.validateForSave(config);
        JSONObject json = new JSONObject().put("enabled", config.enabled).put("baseUrl", config.baseUrl).put("model", config.model).put("key", config.key);
        Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
        cipher.init(Cipher.ENCRYPT_MODE, key(true));
        byte[] ciphertext = cipher.doFinal(json.toString().getBytes(StandardCharsets.UTF_8));
        if (!preferences.edit().clear().putString("ciphertext", Base64.encodeToString(ciphertext, Base64.NO_WRAP))
                .putString("iv", Base64.encodeToString(cipher.getIV(), Base64.NO_WRAP)).commit()) throw new IllegalStateException("Configuration write failed");
    }

    private SecretKey key(boolean create) throws Exception {
        KeyStore store = KeyStore.getInstance("AndroidKeyStore");
        store.load(null);
        if (store.containsAlias(ALIAS)) return (SecretKey) store.getKey(ALIAS, null);
        if (!create) throw new IllegalStateException("Key unavailable after restore");
        KeyGenerator generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore");
        generator.init(new KeyGenParameterSpec.Builder(ALIAS, KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).build());
        return generator.generateKey();
    }
}
