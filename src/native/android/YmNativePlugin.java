package com.youmuslim.app;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.Context;
import android.hardware.GeomagneticField;
import android.hardware.Sensor;
import android.hardware.SensorEvent;
import android.hardware.SensorEventListener;
import android.hardware.SensorManager;
import android.location.Location;
import android.location.LocationListener;
import android.location.LocationManager;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.view.Surface;
import android.view.WindowManager;

import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicBoolean;

/**
 * Native Android plugin for YouMuslim (v9):
 * 1) Text-to-speech (WebView speechSynthesis polyfill)
 * 2) Exact native GPS location (Fused + GPS + Network LocationManager)
 * 3) Pure Hardware Magnetic Compass (TYPE_MAGNETIC_FIELD + TYPE_GRAVITY / TYPE_ACCELEROMETER)
 *    - Direct Earth magnetic north via SensorManager.getRotationMatrix (zero gyro yaw drift)
 *    - Tilt-compensated horizontal projection (zero 180-degree flip at any tilt angle)
 *    - Reliable synchronous polling via getCompassHeading() + GeomagneticField True North
 *    - Real-time magnetic field strength (uT) and metal/magnet interference detection
 */
@CapacitorPlugin(
    name = "YmNative",
    permissions = {
        @Permission(
            alias = "location",
            strings = {
                Manifest.permission.ACCESS_FINE_LOCATION,
                Manifest.permission.ACCESS_COARSE_LOCATION
            }
        )
    }
)
public class YmNativePlugin extends Plugin {

    private TextToSpeech tts;
    private boolean ready = false;
    private int counter = 0;
    private Runnable pendingTask;
    private PluginCall pendingCall;
    private final ConcurrentHashMap<String, PluginCall> calls = new ConcurrentHashMap<>();

    /* ---- Pure Hardware Compass State ---- */
    private final Object compassLock = new Object();
    private SensorManager sensorManager;
    private Sensor gravitySensor;
    private Sensor accelSensor;
    private Sensor magSensor;
    private boolean compassRequested = false;
    private boolean compassRegistered = false;
    private boolean usingGravitySensor = false;

    private final float[] rotMat = new float[9];
    private final float[] gravityVec = new float[3];
    private final float[] magVec = new float[3];
    private boolean hasGravity = false;
    private boolean hasMag = false;

    private double smoothSin = 0.0;
    private double smoothCos = 1.0;
    private boolean hasHeading = false;
    private double latestMagHeading = 0.0;
    private double latestTrueHeading = 0.0;
    private double latestTiltDeg = 0.0;
    private float latestFieldUt = 0f;
    private int magAccuracy = SensorManager.SENSOR_STATUS_ACCURACY_MEDIUM;
    private boolean magInterference = false;

    private double compassLat = Double.NaN;
    private double compassLng = Double.NaN;
    private double compassAlt = 0.0;
    private float compassDeclination = 0f;
    private boolean hasDeclination = false;

    private final SensorEventListener compassListener = new SensorEventListener() {
        @Override
        public void onSensorChanged(SensorEvent event) {
            if (event == null || event.sensor == null) return;
            int type = event.sensor.getType();

            synchronized (compassLock) {
                if (!compassRegistered) return;

                if (type == Sensor.TYPE_GRAVITY) {
                    float gx = event.values[0];
                    float gy = event.values[1];
                    float gz = event.values[2];
                    if (!hasGravity) {
                        gravityVec[0] = gx;
                        gravityVec[1] = gy;
                        gravityVec[2] = gz;
                        hasGravity = true;
                    } else {
                        final float a = 0.72f;
                        gravityVec[0] = a * gravityVec[0] + (1f - a) * gx;
                        gravityVec[1] = a * gravityVec[1] + (1f - a) * gy;
                        gravityVec[2] = a * gravityVec[2] + (1f - a) * gz;
                    }
                    recomputeHeadingLocked();
                    return;
                }

                if (type == Sensor.TYPE_ACCELEROMETER && !usingGravitySensor) {
                    float ax = event.values[0];
                    float ay = event.values[1];
                    float az = event.values[2];
                    if (!hasGravity) {
                        gravityVec[0] = ax;
                        gravityVec[1] = ay;
                        gravityVec[2] = az;
                        hasGravity = true;
                    } else {
                        // Stronger low-pass on raw accelerometer to reject hand shake / walking bounce
                        final float a = 0.85f;
                        gravityVec[0] = a * gravityVec[0] + (1f - a) * ax;
                        gravityVec[1] = a * gravityVec[1] + (1f - a) * ay;
                        gravityVec[2] = a * gravityVec[2] + (1f - a) * az;
                    }
                    recomputeHeadingLocked();
                    return;
                }

                if (type == Sensor.TYPE_MAGNETIC_FIELD) {
                    float mx = event.values[0];
                    float my = event.values[1];
                    float mz = event.values[2];
                    float fieldUt = (float) Math.sqrt(mx * mx + my * my + mz * mz);
                    latestFieldUt = fieldUt;
                    // Normal Earth geomagnetic field is ~25-65 uT; outside 18-72 uT signals local metal/magnets
                    magInterference = (fieldUt < 18f || fieldUt > 72f);

                    if (!hasMag) {
                        magVec[0] = mx;
                        magVec[1] = my;
                        magVec[2] = mz;
                        hasMag = true;
                    } else {
                        final float a = 0.78f;
                        magVec[0] = a * magVec[0] + (1f - a) * mx;
                        magVec[1] = a * magVec[1] + (1f - a) * my;
                        magVec[2] = a * magVec[2] + (1f - a) * mz;
                    }
                    recomputeHeadingLocked();
                }
            }
        }

        @Override
        public void onAccuracyChanged(Sensor sensor, int accuracy) {
            if (sensor == null) return;
            if (sensor.getType() == Sensor.TYPE_MAGNETIC_FIELD) {
                synchronized (compassLock) {
                    magAccuracy = accuracy;
                }
            }
        }
    };

    private int getDisplayRotation() {
        try {
            Activity act = getActivity();
            if (act != null) {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R && act.getDisplay() != null) {
                    return act.getDisplay().getRotation();
                }
                WindowManager wm = act.getWindowManager();
                if (wm != null && wm.getDefaultDisplay() != null) {
                    @SuppressWarnings("deprecation")
                    int rot = wm.getDefaultDisplay().getRotation();
                    return rot;
                }
            }
        } catch (Throwable ignored) {}
        return Surface.ROTATION_0;
    }

    /**
     * Computes tilt-compensated azimuth from SensorManager.getRotationMatrix (East=X, North=Y, Up=Z).
     * Projects screen-top vector onto horizontal (East, North) plane for tilts 0..75 deg (zero roll error),
     * and switches cleanly to screen-back (-Z) only when nearly vertical (>75 deg), preventing any 180-deg flip.
     */
    private void recomputeHeadingLocked() {
        if (!hasGravity || !hasMag) return;
        if (!SensorManager.getRotationMatrix(rotMat, null, gravityVec, magVec)) return;

        int screenRot = getDisplayRotation();
        // rotMat is 3x3 row-major:
        //   row 0 = World East  components of (devX, devY, devZ) -> [0, 1, 2]
        //   row 1 = World North components of (devX, devY, devZ) -> [3, 4, 5]
        //   row 2 = World Up    components of (devX, devY, devZ) -> [6, 7, 8]
        double topE, topN;
        switch (screenRot) {
            case Surface.ROTATION_90:
                topE = rotMat[0];
                topN = rotMat[3];
                break;
            case Surface.ROTATION_180:
                topE = -rotMat[1];
                topN = -rotMat[4];
                break;
            case Surface.ROTATION_270:
                topE = -rotMat[0];
                topN = -rotMat[3];
                break;
            default: // Surface.ROTATION_0 (portrait)
                topE = rotMat[1];
                topN = rotMat[4];
                break;
        }

        // Back of phone (-devZ) points horizontally forward when phone is held vertically
        double backE = -rotMat[2];
        double backN = -rotMat[5];

        double topHoriz = Math.hypot(topE, topN);
        double rawMagDeg;
        if (topHoriz >= 0.25) {
            rawMagDeg = Math.toDegrees(Math.atan2(topE, topN));
        } else {
            rawMagDeg = Math.toDegrees(Math.atan2(backE, backN));
        }
        rawMagDeg = (rawMagDeg + 360.0) % 360.0;

        // Tilt angle from completely flat (0 deg = flat horizontal, 90 deg = upright vertical)
        double absCosTilt = Math.max(0.0, Math.min(1.0, Math.abs(rotMat[8])));
        latestTiltDeg = Math.toDegrees(Math.acos(absCosTilt));

        // Circular exponential smoothing so 359 <-> 0 wraparound never jumps
        double rad = Math.toRadians(rawMagDeg);
        double s = Math.sin(rad);
        double c = Math.cos(rad);
        if (!hasHeading) {
            smoothSin = s;
            smoothCos = c;
            hasHeading = true;
        } else {
            double curDeg = (Math.toDegrees(Math.atan2(smoothSin, smoothCos)) + 360.0) % 360.0;
            double delta = Math.abs(((rawMagDeg - curDeg + 540.0) % 360.0) - 180.0);
            // Responsive when turning deliberately (>12 deg), calm damping when holding still
            double alpha = delta > 12.0 ? 0.35 : 0.18;
            smoothSin = smoothSin * (1.0 - alpha) + s * alpha;
            smoothCos = smoothCos * (1.0 - alpha) + c * alpha;
        }

        latestMagHeading = (Math.toDegrees(Math.atan2(smoothSin, smoothCos)) + 360.0) % 360.0;
        double dec = hasDeclination ? compassDeclination : 0.0;
        latestTrueHeading = (latestMagHeading + dec + 360.0) % 360.0;
    }

    private void updateDeclinationInternal(double lat, double lng, double alt) {
        if (Double.isNaN(lat) || Double.isNaN(lng)) return;
        GeomagneticField field = new GeomagneticField(
            (float) lat, (float) lng, (float) (Double.isNaN(alt) ? 0.0 : alt), System.currentTimeMillis());
        float dec = field.getDeclination();
        synchronized (compassLock) {
            compassLat = lat;
            compassLng = lng;
            compassAlt = Double.isNaN(alt) ? 0.0 : alt;
            compassDeclination = dec;
            hasDeclination = true;
            if (hasHeading) {
                latestTrueHeading = (latestMagHeading + compassDeclination + 360.0) % 360.0;
            }
        }
    }

    private boolean registerCompassSensors() {
        synchronized (compassLock) {
            if (compassRegistered) return true;
        }
        Context ctx = getContext();
        if (ctx == null) return false;
        if (sensorManager == null) {
            sensorManager = (SensorManager) ctx.getSystemService(Context.SENSOR_SERVICE);
        }
        if (sensorManager == null) return false;

        magSensor = sensorManager.getDefaultSensor(Sensor.TYPE_MAGNETIC_FIELD);
        gravitySensor = sensorManager.getDefaultSensor(Sensor.TYPE_GRAVITY);
        accelSensor = sensorManager.getDefaultSensor(Sensor.TYPE_ACCELEROMETER);

        if (magSensor == null || (gravitySensor == null && accelSensor == null)) {
            return false;
        }

        synchronized (compassLock) {
            hasGravity = false;
            hasMag = false;
            hasHeading = false;
            magInterference = false;
            usingGravitySensor = (gravitySensor != null);
            compassRegistered = true;
        }

        if (gravitySensor != null) {
            sensorManager.registerListener(compassListener, gravitySensor, SensorManager.SENSOR_DELAY_UI);
        } else {
            sensorManager.registerListener(compassListener, accelSensor, SensorManager.SENSOR_DELAY_UI);
        }
        sensorManager.registerListener(compassListener, magSensor, SensorManager.SENSOR_DELAY_UI);
        return true;
    }

    private void unregisterCompassSensors() {
        synchronized (compassLock) {
            if (!compassRegistered) return;
            compassRegistered = false;
        }
        if (sensorManager != null) {
            try {
                sensorManager.unregisterListener(compassListener);
            } catch (Throwable ignored) {}
        }
    }

    @PluginMethod
    public void startCompass(PluginCall call) {
        Double lat = call.getDouble("latitude");
        Double lng = call.getDouble("longitude");
        Double alt = call.getDouble("altitude");
        if (lat != null && lng != null) {
            updateDeclinationInternal(lat, lng, alt != null ? alt : 0.0);
        }
        compassRequested = true;
        // Reset filter cleanly on explicit start/refresh
        unregisterCompassSensors();
        boolean ok = registerCompassSensors();
        if (!ok) {
            compassRequested = false;
            call.reject("COMPASS_SENSOR_UNAVAILABLE");
            return;
        }
        JSObject res = new JSObject();
        synchronized (compassLock) {
            res.put("started", true);
            res.put("sensor", usingGravitySensor ? "mag_gravity" : "mag_accel");
            res.put("hasTrueNorth", hasDeclination);
            res.put("declination", hasDeclination ? compassDeclination : 0.0);
        }
        call.resolve(res);
    }

    @PluginMethod
    public void getCompassHeading(PluginCall call) {
        JSObject res = new JSObject();
        synchronized (compassLock) {
            res.put("ready", hasHeading);
            res.put("magneticHeading", latestMagHeading);
            res.put("trueHeading", latestTrueHeading);
            res.put("declination", hasDeclination ? compassDeclination : 0.0);
            res.put("hasTrueNorth", hasDeclination);
            res.put("accuracy", magAccuracy);
            res.put("fieldStrength", Math.round(latestFieldUt * 10.0) / 10.0);
            res.put("interference", magInterference);
            res.put("tiltDeg", Math.round(latestTiltDeg));
            res.put("sensor", usingGravitySensor ? "mag_gravity" : "mag_accel");
        }
        call.resolve(res);
    }

    @PluginMethod
    public void setCompassLocation(PluginCall call) {
        Double lat = call.getDouble("latitude");
        Double lng = call.getDouble("longitude");
        Double alt = call.getDouble("altitude");
        if (lat == null || lng == null) {
            call.reject("latitude and longitude are required");
            return;
        }
        updateDeclinationInternal(lat, lng, alt != null ? alt : 0.0);
        JSObject res = new JSObject();
        synchronized (compassLock) {
            res.put("declination", compassDeclination);
        }
        call.resolve(res);
    }

    @PluginMethod
    public void stopCompass(PluginCall call) {
        compassRequested = false;
        unregisterCompassSensors();
        call.resolve();
    }

    /* ---- Text-to-Speech ---- */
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
        Double altitude = call.getDouble("altitude");
        if (latitude == null || longitude == null) {
            call.reject("latitude and longitude are required");
            return;
        }
        updateDeclinationInternal(latitude, longitude, altitude != null ? altitude : 0.0);
        JSObject result = new JSObject();
        synchronized (compassLock) {
            result.put("declination", compassDeclination);
        }
        call.resolve(result);
    }

    /* ---- Exact Native GPS ---- */
    @PluginMethod
    public void getExactLocation(PluginCall call) {
        if (getPermissionState("location") != PermissionState.GRANTED) {
            requestPermissionForAlias("location", call, "locationPermissionCallback");
            return;
        }
        fetchNativeLocation(call);
    }

    @PermissionCallback
    private void locationPermissionCallback(PluginCall call) {
        if (getPermissionState("location") == PermissionState.GRANTED) {
            fetchNativeLocation(call);
        } else {
            call.reject("LOCATION_PERMISSION_DENIED");
        }
    }

    private long locationAgeMs(Location loc) {
        if (loc == null) return Long.MAX_VALUE;
        try {
            long elapsedNs = SystemClock.elapsedRealtimeNanos() - loc.getElapsedRealtimeNanos();
            if (elapsedNs >= 0) return elapsedNs / 1_000_000L;
        } catch (Throwable ignored) {}
        return Math.max(0L, System.currentTimeMillis() - loc.getTime());
    }

    private JSObject locationToJson(Location loc) {
        JSObject res = new JSObject();
        res.put("latitude", loc.getLatitude());
        res.put("longitude", loc.getLongitude());
        res.put("altitude", loc.hasAltitude() ? loc.getAltitude() : 0.0);
        res.put("accuracy", loc.hasAccuracy() ? loc.getAccuracy() : 0);
        res.put("provider", loc.getProvider() != null ? loc.getProvider() : "gps");
        return res;
    }

    @SuppressLint("MissingPermission")
    private void fetchNativeLocation(PluginCall call) {
        final int timeoutMs = Math.max(5000, Math.min(25000, call.getInt("timeout", 16000)));
        final Context ctx = getContext();
        final LocationManager lm = (LocationManager) ctx.getSystemService(Context.LOCATION_SERVICE);
        if (lm == null) {
            call.reject("LOCATION_UNAVAILABLE");
            return;
        }

        final List<String> providers = new ArrayList<>();
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            try {
                if (lm.isProviderEnabled("fused")) providers.add("fused");
            } catch (Throwable ignored) {}
        }
        try {
            if (lm.isProviderEnabled(LocationManager.GPS_PROVIDER)) providers.add(LocationManager.GPS_PROVIDER);
        } catch (Throwable ignored) {}
        try {
            if (lm.isProviderEnabled(LocationManager.NETWORK_PROVIDER)) providers.add(LocationManager.NETWORK_PROVIDER);
        } catch (Throwable ignored) {}

        Location freshestLast = null;
        for (String p : providers) {
            try {
                Location last = lm.getLastKnownLocation(p);
                if (last == null) continue;
                long age = locationAgeMs(last);
                if (age <= 45_000L && (!last.hasAccuracy() || last.getAccuracy() <= 120f)) {
                    if (freshestLast == null || age < locationAgeMs(freshestLast)) {
                        freshestLast = last;
                    }
                }
            } catch (Throwable ignored) {}
        }
        if (freshestLast != null) {
            updateDeclinationInternal(freshestLast.getLatitude(), freshestLast.getLongitude(), freshestLast.hasAltitude() ? freshestLast.getAltitude() : 0.0);
            call.resolve(locationToJson(freshestLast));
            return;
        }

        if (providers.isEmpty()) {
            call.reject("LOCATION_DISABLED");
            return;
        }

        final Handler mainHandler = new Handler(Looper.getMainLooper());
        final AtomicBoolean finished = new AtomicBoolean(false);
        final Location[] best = new Location[1];
        final Runnable[] settleTask = new Runnable[1];
        final Runnable[] timeoutTask = new Runnable[1];

        final LocationListener listener = new LocationListener() {
            @Override
            public void onLocationChanged(Location location) {
                if (location == null || finished.get()) return;
                synchronized (best) {
                    if (best[0] == null || location.getAccuracy() <= best[0].getAccuracy()) {
                        best[0] = location;
                    }
                }
                boolean isHighAcc = LocationManager.GPS_PROVIDER.equals(location.getProvider())
                    || "fused".equals(location.getProvider())
                    || (location.hasAccuracy() && location.getAccuracy() <= 65f);
                if (isHighAcc) {
                    if (finished.compareAndSet(false, true)) {
                        mainHandler.removeCallbacksAndMessages(null);
                        try { lm.removeUpdates(this); } catch (Throwable ignored) {}
                        updateDeclinationInternal(location.getLatitude(), location.getLongitude(), location.hasAltitude() ? location.getAltitude() : 0.0);
                        call.resolve(locationToJson(location));
                    }
                } else if (settleTask[0] == null) {
                    settleTask[0] = () -> {
                        if (finished.compareAndSet(false, true)) {
                            mainHandler.removeCallbacksAndMessages(null);
                            try { lm.removeUpdates(this); } catch (Throwable ignored) {}
                            Location chosen;
                            synchronized (best) { chosen = best[0]; }
                            if (chosen != null) {
                                updateDeclinationInternal(chosen.getLatitude(), chosen.getLongitude(), chosen.hasAltitude() ? chosen.getAltitude() : 0.0);
                                call.resolve(locationToJson(chosen));
                            } else {
                                call.reject("LOCATION_TIMEOUT");
                            }
                        }
                    };
                    mainHandler.postDelayed(settleTask[0], 3000L);
                }
            }

            @Override
            @SuppressWarnings("deprecation")
            public void onStatusChanged(String provider, int status, Bundle extras) {}

            @Override
            public void onProviderEnabled(String provider) {}

            @Override
            public void onProviderDisabled(String provider) {}
        };

        timeoutTask[0] = () -> {
            if (finished.compareAndSet(false, true)) {
                try { lm.removeUpdates(listener); } catch (Throwable ignored) {}
                Location chosen;
                synchronized (best) { chosen = best[0]; }
                if (chosen != null) {
                    updateDeclinationInternal(chosen.getLatitude(), chosen.getLongitude(), chosen.hasAltitude() ? chosen.getAltitude() : 0.0);
                    call.resolve(locationToJson(chosen));
                    return;
                }
                Location fallbackLast = null;
                for (String p : providers) {
                    try {
                        Location l = lm.getLastKnownLocation(p);
                        if (l != null && locationAgeMs(l) <= 600_000L) {
                            if (fallbackLast == null || locationAgeMs(l) < locationAgeMs(fallbackLast)) {
                                fallbackLast = l;
                            }
                        }
                    } catch (Throwable ignored) {}
                }
                if (fallbackLast != null) {
                    updateDeclinationInternal(fallbackLast.getLatitude(), fallbackLast.getLongitude(), fallbackLast.hasAltitude() ? fallbackLast.getAltitude() : 0.0);
                    call.resolve(locationToJson(fallbackLast));
                } else {
                    call.reject("LOCATION_TIMEOUT");
                }
            }
        };

        mainHandler.post(() -> {
            int registered = 0;
            for (String p : providers) {
                try {
                    lm.requestLocationUpdates(p, 500L, 0f, listener, Looper.getMainLooper());
                    registered++;
                } catch (Throwable ignored) {}
            }
            if (registered == 0) {
                if (finished.compareAndSet(false, true)) {
                    call.reject("LOCATION_UNAVAILABLE");
                }
            } else {
                mainHandler.postDelayed(timeoutTask[0], timeoutMs);
            }
        });
    }

    @Override
    protected void handleOnPause() {
        unregisterCompassSensors();
    }

    @Override
    protected void handleOnResume() {
        if (compassRequested) {
            registerCompassSensors();
        }
    }

    @Override
    protected void handleOnDestroy() {
        compassRequested = false;
        unregisterCompassSensors();
        if (tts != null) {
            tts.shutdown();
            tts = null;
            ready = false;
        }
    }
}
