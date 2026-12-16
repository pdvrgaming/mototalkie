import Foundation
import Capacitor
import Network
import AVFoundation
import UserNotifications

@objc(LanRadioPlugin)
public class LanRadioPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "LanRadioPlugin"
    public let jsName = "LanRadio"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "startService", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "stopService", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "sendPacket", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "sendNotification", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "getNetworkInfo", returnType: CAPPluginReturnPromise)
    ]

    private var udpListener: NWListener?
    private var udpPort: UInt16 = 45821
    private var broadcastFd: Int32 = -1

    @objc func startService(_ call: CAPPluginCall) {
        let portVal = call.getInt("udpPort") ?? 45821
        udpPort = UInt16(portVal)
        configureAudioSession()
        startUdpSocket()
        call.resolve([
            "started": true,
            "lanIp": getLocalIPv4(),
            "wsPort": call.getInt("wsPort") ?? 8080
        ])
    }

    @objc func stopService(_ call: CAPPluginCall) {
        udpListener?.cancel()
        udpListener = nil
        if broadcastFd >= 0 {
            close(broadcastFd)
            broadcastFd = -1
        }
        call.resolve()
    }

    @objc func sendPacket(_ call: CAPPluginCall) {
        guard let json = call.getString("json"), let data = json.data(using: .utf8) else {
            call.resolve()
            return
        }
        if broadcastFd < 0 {
            broadcastFd = socket(AF_INET, SOCK_DGRAM, IPPROTO_UDP)
            var yes: Int32 = 1
            setsockopt(broadcastFd, SOL_SOCKET, SO_BROADCAST, &yes, socklen_t(MemoryLayout<Int32>.size))
        }
        var addr = sockaddr_in()
        addr.sin_family = sa_family_t(AF_INET)
        addr.sin_port = udpPort.bigEndian
        addr.sin_addr.s_addr = INADDR_BROADCAST.bigEndian
        data.withUnsafeBytes { ptr in
            if let base = ptr.baseAddress {
                withUnsafePointer(to: &addr) { addrPtr in
                    addrPtr.withMemoryRebound(to: sockaddr.self, capacity: 1) { sa in
                        sendto(broadcastFd, base, data.count, 0, sa, socklen_t(MemoryLayout<sockaddr_in>.size))
                    }
                }
            }
        }
        call.resolve()
    }

    @objc func sendNotification(_ call: CAPPluginCall) {
        let title = call.getString("title") ?? "Moto Talkie"
        let body = call.getString("body") ?? ""
        let content = UNMutableNotificationContent()
        content.title = title
        content.body = body
        content.sound = .default
        let req = UNNotificationRequest(identifier: UUID().uuidString, content: content, trigger: nil)
        UNUserNotificationCenter.current().add(req)
        call.resolve()
    }

    @objc func getNetworkInfo(_ call: CAPPluginCall) {
        let ip = getLocalIPv4()
        call.resolve(["lanIp": ip, "isWifiOrHotspot": !ip.isEmpty])
    }

    private func configureAudioSession() {
        let session = AVAudioSession.sharedInstance()
        try? session.setCategory(.playAndRecord, mode: .voiceChat, options: [.allowBluetooth, .allowBluetoothA2DP, .defaultToSpeaker])
        try? session.setActive(true)
    }

    private func startUdpSocket() {
        if udpListener != nil { return }
        guard let port = NWEndpoint.Port(rawValue: udpPort) else { return }
        let params = NWParameters.udp
        params.allowLocalEndpointReuse = true
        if let listener = try? NWListener(using: params, on: port) {
            listener.newConnectionHandler = { [weak self] conn in
                conn.start(queue: .global())
                conn.receiveMessage { data, _, _, _ in
                    if let d = data, let json = String(data: d, encoding: .utf8) {
                        self?.notifyListeners("lanPacket", data: ["json": json])
                    }
                    conn.cancel()
                }
            }
            listener.start(queue: .global())
            udpListener = listener
        }
    }

    private func getLocalIPv4() -> String {
        var address = ""
        var ifaddr: UnsafeMutablePointer<ifaddrs>?
        if getifaddrs(&ifaddr) == 0, let first = ifaddr {
            var ptr: UnsafeMutablePointer<ifaddrs>? = first
            while let cur = ptr {
                let flags = Int32(cur.pointee.ifa_flags)
                if (flags & IFF_UP) != 0 && (flags & IFF_LOOPBACK) == 0,
                   let sa = cur.pointee.ifa_addr, sa.pointee.sa_family == UInt8(AF_INET) {
                    var host = [CChar](repeating: 0, count: Int(NI_MAXHOST))
                    getnameinfo(sa, socklen_t(sa.pointee.sa_len), &host, socklen_t(host.count), nil, 0, NI_NUMERICHOST)
                    address = String(cString: host)
                    break
                }
                ptr = cur.pointee.ifa_next
            }
            freeifaddrs(ifaddr)
        }
        return address
    }
}
