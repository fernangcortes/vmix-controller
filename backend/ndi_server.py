import cv2
import time
import numpy as np
import ctypes
from ctypes import c_void_p, c_char_p, c_int, c_bool, Structure, POINTER, byref, cast, c_char, c_float, c_int64
from starlette.applications import Starlette
from starlette.responses import StreamingResponse, JSONResponse
from starlette.routing import Route
import uvicorn
import asyncio
import threading
import os
import json

# --- CONFIGURATION ---
WIDTH = 640
HEIGHT = 360
NDI_LIB_PATH = r"C:\Program Files\NDI\NDI 6 Tools\Runtime\Processing.NDI.Lib.x64.dll"
if not os.path.exists(NDI_LIB_PATH):
    NDI_LIB_PATH = r"C:\Program Files\NDI\NDI 5 Tools\Runtime\Processing.NDI.Lib.x64.dll"

# --- GLOBAL STATE ---
# Shared between threads
global_state = {
    "sources": [],          # List of {name, url}
    "active_source": None,  # Name of current source
    "current_frame": None,  # JPEG bytes
    "lock": threading.Lock()
}

# --- NDI CTYPES WRAPPER ---
class NdiSource(Structure):
    _fields_ = [("p_ndi_name", c_char_p),
                ("p_url_address", c_char_p)]

class NdiVideoFrame(Structure):
    _fields_ = [
        ("xres", c_int),
        ("yres", c_int),
        ("FourCC", c_int),
        ("frame_rate_N", c_int),
        ("frame_rate_D", c_int),
        ("picture_aspect_ratio", c_float),
        ("frame_format_type", c_int),
        ("timecode", c_int64),
        ("p_data", c_void_p),
        ("line_stride_in_bytes", c_int),
        ("metadata", c_char_p),
        ("timestamp", c_int64),
    ]

# Load Library
ndi_lib = None
try:
    if os.path.exists(NDI_LIB_PATH):
        ndi_lib = ctypes.cdll.LoadLibrary(NDI_LIB_PATH)
        ndi_lib.NDIlib_initialize.restype = c_bool
        if not ndi_lib.NDIlib_initialize():
            print("NDIlib_initialize failed.")
            ndi_lib = None
        else:
            print(f"NDI Library loaded from {NDI_LIB_PATH}")
    else:
        print(f"NDI Runtime not found at {NDI_LIB_PATH}")
except Exception as e:
    print(f"Failed to load NDI Lib: {e}")

# --- THREAD: DISCOVERY ---
def discovery_loop():
    if not ndi_lib: return

    # Define Finder Instance
    class NDI_Find_Instance(Structure): pass
    ndi_lib.NDIlib_find_create_v2.restype = POINTER(NDI_Find_Instance)
    
    p_find = ndi_lib.NDIlib_find_create_v2(None)
    if not p_find:
        print("Failed to create NDI Finder")
        return

    print("Discovery Thread Started...")
    
    while True:
        # Wait for sources (1 sec)
        ndi_lib.NDIlib_find_wait_for_sources.argtypes = [POINTER(NDI_Find_Instance), c_int]
        ndi_lib.NDIlib_find_wait_for_sources(p_find, 1000)

        # Get list
        p_count = c_int(0)
        ndi_lib.NDIlib_find_get_current_sources.argtypes = [POINTER(NDI_Find_Instance), POINTER(c_int)]
        ndi_lib.NDIlib_find_get_current_sources.restype = POINTER(NdiSource)
        sources_ptr = ndi_lib.NDIlib_find_get_current_sources(p_find, byref(p_count))

        # Update global list
        new_list = []
        for i in range(p_count.value):
            s_name = sources_ptr[i].p_ndi_name.decode('utf-8')
            s_url = sources_ptr[i].p_url_address.decode('utf-8') if sources_ptr[i].p_url_address else ""
            new_list.append({"name": s_name, "url": s_url})
        
        # Sort for stability
        new_list.sort(key=lambda x: x["name"])

        with global_state["lock"]:
            global_state["sources"] = new_list
            # Set default if none selected
            if not global_state["active_source"] and new_list:
                # Prefer vMix External, else first
                preferred = next((s["name"] for s in new_list if "vMix - External" in s["name"]), new_list[0]["name"])
                print(f"Auto-selecting source: {preferred}")
                global_state["active_source"] = preferred
        
        time.sleep(2) # Refresh every 2s

# --- THREAD: RECEIVER ---
def receiver_loop():
    if not ndi_lib:
        fallback_loop()
        return

    # Receiver definitions
    class NDI_Recv_Instance(Structure): pass
    ndi_lib.NDIlib_recv_create_v3.restype = POINTER(NDI_Recv_Instance)
    ndi_lib.NDIlib_recv_connect.argtypes = [POINTER(NDI_Recv_Instance), POINTER(NdiSource)]
    ndi_lib.NDIlib_recv_capture_v2.restype = c_int
    ndi_lib.NDIlib_recv_free_video_v2.argtypes = [POINTER(NDI_Recv_Instance), POINTER(NdiVideoFrame)]
    ndi_lib.NDIlib_recv_destroy.argtypes = [POINTER(NDI_Recv_Instance)]

    p_recv = None
    connected_source_name = None
    video_frame = NdiVideoFrame()

    print("Receiver Thread Started...")

    while True:
        # Check desired source
        target_source = None
        with global_state["lock"]:
            target_source = global_state["active_source"]
        
        # Reconnect if changed
        if target_source != connected_source_name:
            if p_recv:
                ndi_lib.NDIlib_recv_destroy(p_recv)
                p_recv = None
                connected_source_name = None
            
            if target_source:
                print(f"Connecting to: {target_source}")
                p_recv = ndi_lib.NDIlib_recv_create_v3(None)
                if p_recv:
                    # Construct source struct
                    t_source = NdiSource()
                    t_source.p_ndi_name = target_source.encode('utf-8')
                    ndi_lib.NDIlib_recv_connect(p_recv, byref(t_source))
                    connected_source_name = target_source
        
        # Capture
        if p_recv and connected_source_name:
            frame_type = ndi_lib.NDIlib_recv_capture_v2(p_recv, byref(video_frame), None, None, 500)
            
            if frame_type == 1: # Video
                try:
                    h, w = video_frame.yres, video_frame.xres
                    stride = video_frame.line_stride_in_bytes
                    p_data = video_frame.p_data

                    if h > 0 and w > 0 and p_data:
                        # Raw UYVY buffer
                        img_data = np.ctypeslib.as_array(
                            (ctypes.c_uint8 * (h * stride)).from_address(p_data)
                        )
                        
                        # Assuming stride ~= w * 2 (16-bit UYVY)
                        # We just reshape to (h, w, 2) roughly
                        if stride >= w * 2:
                            # Trim padding if needed
                            # img_uyvy = img_data[:h*w*2].reshape((h, w, 2)) 
                            # Actually, cv2 needs correct stride or compact
                            # Simplest: use cv2 to convert directly if shape matches
                            
                            # Reshape with stride awareness? 
                            # UYVY is 2 bytes per pixel.
                            # We can force reshape if we assume no padding or handle it
                            
                            # Safe approach: copy row by row? Too slow in python.
                            # Fast approach: assume packed if stride == w*2
                            if stride == w * 2:
                                img_uyvy = img_data.reshape((h, w, 2))
                                img_bgr = cv2.cvtColor(img_uyvy, cv2.COLOR_YUV2BGR_UYVY)
                                
                                # Resize for performance? (Optional)
                                if w > 1280:
                                    img_bgr = cv2.resize(img_bgr, (1280, 720))
                                
                                ret, buffer = cv2.imencode('.jpg', img_bgr, [cv2.IMWRITE_JPEG_QUALITY, 70])
                                if ret:
                                    with global_state["lock"]:
                                        global_state["current_frame"] = buffer.tobytes()
                except Exception as e:
                    print(f"Frame Error: {e}")
                
                ndi_lib.NDIlib_recv_free_video_v2(p_recv, byref(video_frame))
            elif frame_type == 0:
                 pass # Timeout/No Data
        else:
            time.sleep(0.1) # Wait for source selection

def fallback_loop():
    """Generates test pattern if NDI fails"""
    x, y, dx, dy = 0, 0, 5, 5
    while True:
        img = np.zeros((360, 640, 3), dtype=np.uint8)
        cv2.rectangle(img, (x, y), (x+50, y+50), (255, 0, 0), -1)
        cv2.putText(img, "NDI LIB MISSING", (50, 180), cv2.FONT_HERSHEY_SIMPLEX, 1, (255,255,255), 2)
        x += dx; y += dy
        if x<=0 or x>=590: dx*=-1
        if y<=0 or y>=310: dy*=-1
        with global_state["lock"]:
            ret, buffer = cv2.imencode('.jpg', img)
            if ret: global_state["current_frame"] = buffer.tobytes()
        time.sleep(0.033)


# --- API ROUTES ---
async def endpoint_stream(request):
    def gen():
        while True:
            frame = None
            with global_state["lock"]:
                frame = global_state["current_frame"]
            
            if frame:
                yield (b'--frame\r\n' b'Content-Type: image/jpeg\r\n\r\n' + frame + b'\r\n')
                time.sleep(0.033)
            else:
                time.sleep(0.1) # No frame yet
                
    return StreamingResponse(gen(), media_type="multipart/x-mixed-replace; boundary=frame")

async def endpoint_sources(request):
    with global_state["lock"]:
        return JSONResponse({
            "active": global_state["active_source"],
            "sources": global_state["sources"]
        })

async def endpoint_connect(request):
    try:
        body = await request.json()
        name = body.get("name")
        if name:
            with global_state["lock"]:
                global_state["active_source"] = name
            return JSONResponse({"status": "ok", "message": f"Switched to {name}"})
        return JSONResponse({"status": "error", "message": "Missing 'name' field"}, status_code=400)
    except Exception as e:
        return JSONResponse({"status": "error", "message": str(e)}, status_code=500)

# --- STARTUP ---
app = Starlette(debug=True, routes=[
    Route('/stream', endpoint_stream),
    Route('/sources', endpoint_sources),
    Route('/connect', endpoint_connect, methods=['POST']),
])

# Start threads
if ndi_lib:
    t_disc = threading.Thread(target=discovery_loop, daemon=True)
    t_disc.start()
    t_recv = threading.Thread(target=receiver_loop, daemon=True)
    t_recv.start()
else:
    t_recv = threading.Thread(target=fallback_loop, daemon=True)
    t_recv.start()

if __name__ == "__main__":
    uvicorn.run(app, host="0.0.0.0", port=8001)
