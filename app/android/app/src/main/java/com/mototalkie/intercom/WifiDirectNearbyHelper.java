package com.mototalkie.intercom;

import android.Manifest;
import android.annotation.SuppressLint;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.PackageManager;
import android.net.NetworkInfo;
import android.net.nsd.NsdManager;
import android.net.nsd.NsdServiceInfo;
import android.net.wifi.WpsInfo;
import android.net.wifi.p2p.WifiP2pConfig;
import android.net.wifi.p2p.WifiP2pDevice;
import android.net.wifi.p2p.WifiP2pInfo;
import android.net.wifi.p2p.WifiP2pManager;
import android.net.wifi.p2p.nsd.WifiP2pDnsSdServiceInfo;
import android.net.wifi.p2p.nsd.WifiP2pDnsSdServiceRequest;
import android.os.Build;
import android.os.Looper;

import androidx.core.content.ContextCompat;

import java.net.Inet4Address;
import java.net.InetAddress;
import java.util.HashMap;
import java.util.Map;

/**
 * Offline Android-to-Android Nearby & Wi-Fi Direct + mDNS (NSD) Discovery Helper.
 * Allows bikes/phones to find and link cleanly without Internet, cellular data, or manual hotspot setup.
 */
public final class WifiDirectNearbyHelper {
    public interface PeerCallback {
        void onNearbyHostIp(String lanIp, int wsPort, String rideCode, String callsign);
    }

    private static final String SERVICE_TYPE = "_mototalkie._tcp.";
    private static final String P2P_INSTANCE = "MotoTalkie";
    private static final String P2P_REG_TYPE = "_mototalkie._tcp";

    private final Context context;
    private final PeerCallback callback;

    private NsdManager nsdManager;
    private NsdManager.RegistrationListener nsdRegListener;
    private NsdManager.DiscoveryListener nsdDiscListener;
    private String registeredNsdName;

    private WifiP2pManager p2pManager;
    private WifiP2pManager.Channel p2pChannel;
    private WifiP2pDnsSdServiceInfo p2pServiceInfo;
    private WifiP2pDnsSdServiceRequest p2pServiceRequest;
    private BroadcastReceiver p2pReceiver;
    private boolean receiverRegistered = false;
    private boolean p2pConnected = false;
    private String activeMode = "";
    private String activeCode = "";
    private String activeCallsign = "";
    private String connectingAddress = "";

    public WifiDirectNearbyHelper(Context context, PeerCallback callback) {
        this.context = context.getApplicationContext();
        this.callback = callback;
        try {
            this.nsdManager = (NsdManager) this.context.getSystemService(Context.NSD_SERVICE);
        } catch (Throwable ignored) {}
        try {
            this.p2pManager = (WifiP2pManager) this.context.getSystemService(Context.WIFI_P2P_SERVICE);
            if (this.p2pManager != null) {
                this.p2pChannel = this.p2pManager.initialize(this.context, Looper.getMainLooper(), null);
            }
        } catch (Throwable ignored) {}
    }

    public boolean hasNearbyPermission() {
        if (Build.VERSION.SDK_INT >= 33) {
            return ContextCompat.checkSelfPermission(context, Manifest.permission.NEARBY_WIFI_DEVICES)
                    == PackageManager.PERMISSION_GRANTED;
        }
        return ContextCompat.checkSelfPermission(context, Manifest.permission.ACCESS_FINE_LOCATION)
                == PackageManager.PERMISSION_GRANTED;
    }

    public synchronized void startMode(String mode, String rideCode, String callsign, int wsPort) {
        this.activeMode = mode == null ? "" : mode;
        this.activeCode = rideCode == null ? "" : rideCode;
        this.activeCallsign = callsign == null ? "RIDER" : callsign;

        ensureP2pReceiver();

        if ("HOST".equals(activeMode)) {
            startNsdRegister(activeCode, activeCallsign, wsPort);
            startP2pHost(activeCode, activeCallsign, wsPort);
        } else if ("SCAN".equals(activeMode) || "CLIENT".equals(activeMode)) {
            stopNsdRegister();
            startNsdDiscovery();
            startP2pDiscovery();
        } else {
            stopNsdRegister();
            stopNsdDiscovery();
            stopP2pDiscoveryOnly();
        }
    }

    public synchronized void stopAll() {
        stopNsdRegister();
        stopNsdDiscovery();
        stopP2pAll();
        if (receiverRegistered && p2pReceiver != null) {
            try {
                context.unregisterReceiver(p2pReceiver);
            } catch (Exception ignored) {}
            receiverRegistered = false;
        }
    }

    private void ensureP2pReceiver() {
        if (receiverRegistered || p2pManager == null || p2pChannel == null) return;
        p2pReceiver = new BroadcastReceiver() {
            @Override
            public void onReceive(Context ctx, Intent intent) {
                String action = intent.getAction();
                if (WifiP2pManager.WIFI_P2P_CONNECTION_CHANGED_ACTION.equals(action)) {
                    NetworkInfo netInfo = intent.getParcelableExtra(WifiP2pManager.EXTRA_NETWORK_INFO);
                    if (netInfo != null && netInfo.isConnected()) {
                        p2pManager.requestConnectionInfo(p2pChannel, (WifiP2pInfo info) -> {
                            if (info != null && info.groupFormed && info.groupOwnerAddress != null) {
                                String goIp = info.groupOwnerAddress.getHostAddress();
                                p2pConnected = true;
                                if (!info.isGroupOwner && goIp != null && !goIp.isEmpty()) {
                                    callback.onNearbyHostIp(goIp, 8080, activeCode, "NEARBY-HOST");
                                }
                            }
                        });
                    } else {
                        p2pConnected = false;
                        connectingAddress = "";
                    }
                }
            }
        };
        IntentFilter filter = new IntentFilter();
        filter.addAction(WifiP2pManager.WIFI_P2P_CONNECTION_CHANGED_ACTION);
        try {
            if (Build.VERSION.SDK_INT >= 33) {
                context.registerReceiver(p2pReceiver, filter, Context.RECEIVER_NOT_EXPORTED);
            } else {
                context.registerReceiver(p2pReceiver, filter);
            }
            receiverRegistered = true;
        } catch (Throwable ignored) {}
    }

    @SuppressLint("MissingPermission")
    private void startP2pHost(String rideCode, String callsign, int wsPort) {
        if (p2pManager == null || p2pChannel == null || !hasNearbyPermission()) return;
        try {
            stopP2pDiscoveryOnly();
            Map<String, String> txt = new HashMap<>();
            txt.put("code", rideCode);
            txt.put("name", callsign);
            txt.put("ws", String.valueOf(wsPort));
            p2pServiceInfo = WifiP2pDnsSdServiceInfo.newInstance(P2P_INSTANCE + "-" + rideCode, P2P_REG_TYPE, txt);
            p2pManager.clearLocalServices(p2pChannel, new WifiP2pManager.ActionListener() {
                @Override public void onSuccess() {
                    try {
                        p2pManager.addLocalService(p2pChannel, p2pServiceInfo, null);
                    } catch (Throwable ignored) {}
                }
                @Override public void onFailure(int reason) {}
            });
            // If phone has no active Wi-Fi/Hotspot subnet IP, autonomously start Wi-Fi Direct group owner
            String existingLan = LanRadioService.getLocalIpv4Address();
            if (existingLan == null || existingLan.isEmpty()) {
                p2pManager.createGroup(p2pChannel, new WifiP2pManager.ActionListener() {
                    @Override public void onSuccess() {}
                    @Override public void onFailure(int reason) {}
                });
            }
        } catch (Throwable ignored) {}
    }

    @SuppressLint("MissingPermission")
    private void startP2pDiscovery() {
        if (p2pManager == null || p2pChannel == null || !hasNearbyPermission()) return;
        try {
            p2pManager.setDnsSdResponseListeners(
                    p2pChannel,
                    (instanceName, regType, srcDevice) -> {},
                    (fullDomainName, record, srcDevice) -> {
                        if (record == null || srcDevice == null) return;
                        String code = record.get("code");
                        if (code == null || code.isEmpty()) return;
                        if (!activeCode.isEmpty() && !activeCode.equals(code)) return;
                        connectP2pDevice(srcDevice);
                    }
            );
            p2pServiceRequest = WifiP2pDnsSdServiceRequest.newInstance();
            p2pManager.clearServiceRequests(p2pChannel, new WifiP2pManager.ActionListener() {
                @Override public void onSuccess() {
                    try {
                        p2pManager.addServiceRequest(p2pChannel, p2pServiceRequest, new WifiP2pManager.ActionListener() {
                            @Override public void onSuccess() {
                                try { p2pManager.discoverServices(p2pChannel, null); } catch (Throwable ignored) {}
                            }
                            @Override public void onFailure(int reason) {}
                        });
                    } catch (Throwable ignored) {}
                }
                @Override public void onFailure(int reason) {}
            });
            p2pManager.discoverPeers(p2pChannel, null);
        } catch (Throwable ignored) {}
    }

    @SuppressLint("MissingPermission")
    private void connectP2pDevice(WifiP2pDevice device) {
        if (p2pConnected || p2pManager == null || p2pChannel == null || !hasNearbyPermission()) return;
        if (device.deviceAddress == null || device.deviceAddress.equals(connectingAddress)) return;
        connectingAddress = device.deviceAddress;
        WifiP2pConfig cfg = new WifiP2pConfig();
        cfg.deviceAddress = device.deviceAddress;
        cfg.wps.setup = WpsInfo.PBC;
        try {
            p2pManager.connect(p2pChannel, cfg, new WifiP2pManager.ActionListener() {
                @Override public void onSuccess() {}
                @Override public void onFailure(int reason) { connectingAddress = ""; }
            });
        } catch (Throwable t) {
            connectingAddress = "";
        }
    }

    private void stopP2pDiscoveryOnly() {
        if (p2pManager == null || p2pChannel == null) return;
        try { p2pManager.stopPeerDiscovery(p2pChannel, null); } catch (Throwable ignored) {}
        try { p2pManager.clearServiceRequests(p2pChannel, null); } catch (Throwable ignored) {}
    }

    private void stopP2pAll() {
        stopP2pDiscoveryOnly();
        if (p2pManager == null || p2pChannel == null) return;
        try { p2pManager.clearLocalServices(p2pChannel, null); } catch (Throwable ignored) {}
        try { p2pManager.removeGroup(p2pChannel, null); } catch (Throwable ignored) {}
        p2pConnected = false;
        connectingAddress = "";
    }

    private void startNsdRegister(String rideCode, String callsign, int wsPort) {
        if (nsdManager == null || rideCode.isEmpty()) return;
        stopNsdRegister();
        try {
            NsdServiceInfo info = new NsdServiceInfo();
            String svcName = "MotoTalkie-" + rideCode;
            info.setServiceName(svcName);
            info.setServiceType(SERVICE_TYPE);
            info.setPort(wsPort);
            info.setAttribute("code", rideCode);
            info.setAttribute("name", callsign);
            nsdRegListener = new NsdManager.RegistrationListener() {
                @Override public void onServiceRegistered(NsdServiceInfo regInfo) { registeredNsdName = regInfo.getServiceName(); }
                @Override public void onRegistrationFailed(NsdServiceInfo serviceInfo, int errorCode) {}
                @Override public void onServiceUnregistered(NsdServiceInfo arg0) { registeredNsdName = null; }
                @Override public void onUnregistrationFailed(NsdServiceInfo serviceInfo, int errorCode) {}
            };
            nsdManager.registerService(info, NsdManager.PROTOCOL_DNS_SD, nsdRegListener);
        } catch (Throwable ignored) {}
    }

    private void stopNsdRegister() {
        if (nsdManager != null && nsdRegListener != null) {
            try { nsdManager.unregisterService(nsdRegListener); } catch (Throwable ignored) {}
            nsdRegListener = null;
            registeredNsdName = null;
        }
    }

    private void startNsdDiscovery() {
        if (nsdManager == null || nsdDiscListener != null) return;
        try {
            nsdDiscListener = new NsdManager.DiscoveryListener() {
                @Override public void onDiscoveryStarted(String regType) {}
                @Override public void onServiceFound(NsdServiceInfo service) {
                    if (!service.getServiceType().contains("_mototalkie")) return;
                    if (registeredNsdName != null && registeredNsdName.equals(service.getServiceName())) return;
                    try {
                        nsdManager.resolveService(service, new NsdManager.ResolveListener() {
                            @Override public void onResolveFailed(NsdServiceInfo serviceInfo, int errorCode) {}
                            @Override public void onServiceResolved(NsdServiceInfo resolved) {
                                InetAddress host = resolved.getHost();
                                if (host instanceof Inet4Address) {
                                    String ip = host.getHostAddress();
                                    String selfIp = LanRadioService.getLocalIpv4Address();
                                    if (ip != null && !ip.equals(selfIp)) {
                                        callback.onNearbyHostIp(ip, resolved.getPort(), "", resolved.getServiceName());
                                    }
                                }
                            }
                        });
                    } catch (Throwable ignored) {}
                }
                @Override public void onServiceLost(NsdServiceInfo service) {}
                @Override public void onDiscoveryStopped(String serviceType) {}
                @Override public void onStartDiscoveryFailed(String serviceType, int errorCode) { nsdDiscListener = null; }
                @Override public void onStopDiscoveryFailed(String serviceType, int errorCode) { nsdDiscListener = null; }
            };
            nsdManager.discoverServices(SERVICE_TYPE, NsdManager.PROTOCOL_DNS_SD, nsdDiscListener);
        } catch (Throwable ignored) {}
    }

    private void stopNsdDiscovery() {
        if (nsdManager != null && nsdDiscListener != null) {
            try { nsdManager.stopServiceDiscovery(nsdDiscListener); } catch (Throwable ignored) {}
            nsdDiscListener = null;
        }
    }
}
