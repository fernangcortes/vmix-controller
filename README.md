# OmniMix

OmniMix (formerly vMix Controller) is an advanced, custom web-based controller designed for live production environments. It provides a flexible, canvas-like interface for managing video switchers and cameras.

## Core Features

- **Free-form Canvas Layout**: Drag, drop, and resize widgets exactly where you need them.
- **vMix Integration (API & WebSocket)**: Direct commands to vMix API, supporting inputs, overlays (1-4), and real-time Tally (Program/Preview).
- **ATEM Integration**: Control Blackmagic ATEM switchers side-by-side with vMix, including Tally support.
- **PTZ Camera Control**: Built-in support for VISCA over IP (e.g., Datavideo PTC-140) with saveable presets and variable speed movement.
- **Live Video Preview**: 
  - Supports low-latency WebSocket video streams directly from network cameras.
  - (Experimental) NDI support for routing live monitors.
- **Persistence**: Automatically saves and loads your custom layout (`.json` export/import supported).

## Tech Stack Overview

### Frontend
- **React 18** + **TypeScript** + **Vite**
- **react-rnd**: Enables complex drag and resize functionality.
- **Lucide React**: Modern iconography.

### Backend (Python/Node.js)
- **vMix Proxy (`server.mjs`)**: Express server mediating communication with vMix and managing local proxy duties.
- **ATEM Gateway (`backend/atem_server.py`)**: Dedicated translation layer connecting the web frontend to physical ATEM hardware.
- **PTZ Controller (`backend/visca_controller.mjs` & `backend/test_ptz.py`)**: Handles the raw UDP/TCP VISCA commands for camera robotics.

## Getting Started

1.  Clone the repository or extract the project folder.
2.  Install frontend dependencies: `npm install`
3.  Start the development server: `npm run dev`
4.  Open the displayed URL in your browser (usually `http://localhost:5173`).
5.  *Optional*: Run backend services from the `backend/` folder if you need ATEM or PTZ integration.
