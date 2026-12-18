package com.mototalkie.intercom;

import android.Manifest;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.pm.ServiceInfo;
import android.media.AudioAttributes;
import android.media.AudioDeviceInfo;
import android.media.AudioManager;
import android.media.RingtoneManager;
import android.net.wifi.WifiManager;
import android.os.Build;
import android.os.IBinder;
import android.os.PowerManager;

import androidx.annotation.Nullable;
import androidx.core.app.NotificationCompat;
import androidx.core.content.ContextCompat;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.DatagramPacket;
import java.net.DatagramSocket;
import java.net.Inet4Address;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.InterfaceAddress;
import java.net.MulticastSocket;
import java.net.NetworkInterface;
import java.net.ServerSocket;
import java.net.Socket;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.Base64;
import java.util.Collections;
import java.util.Enumeration;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicInteger;

public class LanRadioService extends Service {
    public static final String ACTION_START = "com.mototalkie.intercom.START_LAN";
    public static final String ACTION_STOP = "com.mototalkie.intercom.STOP_LAN";
    public static final String CHANNEL_SERVICE = "mototalkie_service";
    public static final String CHANNEL_CALLS = "mototalkie_calls";
    public static final String CHANNEL_ALERTS = "mototalkie_alerts";
    public static final String CHANNEL_CHAT = "mototalkie_chat";
    private static final String MULTICAST_GROUP = "239.255.42.99";

    public interface PacketListener {
        void onLanPacket(String json);
    }

    private static volatile PacketListener activeListener;
    private static volatile LanRadioService runningInstance;

    private volatile boolean running = false;
    private int udpPort = 45821;
    private int wsPort = 8080;
    private String selfPeerId = "";

    private WifiManager.MulticastLock multicastLock;
    private PowerManager.WakeLock wakeLock;
    private MulticastSocket udpSocket;
    private ServerSocket wsServer;
    private final CopyOnWriteArrayList<Socket> wsClients = new CopyOnWriteArrayList<>();
    private final ExecutorService executor = Executors.newCachedThreadPool();
    private final AtomicInteger notifSeq = new AtomicInteger(200);

    public static void setPacketListener(PacketListener listener) {
        activeListener = listener;
    }

    public static LanRadioService getInstance() {
        return runningInstance;
    }

    @Override
    public void onCreate() {
        super.onCreate();
        runningInstance = this;
        createChannels();
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent != null && ACTION_STOP.equals(intent.getAction())) {
            stopSelf();
            return START_NOT_STICKY;
        }
        String mode = intent != null ? intent.getStringExtra("mode") : "STANDBY";
        String callsign = intent != null ? intent.getStringExtra("callsign") : "UNIT";
        String rideCode = intent != null ? intent.getStringExtra("rideCode") : "";
        selfPeerId = intent != null && intent.getStringExtra("peerId") != null ? intent.getStringExtra("peerId") : "";
        udpPort = intent != null ? intent.getIntExtra("udpPort", 45821) : 45821;
        wsPort = intent != null ? intent.getIntExtra("wsPort", 8080) : 8080;

        String statusDesc = (rideCode != null && !rideCode.isEmpty())
                ? (mode + " • CH " + rideCode + " • Offline LAN Ready")
                : ("Standby on Wi-Fi / Hotspot • " + callsign);

        Notification fg = buildForegroundNotification("Moto Talkie Active", statusDesc);
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                int fgsType = ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC;
                boolean hasMicPerm = ContextCompat.checkSelfPermission(this, Manifest.permission.RECORD_AUDIO)
                        == PackageManager.PERMISSION_GRANTED;
                if (hasMicPerm && ("HOST".equals(mode) || "CLIENT".equals(mode))) {
                    fgsType |= ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE
                            | ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK;
                }
                startForeground(101, fg, fgsType);
            } else {
                startForeground(101, fg);
            }
        } catch (Throwable t) {
            try {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    startForeground(101, fg, ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC);
                } else {
                    startForeground(101, fg);
                }
            } catch (Throwable ignored) {}
        }

        boolean inActiveRide = "HOST".equals(mode) || "CLIENT".equals(mode);
        configureVoiceAudioRoute(inActiveRide);

        if (!running) {
            running = true;
            acquireLocks();
            startUdpListener();
            startWsRelayServer();
        }
        if ("SCAN".equals(mode) || "CLIENT".equals(mode)) {
            startSubnetProbe();
        }
        return START_STICKY;
    }

    @Override
    public void onDestroy() {
        running = false;
        runningInstance = null;
        try { if (udpSocket != null) udpSocket.close(); } catch (Exception ignored) {}
        try { if (wsServer != null) wsServer.close(); } catch (Exception ignored) {}
        for (Socket s : wsClients) {
            try { s.close(); } catch (Exception ignored) {}
        }
        wsClients.clear();
        releaseLocks();
        configureVoiceAudioRoute(false);
        executor.shutdownNow();
        super.onDestroy();
    }

    @Nullable
    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    private void configureVoiceAudioRoute(boolean active) {
        try {
            AudioManager am = (AudioManager) getSystemService(Context.AUDIO_SERVICE);
            if (am == null) return;
            if (active) {
                boolean hasHeadsetOrBt = false;
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                    for (AudioDeviceInfo dev : am.getDevices(AudioManager.GET_DEVICES_OUTPUTS)) {
                        int t = dev.getType();
                        if (t == AudioDeviceInfo.TYPE_BLUETOOTH_SCO
                                || t == AudioDeviceInfo.TYPE_BLUETOOTH_A2DP
                                || t == AudioDeviceInfo.TYPE_BLE_HEADSET
                                || t == AudioDeviceInfo.TYPE_BLE_SPEAKER
                                || t == AudioDeviceInfo.TYPE_WIRED_HEADSET
                                || t == AudioDeviceInfo.TYPE_WIRED_HEADPHONES
                                || t == AudioDeviceInfo.TYPE_USB_HEADSET) {
                            hasHeadsetOrBt = true;
                            break;
                        }
                    }
                }
                am.setMode(AudioManager.MODE_IN_COMMUNICATION);
                am.setSpeakerphoneOn(!hasHeadsetOrBt);
            } else {
                am.setSpeakerphoneOn(false);
                am.setMode(AudioManager.MODE_NORMAL);
            }
        } catch (Throwable ignored) {}
    }

    private void acquireLocks() {
        try {
            WifiManager wm = (WifiManager) getApplicationContext().getSystemService(Context.WIFI_SERVICE);
            if (wm != null) {
                multicastLock = wm.createMulticastLock("mototalkie_lan_multicast");
                multicastLock.setReferenceCounted(false);
                multicastLock.acquire();
            }
        } catch (Exception ignored) {}
        try {
            PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
            if (pm != null) {
                wakeLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "MotoTalkie::LanRadioLock");
                wakeLock.acquire();
            }
        } catch (Exception ignored) {}
    }

    private void releaseLocks() {
        try { if (multicastLock != null && multicastLock.isHeld()) multicastLock.release(); } catch (Exception ignored) {}
        try { if (wakeLock != null && wakeLock.isHeld()) wakeLock.release(); } catch (Exception ignored) {}
    }

    private void startUdpListener() {
        executor.execute(() -> {
            try {
                udpSocket = new MulticastSocket(null);
                udpSocket.setReuseAddress(true);
                udpSocket.setBroadcast(true);
                udpSocket.bind(new InetSocketAddress(udpPort));
                try {
                    udpSocket.joinGroup(InetAddress.getByName(MULTICAST_GROUP));
                } catch (Exception ignored) {}

                byte[] buf = new byte[65535];
                while (running && !udpSocket.isClosed()) {
                    DatagramPacket pkt = new DatagramPacket(buf, buf.length);
                    udpSocket.receive(pkt);
                    String json = new String(pkt.getData(), 0, pkt.getLength(), StandardCharsets.UTF_8);
                    dispatchIncomingPacket(json, true);
                }
            } catch (Exception ignored) {}
        });
    }

    public void sendLanBroadcast(String json) {
        executor.execute(() -> {
            // Send to connected WS clients too
            broadcastWsText(json, null);
            if (json.contains("\"type\":\"WS_VOICE\"")) {
                return;
            }
            byte[] data = json.getBytes(StandardCharsets.UTF_8);

            Set<InetAddress> targets = new HashSet<>();
            try { targets.add(InetAddress.getByName("255.255.255.255")); } catch (Exception ignored) {}
            try { targets.add(InetAddress.getByName(MULTICAST_GROUP)); } catch (Exception ignored) {}

            try {
                Enumeration<NetworkInterface> ifaces = NetworkInterface.getNetworkInterfaces();
                while (ifaces != null && ifaces.hasMoreElements()) {
                    NetworkInterface iface = ifaces.nextElement();
                    if (!iface.isUp() || iface.isLoopback()) continue;
                    for (InterfaceAddress ia : iface.getInterfaceAddresses()) {
                        if (ia.getBroadcast() != null) targets.add(ia.getBroadcast());
                    }
                }
            } catch (Exception ignored) {}

            try (DatagramSocket sock = new DatagramSocket()) {
                sock.setBroadcast(true);
                for (InetAddress addr : targets) {
                    try {
                        sock.send(new DatagramPacket(data, data.length, addr, udpPort));
                    } catch (Exception ignored) {}
                }
            } catch (Exception ignored) {}
        });
    }

    private void startWsRelayServer() {
        executor.execute(() -> {
            try {
                wsServer = new ServerSocket();
                wsServer.setReuseAddress(true);
                wsServer.bind(new InetSocketAddress(wsPort));
                while (running && !wsServer.isClosed()) {
                    Socket client = wsServer.accept();
                    executor.execute(() -> handleWsClient(client));
                }
            } catch (Exception ignored) {}
        });
    }

    private void handleWsClient(Socket socket) {
        try {
            InputStream in = socket.getInputStream();
            OutputStream out = socket.getOutputStream();
            StringBuilder req = new StringBuilder();
            byte[] buf = new byte[4096];
            int n;
            while ((n = in.read(buf)) != -1) {
                req.append(new String(buf, 0, n, StandardCharsets.UTF_8));
                if (req.indexOf("\r\n\r\n") >= 0) break;
            }
            String key = null;
            for (String line : req.toString().split("\r\n")) {
                if (line.toLowerCase().startsWith("sec-websocket-key:")) {
                    key = line.substring(18).trim();
                }
            }
            if (key == null) {
                socket.close();
                return;
            }
            byte[] sha1 = MessageDigest.getInstance("SHA-1")
                    .digest((key + "258EAFA5-E914-47DA-95CA-C5AB0DC85B11").getBytes(StandardCharsets.UTF_8));
            String accept = Base64.getEncoder().encodeToString(sha1);
            String handshake = "HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: " + accept + "\r\n\r\n";
            out.write(handshake.getBytes(StandardCharsets.UTF_8));
            out.flush();
            wsClients.add(socket);

            while (running && !socket.isClosed()) {
                int b1 = in.read();
                int b2 = in.read();
                if (b1 == -1 || b2 == -1) break;
                int opcode = b1 & 0x0F;
                if (opcode == 0x8) break;
                boolean masked = (b2 & 0x80) != 0;
                long len = b2 & 0x7F;
                if (len == 126) {
                    len = ((in.read() & 0xFF) << 8) | (in.read() & 0xFF);
                } else if (len == 127) {
                    len = 0;
                    for (int i = 0; i < 8; i++) len = (len << 8) | (in.read() & 0xFF);
                }
                if (len > 1048576) break;
                byte[] mask = new byte[4];
                if (masked) {
                    int mr = 0;
                    while (mr < 4) {
                        int r = in.read(mask, mr, 4 - mr);
                        if (r == -1) break;
                        mr += r;
                    }
                }
                byte[] payload = new byte[(int) len];
                int pr = 0;
                while (pr < len) {
                    int r = in.read(payload, pr, (int) len - pr);
                    if (r == -1) break;
                    pr += r;
                }
                if (masked) {
                    for (int i = 0; i < payload.length; i++) payload[i] ^= mask[i % 4];
                }
                if (opcode == 0x9) {
                    sendWsFrame(out, 0xA, payload);
                } else if (opcode == 0x1) {
                    String json = new String(payload, StandardCharsets.UTF_8);
                    broadcastWsText(json, socket);
                    dispatchIncomingPacket(json, false);
                }
            }
        } catch (Exception ignored) {
        } finally {
            wsClients.remove(socket);
            try { socket.close(); } catch (Exception ignored) {}
        }
    }

    private void broadcastWsText(String text, Socket exclude) {
        byte[] payload = text.getBytes(StandardCharsets.UTF_8);
        for (Socket client : wsClients) {
            if (client == exclude || client.isClosed()) continue;
            try {
                sendWsFrame(client.getOutputStream(), 0x1, payload);
            } catch (Exception ignored) {}
        }
    }

    private synchronized void sendWsFrame(OutputStream out, int opcode, byte[] payload) throws IOException {
        ByteArrayOutputStream frame = new ByteArrayOutputStream();
        frame.write(0x80 | (opcode & 0x0F));
        if (payload.length < 126) {
            frame.write(payload.length);
        } else if (payload.length < 65536) {
            frame.write(126);
            frame.write((payload.length >> 8) & 0xFF);
            frame.write(payload.length & 0xFF);
        } else {
            frame.write(127);
            for (int i = 7; i >= 0; i--) frame.write((payload.length >> (8 * i)) & 0xFF);
        }
        frame.write(payload);
        out.write(frame.toByteArray());
        out.flush();
    }

    private void dispatchIncomingPacket(String json, boolean alsoNotifyBackground) {
        if (alsoNotifyBackground) {
            maybeShowBackgroundNotification(json);
        }
        PacketListener l = activeListener;
        if (l != null) {
            l.onLanPacket(json);
        }
    }

    private void maybeShowBackgroundNotification(String json) {
        try {
            JSONObject obj = new JSONObject(json);
            String from = obj.optString("from", "");
            if (!selfPeerId.isEmpty() && selfPeerId.equals(from)) return;
            String type = obj.optString("type", "");
            String callsign = obj.optString("callsign", "RIDER");
            String rideCode = obj.optString("rideCode", "");

            if ("CALL_RING".equals(type)) {
                showNotification("CALL", "Incoming Radio Call • " + callsign,
                        rideCode.isEmpty() ? "Tap to answer Moto Talkie" : "Tap to join CH " + rideCode);
            } else if ("MOD_WARN".equals(type)) {
                showNotification("WARN", "WARNING FROM HOST (" + callsign + ")",
                        "Urgent tactical warning on CH " + rideCode);
            } else if ("CHAT_MSG".equals(type) && obj.optBoolean("isCard", false)) {
                String txt = obj.optString("text", "");
                if ("HAZARD AHEAD".equals(txt) || "PULL OVER".equals(txt) || "FUEL LOW".equals(txt)) {
                    showNotification("ALERT", "ALERT • " + callsign, "[" + txt + "] on CH " + rideCode);
                }
            }
        } catch (Exception ignored) {}
    }

    public void showNotification(String kind, String title, String body) {
        NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;

        String channelId = CHANNEL_ALERTS;
        int priority = NotificationCompat.PRIORITY_HIGH;
        String category = NotificationCompat.CATEGORY_ALARM;
        if ("CALL".equals(kind)) {
            channelId = CHANNEL_CALLS;
            priority = NotificationCompat.PRIORITY_MAX;
            category = NotificationCompat.CATEGORY_CALL;
        } else if ("CHAT".equals(kind)) {
            channelId = CHANNEL_CHAT;
            priority = NotificationCompat.PRIORITY_DEFAULT;
            category = NotificationCompat.CATEGORY_MESSAGE;
        }

        Intent openIntent = new Intent(this, MainActivity.class);
        openIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent pi = PendingIntent.getActivity(this, notifSeq.incrementAndGet(), openIntent,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);

        NotificationCompat.Builder builder = new NotificationCompat.Builder(this, channelId)
                .setSmallIcon(R.drawable.ic_stat_mototalkie)
                .setContentTitle(title)
                .setContentText(body)
                .setPriority(priority)
                .setCategory(category)
                .setAutoCancel(true)
                .setContentIntent(pi)
                .setVisibility(NotificationCompat.VISIBILITY_PUBLIC);

        if ("CALL".equals(kind) || "WARN".equals(kind)) {
            builder.setFullScreenIntent(pi, true);
            builder.setVibrate(new long[]{0, 350, 200, 350, 200, 450});
        }

        nm.notify(notifSeq.incrementAndGet(), builder.build());
    }

    private Notification buildForegroundNotification(String title, String text) {
        Intent openIntent = new Intent(this, MainActivity.class);
        PendingIntent pi = PendingIntent.getActivity(this, 10, openIntent,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);

        return new NotificationCompat.Builder(this, CHANNEL_SERVICE)
                .setSmallIcon(R.drawable.ic_stat_mototalkie)
                .setContentTitle(title)
                .setContentText(text)
                .setOngoing(true)
                .setPriority(NotificationCompat.PRIORITY_LOW)
                .setContentIntent(pi)
                .build();
    }

    private void createChannels() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;

        NotificationChannel svc = new NotificationChannel(CHANNEL_SERVICE, "Moto Talkie Background Radio", NotificationManager.IMPORTANCE_MIN);
        svc.setShowBadge(false);
        nm.createNotificationChannel(svc);

        AudioAttributes ringAttrs = new AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_NOTIFICATION_RINGTONE)
                .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                .build();

        NotificationChannel calls = new NotificationChannel(CHANNEL_CALLS, "Moto Talkie Incoming Calls", NotificationManager.IMPORTANCE_HIGH);
        calls.setSound(RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE), ringAttrs);
        calls.enableVibration(true);
        calls.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
        nm.createNotificationChannel(calls);

        NotificationChannel alerts = new NotificationChannel(CHANNEL_ALERTS, "Moto Talkie Tactical Alerts", NotificationManager.IMPORTANCE_HIGH);
        alerts.enableVibration(true);
        alerts.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
        nm.createNotificationChannel(alerts);

        NotificationChannel chat = new NotificationChannel(CHANNEL_CHAT, "Moto Talkie Messages", NotificationManager.IMPORTANCE_DEFAULT);
        nm.createNotificationChannel(chat);
    }

    private long lastProbeAtMs = 0L;

    private void startSubnetProbe() {
        long now = System.currentTimeMillis();
        if (now - lastProbeAtMs < 4000L) return;
        lastProbeAtMs = now;
        executor.execute(() -> {
            try {
                String myIp = getLocalIpv4Address();
                if (myIp == null || myIp.isEmpty() || !myIp.contains(".")) return;
                String prefix = myIp.substring(0, myIp.lastIndexOf('.') + 1);
                java.util.concurrent.ExecutorService pool = java.util.concurrent.Executors.newFixedThreadPool(16);
                for (int i = 1; i <= 254; i++) {
                    final String targetIp = prefix + i;
                    if (targetIp.equals(myIp)) continue;
                    pool.execute(() -> {
                        if (!running) return;
                        for (int port : new int[]{45822, wsPort}) {
                            try (Socket s = new Socket()) {
                                s.connect(new InetSocketAddress(targetIp, port), 220);
                                dispatchIncomingPacket("{\"type\":\"PROBE_HOST_FOUND\",\"lanIp\":\"" + targetIp + "\",\"wsPort\":" + port + "}", false);
                            } catch (Exception ignored) {}
                        }
                    });
                }
                pool.shutdown();
                pool.awaitTermination(5, java.util.concurrent.TimeUnit.SECONDS);
            } catch (Exception ignored) {}
        });
    }

    public static String getLocalIpv4Address() {
        try {
            List<NetworkInterface> ifaces = Collections.list(NetworkInterface.getNetworkInterfaces());
            for (NetworkInterface iface : ifaces) {
                if (!iface.isUp() || iface.isLoopback()) continue;
                for (InetAddress addr : Collections.list(iface.getInetAddresses())) {
                    if (addr instanceof Inet4Address && !addr.isLoopbackAddress()) {
                        return addr.getHostAddress();
                    }
                }
            }
        } catch (Exception ignored) {}
        return "";
    }
}
