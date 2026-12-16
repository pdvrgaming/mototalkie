package com.mototalkie.intercom;

import android.content.Context;
import android.content.Intent;
import android.os.Build;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "LanRadio")
public class LanRadioPlugin extends Plugin {

    @Override
    public void load() {
        LanRadioService.setPacketListener(json -> {
            if (getActivity() == null) return;
            getActivity().runOnUiThread(() -> {
                try {
                    JSObject ret = new JSObject();
                    ret.put("json", json);
                    notifyListeners("lanPacket", ret);
                } catch (Exception ignored) {}
            });
        });
    }

    @PluginMethod
    public void isPushConfigured(PluginCall call) {
        int resId = getContext().getResources().getIdentifier(
                "google_app_id", "string", getContext().getPackageName());
        JSObject ret = new JSObject();
        ret.put("configured", resId != 0);
        call.resolve(ret);
    }

    @PluginMethod
    public void startService(PluginCall call) {
        JSObject ret = new JSObject();
        try {
            Context ctx = getContext();
            Intent intent = new Intent(ctx, LanRadioService.class);
            intent.setAction(LanRadioService.ACTION_START);
            intent.putExtra("mode", call.getString("mode", "STANDBY"));
            intent.putExtra("callsign", call.getString("callsign", "UNIT"));
            intent.putExtra("peerId", call.getString("peerId", ""));
            intent.putExtra("rideCode", call.getString("rideCode", ""));
            intent.putExtra("udpPort", call.getInt("udpPort", 45821));
            intent.putExtra("wsPort", call.getInt("wsPort", 8080));

            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                ctx.startForegroundService(intent);
            } else {
                ctx.startService(intent);
            }
            ret.put("started", true);
        } catch (Throwable t) {
            ret.put("started", false);
        }
        ret.put("lanIp", LanRadioService.getLocalIpv4Address());
        ret.put("wsPort", call.getInt("wsPort", 8080));
        call.resolve(ret);
    }

    @PluginMethod
    public void stopService(PluginCall call) {
        Context ctx = getContext();
        Intent intent = new Intent(ctx, LanRadioService.class);
        intent.setAction(LanRadioService.ACTION_STOP);
        ctx.stopService(intent);
        call.resolve();
    }

    @PluginMethod
    public void sendPacket(PluginCall call) {
        String json = call.getString("json", "");
        LanRadioService svc = LanRadioService.getInstance();
        if (svc != null && !json.isEmpty()) {
            svc.sendLanBroadcast(json);
        }
        call.resolve();
    }

    @PluginMethod
    public void sendNotification(PluginCall call) {
        String kind = call.getString("kind", "ALERT");
        String title = call.getString("title", "Moto Talkie");
        String body = call.getString("body", "");
        LanRadioService svc = LanRadioService.getInstance();
        if (svc != null) {
            svc.showNotification(kind, title, body);
        }
        call.resolve();
    }

    @PluginMethod
    public void getNetworkInfo(PluginCall call) {
        String ip = LanRadioService.getLocalIpv4Address();
        JSObject ret = new JSObject();
        ret.put("lanIp", ip);
        ret.put("isWifiOrHotspot", !ip.isEmpty());
        call.resolve(ret);
    }
}
