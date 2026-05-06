# OmniMix (vMix & ATEM Controller)

![OmniMix](https://img.shields.io/badge/Status-Production-success) ![Docker](https://img.shields.io/badge/Docker-Ready-blue) ![NodeJS](https://img.shields.io/badge/Node.js-Express-green) ![Python](https://img.shields.io/badge/Python-FastAPI-yellow)

OmniMix (formerly vMix Controller) is an advanced, modular web-based controller designed for live broadcast and production environments. It provides a robust, free-form interface to control **vMix**, **Blackmagic ATEM Switchers**, and **PTZ Cameras (VISCA)** all from a single unified Canvas.

## 🚀 Core Features

- **Free-form Canvas Layout**: Drag, drop, resize, and position production widgets exactly where you need them.
- **Unified Switcher Engine (Hybrid Cuts)**: Syncs cuts between vMix and physical ATEM hardware simultaneously.
- **vMix Integration (API & WebSocket)**: Direct API commands to vMix, supporting Input control, Overlays (1-4), dynamic Snapshots, and real-time Tally sync (Program/Preview).
- **ATEM Hardware Control**: Direct Python-based integration with Blackmagic ATEM hardware over UDP.
- **PTZ Camera Control (VISCA over IP)**: Pan, Tilt, Zoom, Iris, Focus, White Balance, and save/recall Presets for robotic cameras (e.g., Datavideo PTC-140).
- **RTSP Live Video Preview**: Built-in FFmpeg proxy server capable of fetching live RTSP streams and serving them natively as low-latency `MJPEG` inside the browser without WebRTC complexity.
- **Persistence**: Automatically saves your custom layout configurations. Supports `.json` export and import for transferring between production rigs.

---

## 🏗️ Architecture & Tech Stack

OmniMix is designed as a modern **Microservices Ecosystem** orchestrated by Docker.

### 1. Frontend (React 18 + Vite)
- **TypeScript & React**: Ensures a robust and highly responsive User Interface.
- **react-rnd**: Enables complex drag-and-drop workspace manipulation.
- **Lucide React**: Crisp iconography for professional broadcast buttons.

### 2. Node.js Middleware (`vmix-controller-be`)
Acts as the central router and proxy layer. Built with **Express**, it has been modularized in the `routes/` directory for high maintainability:
- `/api/vmix`: Fast-polling XML cache and snapshot generators.
- `/api/atem`: REST bridge communicating to the local Python container.
- `/api/ptz`: UDP Visca Packet generator for direct camera IP commands.
- `/api/rtsp`: Native FFmpeg child-process manager for live video encoding.
- `/api/hybrid/cut`: Simultaneous hardware and software switcher trigger.

### 3. Python Backend (`vmix-atem-be`)
- **FastAPI / Uvicorn**: Lightweight service communicating to physical ATEMs via the **PyATEMMax** UDP library. Runs seamlessly isolated to prevent memory leaks during intense switching.

---

## ⚙️ Requirements

1. **Docker Desktop** (Recommended for stability).
2. Or native **Node.js (v20+)**, **Python (v3.11+)**, and **FFmpeg** (installed and added to system PATH).
3. Access to a local network where the **vMix Host** (port 8088), the **ATEM Switcher**, and **PTZ Cameras** are accessible.

---

## 🛠️ Quick Start (Dockerized)

The easiest and most reliable way to run OmniMix is using Docker Compose.

1. **Clone the repository:**
   ```bash
   git clone https://github.com/your-username/vmix-controller.git
   cd vmix-controller
   ```

2. **Configure your Network (`.env`):**
   Create or edit the `.env` file at the root of the project to match your studio's network addresses:
   ```env
   ATEM_IP=10.90.1.210
   VMIX_IP=host.docker.internal:8088
   ```

3. **Start the Production Environment:**
   ```bash
   docker compose up --build -d
   ```

4. **Access the Interface:**
   Open your browser and navigate to: `http://localhost:5175`

---

## 📂 Project Structure

- `src/` — React frontend application and UI components.
- `routes/` — Modular Express.js routers for the Node Middleware.
- `backend/` — Python API (FastAPI) specifically dedicated to the ATEM UDP library.
- `docs/` — Manuals, architecture details, troubleshooting guides, and session logs.
- `experiments/` — Sandbox scripts and prototypes. Safe space for AI Agents to experiment without breaking Core functionalities.
- `legacy/` — Old iterations of the code, kept exclusively for historical reference.
- `scripts/` — Startup bat/sh scripts for non-Docker environments.

---

## 📝 For AI Agents and Contributors

- **Configuration:** ALL environment variables and IP bindings must be driven by the root `.env` file. Do not hardcode IPs in `server.mjs` or `backend/atem_server.py`.
- **Modifying Core:** If modifying the `routes/` or backend scripts, ensure you respect the dependency separation.
- **Log inspection:** When debugging networking, rely heavily on Docker logs (`docker compose logs -f`) before assuming script errors, as UDP and Docker subnets on Windows can be restrictive. Consult `docs/README-troubleshooting-network.md` for known patterns.
