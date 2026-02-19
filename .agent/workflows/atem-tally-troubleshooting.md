---
description: Troubleshooting ATEM tally colors not updating in frontend
---

# ATEM Tally Colors Not Updating - Troubleshooting Guide

## Problem
ATEM buttons on the vMix Controller site show static tally colors (e.g., Camera 6 always green, Camera 7 always red) even when switching cameras on the physical ATEM device.

## Root Cause
The Python ATEM server (`backend/atem_server.py`) was returning cached/stale data from PyATEMMax instead of live state.

## Solution Steps

### 1. Test ATEM State Endpoint
```powershell
# Check if state is updating
Invoke-WebRequest -Uri "http://127.0.0.1:8000/state" -UseBasicParsing | Select-Object -ExpandProperty Content
# Wait, switch camera on ATEM, then run again
# If values stay the same, server is returning stale data
```

### 2. Restart ATEM Python Server
The most common fix is simply restarting the ATEM server:
```powershell
# Stop any running atem_server.py processes
# Then restart:
python backend/atem_server.py
```

### 3. Check PyATEMMax Access Pattern
If restart doesn't help, the issue may be in how we access `switcher.programInput[0]`. The fix applied was:
- Access `val.videoSource` explicitly if available
- Add proper exception handling
- Add debug logging with `print(f"[STATE] PGM={pgm} PVW={pvw}")`

### 4. Verify Frontend Polling
Frontend polls ATEM state every 1 second via:
- `checkAtem()` function in `App.tsx` line ~433
- Calls `http://localhost:3001/api/atem/state` 
- Proxy forwards to Python server at port 8000

### 5. Debug Frontend Tally Logic
If server returns correct data but colors don't update:
- Add temporary debug in `ButtonWidget` tally logic (line ~977):
```tsx
console.log(`TALLY DEBUG: cmd=${command} inputId=${inputId} pgm=${atemState.program} pvw=${atemState.preview}`);
```
- Check browser console for type mismatches (all values should be `number`)

## Architecture
```
Frontend (React) --> Node.js Middleware (port 3001) --> Python ATEM Server (port 8000) --> ATEM Hardware
                     /api/atem/state                   /state endpoint                    PyATEMMax library
```

## Key Files
- `backend/atem_server.py` - Python server that connects to ATEM
- `server.mjs` - Node.js middleware that proxies to Python
- `src/App.tsx` - Frontend with ButtonWidget tally logic (line ~977)
