import asyncio
from contextlib import asynccontextmanager
import json
import os
import uvicorn
from starlette.applications import Starlette
from starlette.responses import JSONResponse
from starlette.routing import Route
from starlette.middleware import Middleware
from starlette.middleware.cors import CORSMiddleware
import PyATEMMax

# Configuration
ATEM_IP = os.environ.get('ATEM_IP', "10.90.1.210")

# Global State
switcher = PyATEMMax.ATEMMax()
is_connected = False

def load_config():
    global ATEM_IP
    print(f"Config loaded via environment. ATEM IP: {ATEM_IP}")

async def atem_connection_loop():
    global is_connected
    print(f"Starting ATEM connection loop to {ATEM_IP}...")
    
    while True:
        if not switcher.connected:
            try:
                print(f"Attempting to connect to ATEM at {ATEM_IP}...")
                switcher.connect(ATEM_IP)
                # Wait check
                for _ in range(10):
                    if switcher.connected:
                        is_connected = True
                        print("ATEM Connected Successfully!")
                        break
                    await asyncio.sleep(0.5)
            except Exception as e:
                print(f"Connection error: {e}")
        
        # Monitor connection
        if switcher.connected and not is_connected:
             is_connected = True
             print("ATEM Reconnected.")
        elif not switcher.connected and is_connected:
             is_connected = False
             print("ATEM Disconnected!")

        await asyncio.sleep(5)

# Routes
async def get_state(request):
    try:
        if not switcher.connected:
            return JSONResponse({"connected": False}, status_code=200)
        
        pgm = None
        pvw = None
        
        try:
            # Helper to extract value
            def extract_val(v):
                if v is None: return None
                if isinstance(v, (int, str)): return int(v)
                if hasattr(v, 'value'): return int(v.value)
                try: return int(v)
                except: return str(v)

            # Try multiple access patterns for PyATEMMax
            # Pattern 1: programInput[meIndex].videoSource
            if hasattr(switcher, 'programInput'):
                try:
                    val = switcher.programInput[0]
                    if hasattr(val, 'videoSource'):
                        pgm = extract_val(val.videoSource)
                    else:
                        pgm = extract_val(val)
                except Exception as e1:
                    print(f"Pattern 1 failed for PGM: {e1}")
            
            # Pattern 2: Direct attribute (some PyATEMMax versions)
            if pgm is None and hasattr(switcher, 'tallyByIndex'):
                try:
                    # Check tally state for each input
                    for i in range(1, 9):
                        tally = switcher.tallyByIndex.get(i)
                        if tally and hasattr(tally, 'program') and tally.program:
                            pgm = i
                            break
                except Exception as e2:
                    print(f"Pattern 2 failed: {e2}")
            
            # Preview Input
            if hasattr(switcher, 'previewInput'):
                try:
                    val = switcher.previewInput[0]
                    if hasattr(val, 'videoSource'):
                        pvw = extract_val(val.videoSource)
                    else:
                        pvw = extract_val(val)
                except Exception as e3:
                    print(f"Pattern 1 failed for PVW: {e3}")

            # Debug log every request
            print(f"[STATE] PGM={pgm} PVW={pvw} (connected={switcher.connected})")

        except Exception as e:
            print(f"Error accessing PGM/PVW: {e}")

        return JSONResponse({
            "connected": True,
            "program": pgm,
            "preview": pvw
        })
    except Exception as e:
        print(f"CRITICAL Error in get_state: {e}")
        return JSONResponse({"error": str(e)}, status_code=500)

async def get_inputs(request):
    """Returns list of available inputs with labels"""
    if not switcher.connected:
        return JSONResponse({"connected": False, "inputs": []})

    inputs = []
    
    # In PyATEMMax, input labels and properties are stored in .inputProperties
    if hasattr(switcher, 'inputProperties') and switcher.inputProperties:
        try:
            props = switcher.inputProperties
            # Support both list/dict-like access
            for i in range(1, 25):
                try:
                    prop = props[i]
                    if prop is not None:
                        long_name = getattr(prop, 'longName', None) or getattr(prop, 'name', f"Input {i}")
                        short_name = getattr(prop, 'shortName', f"In{i}")
                        # Filter out internal black/color bars if needed or include physical inputs
                        inputs.append({
                            "id": i,
                            "name": str(long_name),
                            "shortName": str(short_name)
                        })
                except (IndexError, KeyError):
                    pass
        except Exception as e:
            print(f"Error reading inputProperties: {e}")

    if not inputs:
        # Generic 1-8 fallback if inputProperties is still synchronizing
        for i in range(1, 9):
            inputs.append({"id": i, "name": f"Camera {i}", "shortName": f"C{i}"})

    inputs.sort(key=lambda x: x["id"])
    return JSONResponse({"inputs": inputs})

async def get_info(request):
    """Returns ATEM hardware model and metadata"""
    if not switcher.connected:
        return JSONResponse({"connected": False, "error": "ATEM disconnected"}, status_code=503)

    model_name = str(getattr(switcher, 'atemModel', 'Unknown ATEM'))
    proto_ver = str(getattr(switcher, 'protocolVersion', 'Unknown'))
    video_mode = str(getattr(switcher, 'videoMode', 'Unknown'))

    topology_info = {}
    if hasattr(switcher, 'topology') and switcher.topology:
        top = switcher.topology
        for attr in dir(top):
            if not attr.startswith('_'):
                val = getattr(top, attr)
                if isinstance(val, (int, str, bool, float)):
                    topology_info[attr] = val

    return JSONResponse({
        "connected": True,
        "ip": ATEM_IP,
        "model": model_name,
        "protocolVersion": proto_ver,
        "videoMode": video_mode,
        "topology": topology_info
    })

async def cut(request):
    if not switcher.connected:
        return JSONResponse({"error": "Not connected"}, status_code=503)
    
    input_id = None
    try:
        data = await request.json()
        if isinstance(data, dict):
            input_id = data.get("input")
    except Exception:
        pass
    
    if input_id is not None:
        print(f"Direct Cut to input: {input_id}")
        switcher.setProgramInputVideoSource(0, int(input_id))
    else:
        print("Performing Cut Transition (Swap PGM/PVW)")
        switcher.execCutME(0)
        
    return JSONResponse({"status": "ok"})

async def auto(request):
    if not switcher.connected:
        return JSONResponse({"error": "Not connected"}, status_code=503)
    
    print("Performing Auto Transition (Fade)")
    switcher.execAutoME(0)
    return JSONResponse({"status": "ok"})

async def preview(request):
    if not switcher.connected:
        return JSONResponse({"error": "Not connected"}, status_code=503)
    
    input_id = None
    try:
        data = await request.json()
        if isinstance(data, dict):
            input_id = data.get("input")
    except Exception:
        pass
    
    if input_id is not None:
        print(f"Set PVW to: {input_id}")
        switcher.setPreviewInputVideoSource(0, int(input_id))
        return JSONResponse({"status": "ok"})
    
    return JSONResponse({"error": "No input specified"}, status_code=400)


# App Setup
middleware = [
    Middleware(CORSMiddleware, allow_origins=['*'], allow_methods=['*'], allow_headers=['*'])
]

routes = [
    Route('/state', get_state),
    Route('/inputs', get_inputs),
    Route('/info', get_info),
    Route('/cut', cut, methods=['POST']),
    Route('/auto', auto, methods=['POST']),
    Route('/preview', preview, methods=['POST']),
]


def start_background_loop():
    asyncio.create_task(atem_connection_loop())

@asynccontextmanager
async def lifespan(app):
    load_config()
    start_background_loop()
    yield

app = Starlette(debug=True, routes=routes, middleware=middleware, lifespan=lifespan)


if __name__ == "__main__":
    uvicorn.run(app, host="0.0.0.0", port=8000)
