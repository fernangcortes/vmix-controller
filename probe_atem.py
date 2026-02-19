import PyATEMMax
import time
import sys
import json

def probe():
    ip = "10.90.0.210"
    print(f"Connecting to {ip}...")
    switcher = PyATEMMax.ATEMMax()
    switcher.connect(ip)
    
    # Wait for connection
    for i in range(10):
        if switcher.connected:
            print("Connected!")
            break
        time.sleep(1)
        print(f"Waiting... {i}")
    
    ifWrapper = {
        "connected": switcher.connected,
        "programInput_Type": str(type(switcher.programInput)) if hasattr(switcher, 'programInput') else "Missing",
        "programInput_Raw": str(switcher.programInput) if hasattr(switcher, 'programInput') else "Missing",
        "previewInput_Raw": str(switcher.previewInput) if hasattr(switcher, 'previewInput') else "Missing",
        "dir_switcher": dir(switcher)
    }

    with open("debug_out.txt", "w") as f:
        f.write(json.dumps(ifWrapper, indent=2, default=str)) # default=str to handle non-serializable objects
        
    switcher.disconnect()

if __name__ == "__main__":
    probe()
