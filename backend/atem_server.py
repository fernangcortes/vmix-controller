import asyncio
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
CONFIG_PATH = os.path.join(os.path.dirname(__file__), 'config.json')
ATEM_IP = "127.0.0.1"

# Global State
switcher = PyATEMMax.ATEMMax()
is_connected = False

def load_config():
    global ATEM_IP
    try:
        with open(CONFIG_PATH, 'r') as f:
            config = json.load(f)
            ATEM_IP = config.get('atem', {}).get('ip_address', ATEM_IP)
            print(f"Config loaded. ATEM IP: {ATEM_IP}")
    except Exception as e:
        print(f"Config load failed: {e}. Using default IP.")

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
    # PyATEMMax Inspection
    print(f"DEBUG DIR: {dir(switcher)}")
    
    # Try different known attributes for inputs
    # Some forks use .inputs, .input, .videoSources
    
    # Fallback mock for now to unblock user while we investigate
    if hasattr(switcher, 'input'):
        source_map = switcher.input
    elif hasattr(switcher, 'inputs'):
        source_map = switcher.inputs
    else:
        # If we can't find it, return a generic list 1-8 based on spec
        print("Could not find input map, using generic 1-8")
        for i in range(1, 9):
            inputs.append({"id": i, "name": f"Camera {i}", "shortName": f"C{i}"})
        return JSONResponse({"inputs": inputs})

    for src_id, src in source_map.items():
        inputs.append({
            "id": src_id,
            "name": getattr(src, 'longName', str(src_id)),
            "shortName": getattr(src, 'shortName', str(src_id))
        })
    
    # Sort by ID
    inputs.sort(key=lambda x: x["id"])
    # print(f"Returning {len(inputs)} inputs: {inputs}") # DEBUG
    return JSONResponse({"inputs": inputs})

async def cut(request):
    if not switcher.connected:
        return JSONResponse({"error": "Not connected"}, status_code=503)
    
    data = await request.json()
    input_id = data.get("input")
    
    if input_id is not None:
        # If input is specified, it means direct cut to that input (Hot Cut)
        # Standard Cut button usually just swaps PGM/PVW.
        # Direct Cut means: Set PGM to input.
        print(f"Direct Cut to: {input_id}")
        switcher.setProgramInputVideoSource(0, int(input_id))
    else:
        # Standard Cut transition
        print("Performing Cut Transition")
        switcher.execCutME(0)
        
    return JSONResponse({"status": "ok"})

async def preview(request):
    if not switcher.connected:
        return JSONResponse({"error": "Not connected"}, status_code=503)
    
    data = await request.json()
    input_id = data.get("input")
    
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
    Route('/cut', cut, methods=['POST']),
    Route('/preview', preview, methods=['POST']),
]


def start_background_loop():
    asyncio.create_task(atem_connection_loop())

app = Starlette(debug=True, routes=routes, middleware=middleware, on_startup=[load_config, start_background_loop])


if __name__ == "__main__":
    uvicorn.run(app, host="0.0.0.0", port=8000)
