use base64::Engine as _;
use serde::Serialize;
use sha1::{Digest, Sha1};
use socket2::{Domain, Protocol, Socket, Type};
use std::io::{Read, Write};
use std::net::{Ipv4Addr, SocketAddr, SocketAddrV4, TcpListener, TcpStream, UdpSocket};
use std::sync::{
    atomic::{AtomicBool, AtomicU16, AtomicU64, Ordering},
    mpsc::{self, SyncSender},
    Arc, Mutex,
};
use std::thread;
use tauri::{AppHandle, Emitter, State};
use tauri_plugin_notification::NotificationExt;

const UDP_PORT: u16 = 45821;
const WS_PORT: u16 = 45822;
const MULTICAST_ADDR: Ipv4Addr = Ipv4Addr::new(239, 255, 42, 99);

struct WsClient {
    id: u64,
    stream: TcpStream,
}

struct LanRadioState {
    running: Arc<AtomicBool>,
    ws_port: Arc<AtomicU16>,
    ws_clients: Arc<Mutex<Vec<WsClient>>>,
    tx_outbound: SyncSender<String>,
}

impl Default for LanRadioState {
    fn default() -> Self {
        let ws_clients: Arc<Mutex<Vec<WsClient>>> = Arc::new(Mutex::new(Vec::new()));
        let clients_bg = ws_clients.clone();
        let (tx_outbound, rx_outbound) = mpsc::sync_channel::<String>(128);
        thread::spawn(move || {
            let udp_sock = UdpSocket::bind("0.0.0.0:0").ok().map(|s| {
                let _ = s.set_broadcast(true);
                s
            });
            while let Ok(json) = rx_outbound.recv() {
                broadcast_to_ws(&clients_bg, &json, None);
                if json.contains("\"type\":\"WS_VOICE\"") {
                    continue;
                }
                if let Some(ref sock) = udp_sock {
                    let bytes = json.as_bytes();
                    let _ = sock.send_to(bytes, SocketAddr::from(([127, 0, 0, 1], UDP_PORT)));
                    let _ = sock.send_to(bytes, SocketAddr::from(([255, 255, 255, 255], UDP_PORT)));
                    let _ = sock.send_to(bytes, SocketAddr::new(MULTICAST_ADDR.into(), UDP_PORT));
                    for ip_str in enumerate_local_ipv4s() {
                        if let Ok(ip) = ip_str.parse::<Ipv4Addr>() {
                            let octets = ip.octets();
                            let subnet_bcast = Ipv4Addr::new(octets[0], octets[1], octets[2], 255);
                            let _ = sock.send_to(bytes, SocketAddr::new(subnet_bcast.into(), UDP_PORT));
                        }
                    }
                }
            }
        });
        Self {
            running: Arc::new(AtomicBool::new(false)),
            ws_port: Arc::new(AtomicU16::new(WS_PORT)),
            ws_clients,
            tx_outbound,
        }
    }
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct LanStartResponse {
    lan_ip: String,
    ws_port: u16,
}

fn enumerate_local_ipv4s() -> Vec<String> {
    let mut found: Vec<String> = Vec::new();
    #[cfg(target_os = "windows")]
    {
        use std::os::windows::process::CommandExt;
        if let Ok(output) = std::process::Command::new("ipconfig")
            .creation_flags(0x0800_0000)
            .output()
        {
            let text = String::from_utf8_lossy(&output.stdout);
            for line in text.lines() {
                let lower = line.to_ascii_lowercase();
                if lower.contains("ipv4") || lower.contains("ip address") {
                    if let Some((_, rhs)) = line.split_once(':') {
                        let candidate = rhs
                            .trim()
                            .trim_end_matches("(Preferred)")
                            .trim()
                            .to_string();
                        if let Ok(ip) = candidate.parse::<Ipv4Addr>() {
                            if !ip.is_loopback() && !ip.is_link_local() && !found.contains(&candidate) {
                                // Prioritize hotspot/LAN 192.168.x.x first, then 172.20.10.x / 10.x.x.x
                                if candidate.starts_with("192.168.") {
                                    found.insert(0, candidate);
                                } else {
                                    found.push(candidate);
                                }
                            }
                        }
                    }
                }
            }
        }
    }
    let probes = [
        "192.168.43.1:80",
        "172.20.10.1:80",
        "192.168.137.1:80",
        "192.168.1.1:80",
        "192.168.0.1:80",
        "10.0.0.1:80",
        "8.8.8.8:80",
    ];
    for target in probes {
        if let Ok(sock) = UdpSocket::bind("0.0.0.0:0") {
            if sock.connect(target).is_ok() {
                if let Ok(addr) = sock.local_addr() {
                    let ip = addr.ip().to_string();
                    if ip != "0.0.0.0" && !ip.starts_with("127.") && !ip.starts_with("169.254.") && !found.contains(&ip) {
                        found.push(ip);
                    }
                }
            }
        }
    }
    found
}

fn detect_lan_ipv4() -> String {
    enumerate_local_ipv4s().into_iter().next().unwrap_or_default()
}

fn spawn_subnet_probe(app: AppHandle, running: Arc<AtomicBool>) {
    static PROBE_IN_FLIGHT: AtomicBool = AtomicBool::new(false);
    if PROBE_IN_FLIGHT
        .compare_exchange(false, true, Ordering::SeqCst, Ordering::SeqCst)
        .is_err()
    {
        return;
    }
    thread::spawn(move || {
        let local_ips = enumerate_local_ipv4s();
        for my_ip in &local_ips {
            if !running.load(Ordering::Relaxed) {
                break;
            }
            let Ok(parsed) = my_ip.parse::<Ipv4Addr>() else {
                continue;
            };
            let [a, b, c, self_last] = parsed.octets();
            let prefix = format!("{a}.{b}.{c}.");
            let mut batch = Vec::new();
            // Order gateway .1 first then 2..254 for rapid hotspot discovery
            let mut octets: Vec<u8> = vec![1];
            for o in 2u8..=254u8 {
                if o != self_last {
                    octets.push(o);
                }
            }
            for o in octets {
                if o == self_last {
                    continue;
                }
                let target_ip = format!("{prefix}{o}");
                let app_c = app.clone();
                let run_c = running.clone();
                batch.push(thread::spawn(move || {
                    if !run_c.load(Ordering::Relaxed) {
                        return;
                    }
                    for port in [WS_PORT, 8080u16] {
                        let addr = SocketAddr::new(
                            target_ip.parse::<Ipv4Addr>().unwrap_or(Ipv4Addr::LOCALHOST).into(),
                            port,
                        );
                        if TcpStream::connect_timeout(&addr, std::time::Duration::from_millis(220)).is_ok() {
                            let evt = format!(
                                "{{\"type\":\"PROBE_HOST_FOUND\",\"lanIp\":\"{}\",\"wsPort\":{}}}",
                                target_ip, port
                            );
                            let _ = app_c.emit("lan-packet", evt);
                        }
                    }
                }));
                if batch.len() >= 32 {
                    for h in batch.drain(..) {
                        let _ = h.join();
                    }
                }
            }
            for h in batch {
                let _ = h.join();
            }
        }
        PROBE_IN_FLIGHT.store(false, Ordering::SeqCst);
    });
}

fn bind_reusable_udp_socket(port: u16) -> std::io::Result<UdpSocket> {
    let socket = Socket::new(Domain::IPV4, Type::DGRAM, Some(Protocol::UDP))?;
    socket.set_reuse_address(true)?;
    socket.set_broadcast(true)?;
    let addr = SocketAddrV4::new(Ipv4Addr::UNSPECIFIED, port);
    socket.bind(&addr.into())?;
    Ok(socket.into())
}

fn send_ws_text_frame(stream: &mut TcpStream, text: &str) -> std::io::Result<()> {
    let payload = text.as_bytes();
    let mut frame = Vec::with_capacity(payload.len() + 10);
    frame.push(0x81);
    let len = payload.len();
    if len < 126 {
        frame.push(len as u8);
    } else if len < 65536 {
        frame.push(126);
        frame.extend_from_slice(&(len as u16).to_be_bytes());
    } else {
        frame.push(127);
        frame.extend_from_slice(&(len as u64).to_be_bytes());
    }
    frame.extend_from_slice(payload);
    stream.write_all(&frame)?;
    stream.flush()
}

fn broadcast_to_ws(clients: &Arc<Mutex<Vec<WsClient>>>, text: &str, exclude_id: Option<u64>) {
    if let Ok(mut guard) = clients.lock() {
        guard.retain_mut(|client| {
            if Some(client.id) == exclude_id {
                return true;
            }
            send_ws_text_frame(&mut client.stream, text).is_ok()
        });
    }
}

fn handle_ws_connection(
    mut stream: TcpStream,
    app: AppHandle,
    clients: Arc<Mutex<Vec<WsClient>>>,
    running: Arc<AtomicBool>,
) {
    static NEXT_WS_ID: AtomicU64 = AtomicU64::new(1);
    let _ = stream.set_read_timeout(Some(std::time::Duration::from_secs(3)));
    let mut buf = [0u8; 4096];
    let n = match stream.read(&mut buf) {
        Ok(n) if n > 0 => n,
        _ => return,
    };
    let req = String::from_utf8_lossy(&buf[..n]);
    let key = req.lines().find_map(|line| {
        let lower = line.to_ascii_lowercase();
        if lower.starts_with("sec-websocket-key:") {
            Some(line[18..].trim().to_string())
        } else {
            None
        }
    });

    let Some(ws_key) = key else {
        let body = r#"{"app":"Moto Talkie","status":"ready","ws":true}"#;
        let resp = format!(
            "HTTP/1.1 200 OK\r\nContent-Type: application/json\r\nAccess-Control-Allow-Origin: *\r\nContent-Length: {}\r\n\r\n{}",
            body.len(),
            body
        );
        let _ = stream.write_all(resp.as_bytes());
        return;
    };

    let mut hasher = Sha1::new();
    hasher.update(format!("{ws_key}258EAFA5-E914-47DA-95CA-C5AB0DC85B11").as_bytes());
    let accept = base64::engine::general_purpose::STANDARD.encode(hasher.finalize());
    let handshake = format!(
        "HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: {accept}\r\n\r\n"
    );
    if stream.write_all(handshake.as_bytes()).is_err() {
        return;
    }

    let client_id = NEXT_WS_ID.fetch_add(1, Ordering::Relaxed);
    let _ = stream.set_read_timeout(None);
    if let Ok(cloned) = stream.try_clone() {
        let _ = cloned.set_write_timeout(Some(std::time::Duration::from_millis(120)));
        if let Ok(mut guard) = clients.lock() {
            guard.push(WsClient {
                id: client_id,
                stream: cloned,
            });
        }
    }

    let mut header = [0u8; 2];
    while running.load(Ordering::Relaxed) {
        if stream.read_exact(&mut header).is_err() {
            break;
        }
        let opcode = header[0] & 0x0F;
        if opcode == 0x8 {
            break;
        }
        let masked = (header[1] & 0x80) != 0;
        let mut len = (header[1] & 0x7F) as u64;
        if len == 126 {
            let mut ext = [0u8; 2];
            if stream.read_exact(&mut ext).is_err() {
                break;
            }
            len = u16::from_be_bytes(ext) as u64;
        } else if len == 127 {
            let mut ext = [0u8; 8];
            if stream.read_exact(&mut ext).is_err() {
                break;
            }
            len = u64::from_be_bytes(ext);
        }
        if len > 1_048_576 {
            break;
        }
        let mut mask = [0u8; 4];
        if masked && stream.read_exact(&mut mask).is_err() {
            break;
        }
        let mut payload = vec![0u8; len as usize];
        if stream.read_exact(&mut payload).is_err() {
            break;
        }
        if masked {
            for (i, b) in payload.iter_mut().enumerate() {
                *b ^= mask[i % 4];
            }
        }
        if opcode == 0x9 {
            let mut pong = Vec::with_capacity(payload.len().min(125) + 2);
            pong.push(0x8A);
            let p_len = payload.len().min(125);
            pong.push(p_len as u8);
            pong.extend_from_slice(&payload[..p_len]);
            let _ = stream.write_all(&pong);
        } else if opcode == 0x1 {
            if let Ok(text) = String::from_utf8(payload) {
                let _ = app.emit("lan-packet", text.clone());
                broadcast_to_ws(&clients, &text, Some(client_id));
            }
        }
    }
    if let Ok(mut guard) = clients.lock() {
        guard.retain(|c| c.id != client_id);
    }
}

#[tauri::command]
fn start_lan_radio(
    app: AppHandle,
    state: State<'_, LanRadioState>,
    mode: String,
    _callsign: String,
    _peer_id: String,
    _ride_code: String,
) -> Result<LanStartResponse, String> {
    let lan_ip = detect_lan_ipv4();
    if mode == "SCAN" || mode == "CLIENT" {
        spawn_subnet_probe(app.clone(), state.running.clone());
    }
    if state
        .running
        .compare_exchange(false, true, Ordering::SeqCst, Ordering::SeqCst)
        .is_ok()
    {
        let running_udp = state.running.clone();
        let app_udp = app.clone();
        thread::spawn(move || {
            if let Ok(sock) = bind_reusable_udp_socket(UDP_PORT) {
                let _ = sock.join_multicast_v4(&MULTICAST_ADDR, &Ipv4Addr::UNSPECIFIED);
                let _ = sock.set_read_timeout(Some(std::time::Duration::from_millis(500)));
                let mut buf = [0u8; 65535];
                while running_udp.load(Ordering::Relaxed) {
                    if let Ok((len, _src)) = sock.recv_from(&mut buf) {
                        if let Ok(text) = std::str::from_utf8(&buf[..len]) {
                            let _ = app_udp.emit("lan-packet", text.to_string());
                        }
                    }
                }
            }
        });

        let running_ws = state.running.clone();
        let clients_ws = state.ws_clients.clone();
        let app_ws = app.clone();
        let ws_port_ref = state.ws_port.clone();
        thread::spawn(move || {
            // Dedicated port 45822 so Windows exe never collides with server.js on port 8080
            if let Ok(listener) = TcpListener::bind(SocketAddr::from(([0, 0, 0, 0], WS_PORT))) {
                ws_port_ref.store(WS_PORT, Ordering::SeqCst);
                let _ = listener.set_nonblocking(true);
                while running_ws.load(Ordering::Relaxed) {
                    match listener.accept() {
                        Ok((stream, _)) => {
                            let _ = stream.set_nonblocking(false);
                            let app_c = app_ws.clone();
                            let clients_c = clients_ws.clone();
                            let run_c = running_ws.clone();
                            thread::spawn(move || handle_ws_connection(stream, app_c, clients_c, run_c));
                        }
                        Err(_) => thread::sleep(std::time::Duration::from_millis(60)),
                    }
                }
            }
        });
    }

    // Give TCP bind a brief moment on first start so ws_port reflects actual bound port
    thread::sleep(std::time::Duration::from_millis(30));

    Ok(LanStartResponse {
        lan_ip,
        ws_port: state.ws_port.load(Ordering::SeqCst),
    })
}

#[tauri::command]
fn stop_lan_radio(state: State<'_, LanRadioState>) {
    state.running.store(false, Ordering::SeqCst);
}

#[tauri::command]
fn send_lan_packet(state: State<'_, LanRadioState>, json: String) {
    let _ = state.tx_outbound.try_send(json);
}

#[tauri::command]
fn show_windows_notification(app: AppHandle, title: String, body: String, _kind: String) {
    let _ = app
        .notification()
        .builder()
        .title(&title)
        .body(&body)
        .show();
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_notification::init())
        .manage(LanRadioState::default())
        .invoke_handler(tauri::generate_handler![
            start_lan_radio,
            stop_lan_radio,
            send_lan_packet,
            show_windows_notification
        ])
        .run(tauri::generate_context!())
        .expect("error while running Moto Talkie desktop application");
}
