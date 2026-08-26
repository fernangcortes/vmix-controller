#!/usr/bin/env python3
"""
OmniMix - Microserviço de Auto-Tracking PTZ com IA YOLOv8 e Ingestão RTSP Zero-Latency
Threaded RTSP Frame Grabber para eliminar 100% de lag de buffer do OpenCV.
"""

import sys
import os
import time
import socket
import json
import threading
from http.server import HTTPServer, BaseHTTPRequestHandler
from urllib.parse import urlparse

# Configurações de baixa latência para OpenCV FFMPEG
os.environ["OPENCV_FFMPEG_CAPTURE_OPTIONS"] = "rtsp_transport;udp|fflags;nobuffer|flags;low_delay|max_delay;0"

import cv2
import torch
from ultralytics import YOLO

# ========== LEITOR RTSP MULTITHREAD DE ZERO LATÊNCIA ==========
class ZeroLatencyRTSPReader(threading.Thread):
    def __init__(self, rtsp_url):
        super().__init__(daemon=True)
        self.rtsp_url = rtsp_url
        self.cap = cv2.VideoCapture(rtsp_url, cv2.CAP_FFMPEG)
        self.ret = False
        self.frame = None
        self.lock = threading.Lock()
        self.running = True
        self.last_frame_time = time.time()
        self.start()

    def run(self):
        while self.running and self.cap.isOpened():
            ret, frame = self.cap.read()
            if ret:
                with self.lock:
                    self.frame = frame
                    self.ret = True
                    self.last_frame_time = time.time()
            else:
                time.sleep(0.01)

    def get_latest_frame(self):
        with self.lock:
            if self.ret and self.frame is not None:
                return True, self.frame.copy()
            return False, None

    def is_healthy(self):
        return (time.time() - self.last_frame_time) < 3.0

    def stop(self):
        self.running = False
        if self.cap and self.cap.isOpened():
            self.cap.release()

# ========== ESTADO GLOBAL DO TRACKER ==========
state_lock = threading.Lock()
is_tracking = False
tracker_thread = None
stop_event = threading.Event()

current_status = {
    "running": False,
    "fps": 0.0,
    "box": None,
    "moving": False,
    "panSpeed": 0,
    "device": "cuda" if torch.cuda.is_available() else "cpu",
    "deviceName": torch.cuda.get_device_name(0) if torch.cuda.is_available() else "CPU Multithread",
    "cameraIp": "192.168.5.163",
    "error": None
}

# Carrega modelo YOLOv8
device = "cuda" if torch.cuda.is_available() else "cpu"
print(f"[YOLOv8 Tracker] Carregando modelo yolov8n.pt no dispositivo: {device.upper()}...")
model = YOLO("yolov8n.pt")
print(f"[YOLOv8 Tracker] Modelo pronto!")

# ========== LOOP DE RASTREAMENTO PTZ ==========
def tracking_worker(camera_ip, rtsp_url, deadzone_x, mode, pan_invert, tilt_invert):
    global is_tracking, current_status
    print(f"[Tracker Worker] Conectando ao RTSP (Zero-Latency): {rtsp_url}...")

    reader = ZeroLatencyRTSPReader(rtsp_url)
    time.sleep(0.5)

    if not reader.ret:
        # Tenta URL alternativa
        reader.stop()
        alt_url = f"rtsp://{camera_ip}/live/av0"
        print(f"[Tracker Worker] Tentando RTSP alternativo: {alt_url}...")
        reader = ZeroLatencyRTSPReader(alt_url)
        time.sleep(0.5)
        if not reader.ret:
            reader.stop()
            with state_lock:
                current_status["error"] = f"Não foi possível abrir RTSP: {rtsp_url}"
                current_status["running"] = False
                is_tracking = False
            return

    sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    seq = 1

    def send_visca_raw(p_spd, t_spd, p_dir, t_dir):
        nonlocal seq
        visca_payload = bytes([0x81, 0x01, 0x06, 0x01, p_spd, t_spd, p_dir, t_dir, 0xFF])
        header = bytes([0x01, 0x00, 0x00, len(visca_payload)]) + seq.to_bytes(4, byteorder='big')
        packet = header + visca_payload
        seq = (seq + 1) & 0xFFFFFFFF
        try:
            sock.sendto(packet, (camera_ip, 52381))
        except Exception:
            pass

    def stop_ptz():
        send_visca_raw(0x01, 0x01, 0x03, 0x03)

    is_pan_moving = False
    last_pan_dir = 0
    pan_cooldown_until = 0.0

    # Deadzone
    deadzone_half = deadzone_x / 2.0
    inner_half = (deadzone_x * 0.40) / 2.0

    fps_count = 0
    fps_start = time.time()
    current_fps = 0.0
    prev_target_x = 0.50

    with state_lock:
        current_status["running"] = True
        current_status["error"] = None

    print(f"[Tracker Worker] Rastreamento em execução para câmera {camera_ip}!")

    try:
        while not stop_event.is_set():
            ret, frame = reader.get_latest_frame()
            if not ret or frame is None:
                time.sleep(0.01)
                continue

            fps_count += 1
            now = time.time()
            if now - fps_start >= 1.0:
                current_fps = fps_count / (now - fps_start)
                fps_count = 0
                fps_start = now

            # Inferência rápida no frame atualizado em tempo real
            small_frame = cv2.resize(frame, (640, 360))
            results = model(small_frame, classes=[0], conf=0.25, verbose=False, device=device)

            target_box = None
            if results and len(results) > 0 and results[0].boxes and len(results[0].boxes) > 0:
                boxes = results[0].boxes
                best_score = -1.0
                for box in boxes:
                    x1, y1, x2, y2 = box.xyxy[0].tolist()
                    cx = (x1 + x2) / 2.0 / 640.0
                    cy = (y1 + y2) / 2.0 / 360.0
                    bw = (x2 - x1) / 640.0
                    bh = (y2 - y1) / 360.0
                    conf = float(box.conf[0])

                    dist_from_prev = abs(cx - prev_target_x)
                    score = conf * (1.0 - dist_from_prev * 0.8)
                    if score > best_score:
                        best_score = score
                        target_box = {
                            "x": x1 / 640.0,
                            "y": y1 / 360.0,
                            "w": bw,
                            "h": bh,
                            "conf": round(conf, 2)
                        }

            pan_dir = 0
            pan_spd = 0

            if target_box:
                anchor_x = target_box["x"] + target_box["w"] / 2.0
                prev_target_x = anchor_x
                diff_x = anchor_x - 0.50

                if now >= pan_cooldown_until:
                    if not is_pan_moving:
                        # Em repouso: só acorda se a pessoa cruzar a Deadzone externa
                        if abs(diff_x) > deadzone_half:
                            is_pan_moving = True
                            pan_dir = 1 if diff_x > 0 else -1
                            if pan_invert:
                                pan_dir = -pan_dir
                            last_pan_dir = pan_dir
                    else:
                        # Em movimento: freia quando a pessoa chega no centro (Deadzone interna)
                        if abs(diff_x) <= inner_half:
                            is_pan_moving = False
                            last_pan_dir = 0
                            pan_cooldown_until = now + 0.30
                            stop_ptz()
                            pan_dir = 0
                        else:
                            pan_dir = 1 if diff_x > 0 else -1
                            if pan_invert:
                                pan_dir = -pan_dir
                            if pan_dir != last_pan_dir and last_pan_dir != 0:
                                is_pan_moving = False
                                last_pan_dir = 0
                                pan_cooldown_until = now + 0.25
                                stop_ptz()
                                pan_dir = 0
                            else:
                                last_pan_dir = pan_dir

                    if pan_dir != 0:
                        raw_dist = abs(diff_x) - inner_half
                        # Velocidade proporcional fluida: de 4 a 14
                        pan_spd = min(14, max(4, int(raw_dist * 60)))
                        p_d = 0x02 if pan_dir > 0 else 0x01
                        send_visca_raw(pan_spd, 1, p_d, 0x03)

                with state_lock:
                    current_status["box"] = target_box
                    current_status["moving"] = is_pan_moving
                    current_status["panSpeed"] = pan_spd
                    current_status["fps"] = round(current_fps, 1)

            else:
                if is_pan_moving:
                    is_pan_moving = False
                    last_pan_dir = 0
                    pan_cooldown_until = now + 0.20
                    stop_ptz()

                with state_lock:
                    current_status["box"] = None
                    current_status["moving"] = False
                    current_status["panSpeed"] = 0
                    current_status["fps"] = round(current_fps, 1)

    except Exception as e:
        print(f"[Tracker Worker Error]: {e}")
        with state_lock:
            current_status["error"] = str(e)
    finally:
        stop_ptz()
        reader.stop()
        sock.close()
        with state_lock:
            current_status["running"] = False
            current_status["box"] = None
            current_status["moving"] = False
        print("[Tracker Worker] Finalizado.")

# ========== HTTP SERVER (PORTA 5055) ==========
class TrackerRequestHandler(BaseHTTPRequestHandler):
    def _set_headers(self, status=200):
        self.send_response(status)
        self.send_header('Content-type', 'application/json')
        self.send_header('Access-Control-Allow-Origin', '*')
        self.send_header('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
        self.send_header('Access-Control-Allow-Headers', 'Content-Type')
        self.end_headers()

    def do_OPTIONS(self):
        self._set_headers(200)

    def do_GET(self):
        parsed_path = urlparse(self.path).path
        if parsed_path == '/status' or parsed_path == '/api/ptz/auto-track/status':
            with state_lock:
                data = dict(current_status)
            self._set_headers(200)
            self.wfile.write(json.dumps(data).encode('utf-8'))
        elif parsed_path == '/health':
            self._set_headers(200)
            self.wfile.write(json.dumps({"status": "ok"}).encode('utf-8'))
        else:
            self._set_headers(404)
            self.wfile.write(json.dumps({"error": "Not found"}).encode('utf-8'))

    def do_POST(self):
        global is_tracking, tracker_thread, stop_event
        parsed_path = urlparse(self.path).path
        content_len = int(self.headers.get('Content-Length', 0))
        post_body = self.rfile.read(content_len) if content_len > 0 else b'{}'
        
        try:
            params = json.loads(post_body.decode('utf-8')) if post_body else {}
        except Exception:
            params = {}

        if parsed_path == '/start' or parsed_path == '/api/ptz/auto-track/start':
            camera_ip = params.get('ip', '192.168.5.163')
            rtsp_url = params.get('rtspUrl', f'rtsp://{camera_ip}:554/live/av0')
            deadzone_x = float(params.get('deadzone', 0.14))
            mode = params.get('mode', 'pan_only')
            pan_invert = bool(params.get('panInvert', False))
            tilt_invert = bool(params.get('tiltInvert', False))

            if is_tracking:
                stop_event.set()
                if tracker_thread:
                    tracker_thread.join(timeout=1.0)

            stop_event.clear()
            is_tracking = True
            tracker_thread = threading.Thread(
                target=tracking_worker,
                args=(camera_ip, rtsp_url, deadzone_x, mode, pan_invert, tilt_invert),
                daemon=True
            )
            tracker_thread.start()

            self._set_headers(200)
            self.wfile.write(json.dumps({"status": "started", "cameraIp": camera_ip, "rtsp": rtsp_url}).encode('utf-8'))

        elif parsed_path == '/stop' or parsed_path == '/api/ptz/auto-track/stop':
            if is_tracking:
                stop_event.set()
                if tracker_thread:
                    tracker_thread.join(timeout=1.0)
                is_tracking = False

            self._set_headers(200)
            self.wfile.write(json.dumps({"status": "stopped"}).encode('utf-8'))
        else:
            self._set_headers(404)
            self.wfile.write(json.dumps({"error": "Not found"}).encode('utf-8'))

    def log_message(self, format, *args):
        pass

def run_server(port=5055):
    server = HTTPServer(('0.0.0.0', port), TrackerRequestHandler)
    print(f"==================================================")
    print(f" 🚀 OmniMix YOLOv8 PTZ Tracking Server")
    print(f" 📡 HTTP API: http://localhost:{port}")
    print(f"==================================================")
    server.serve_forever()

if __name__ == "__main__":
    port = 5055
    if len(sys.argv) > 1 and sys.argv[1].isdigit():
        port = int(sys.argv[1])
    run_server(port)
