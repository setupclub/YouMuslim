package com.youmuslim.app;

import android.hardware.GeomagneticField;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.util.Locale;
import java.util.concurrent.ConcurrentHashMap;

/** Text-to-speech and magnetic declination for the You Muslim web app. */
@CapacitorPlugin(name = "YmNative")
public class YmNativePlugin extends Plugin {

    private TextToSpeech tts;
    private boolean ready = false;
    private int counter = 0;
    /* the request waiting for the speech engine to start; the newest one wins */
    private Runnable pendingTask;
    private PluginCall pendingCall;
    private final ConcurrentHashMap<String, PluginCall> calls = new ConcurrentHashMap<>();

    private void startEngine() {
        tts = new TextToSpeech(getContext(), status -> {
            synchronized (YmNativePlugin.this) {
                if (status != TextToSpeech.SUCCESS) {
                    if (pendingCall != null) pendingCall.reject("synthesis-unavailable");
                    pendingCall = null;
                    pendingTask = null;
                    tts = null;
                    return;
                }
                tts.setOnUtteranceProgressListener(new UtteranceProgressListener() {
                    @Override
                    public void onStart(String id) {}

                    @Override
                    public void onDone(String id) {
                        PluginCall done = calls.remove(id);
                        if (done != null) done.resolve();
                    }

                    @Override
                    @SuppressWarnings("deprecation")
                    public void onError(String id) {
                        PluginCall failed = calls.remove(id);
                        if (failed != null) failed.reject("synthesis-failed");
                    }
                });
                ready = true;
                if (pendingTask != null) pendingTask.run();
                pendingCall = null;
                pendingTask = null;
            }
        });
    }

    @PluginMethod
    public synchronized void speak(PluginCall call) {
        final String text = call.getString("text", "");
        final String lang = call.getString("lang", "en-US");
        final float rate = call.getFloat("rate", 1f);
        Runnable task = () -> {
            int available = tts.setLanguage(Locale.forLanguageTag(lang));
            if (available == TextToSpeech.LANG_MISSING_DATA || available == TextToSpeech.LANG_NOT_SUPPORTED) {
                call.reject("language-unavailable");
                return;
            }
            tts.setSpeechRate(rate);
            String id = "ym" + (++counter);
            calls.put(id, call);
            if (tts.speak(text, TextToSpeech.QUEUE_FLUSH, null, id) != TextToSpeech.SUCCESS) {
                calls.remove(id);
                call.reject("synthesis-failed");
            }
        };
        if (ready) {
            task.run();
            return;
        }
        if (pendingCall != null) pendingCall.resolve();
        pendingCall = call;
        pendingTask = task;
        if (tts == null) startEngine();
    }

    @PluginMethod
    public synchronized void stop(PluginCall call) {
        if (pendingCall != null) pendingCall.resolve();
        pendingCall = null;
        pendingTask = null;
        if (ready) tts.stop();
        for (PluginCall waiting : calls.values()) waiting.resolve();
        calls.clear();
        call.resolve();
    }

    @PluginMethod
    public void getDeclination(PluginCall call) {
        Double latitude = call.getDouble("latitude");
        Double longitude = call.getDouble("longitude");
        if (latitude == null || longitude == null) {
            call.reject("latitude and longitude are required");
            return;
        }
        GeomagneticField field = new GeomagneticField(
            latitude.floatValue(), longitude.floatValue(), 0f, System.currentTimeMillis());
        JSObject result = new JSObject();
        result.put("declination", field.getDeclination());
        call.resolve(result);
    }

    @Override
    protected void handleOnDestroy() {
        if (tts != null) {
            tts.shutdown();
            tts = null;
            ready = false;
        }
    }
}
