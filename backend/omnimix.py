import json
import os
import time
import sys
from atem_client import AtemClient
from vmix_client import VmixClient

class OmniMix:
    def __init__(self):
        self.config = self.load_config()
        self.atem = AtemClient(self.config['atem']['ip_address'])
        self.vmix = VmixClient(self.config['vmix']['url'])
        
        self.atem_connected = False
        self.vmix_connected = False

    def load_config(self):
        config_path = os.path.join(os.path.dirname(__file__), 'config.json')
        defaults = {
            "atem": {"ip_address": "127.0.0.1"},
            "vmix": {"url": "http://127.0.0.1:8088"}
        }
        try:
            with open(config_path, 'r') as f:
                return json.load(f)
        except Exception as e:
            print(f"Config load error: {e}, using defaults.")
            return defaults

    def connect(self):
        print("Initializing OmniMix Connections...")
        
        # Connect ATEM
        print("Connecting to ATEM...")
        self.atem.connect()
        self.atem_connected = self.atem.connected
        
        # Connect vMix
        print("Connecting to vMix...")
        self.vmix.connect()
        self.vmix_connected = self.vmix.connected
        
        status = []
        if self.atem_connected: status.append("ATEM: OK") 
        else: status.append("ATEM: FAIL")
        
        if self.vmix_connected: status.append("vMix: OK")
        else: status.append("vMix: FAIL")
        
        print(f"OmniMix Ready. Status: {', '.join(status)}")

    def cut_camera(self, input_id):
        """
        The Hybrid Cut Function.
        Controls both ATEM and vMix simultaneously.
        """
        print(f"\n--- HYBRID CUT TO CAMERA {input_id} ---")
        
        # 1. ATEM Hardware Cut
        if self.atem_connected:
            # Assumes ATEM Input ID matches the logical ID 1:1 for now
            self.atem.cut() # Perform cut on transition block
            self.atem.set_program(input_id)
        else:
            print("Skipped ATEM (Offline)")

        # 2. vMix Software Cut (Updates streaming feed or internal multiview)
        if self.vmix_connected:
            self.vmix.cut(input_id)
        else:
            print("Skipped vMix (Offline)")
            
    def close(self):
        if self.atem_connected:
            self.atem.disconnect()

if __name__ == "__main__":
    omni = OmniMix()
    
    # One-shot CLI mode
    if len(sys.argv) > 1:
        cmd = sys.argv[1].lower()
        if cmd == "cut" and len(sys.argv) > 2:
            omni.connect()
            try:
                omni.cut_camera(int(sys.argv[2]))
            except ValueError:
                print("Invalid Camera ID")
            finally:
                omni.close()
        sys.exit(0)

    # Interactive Mode
    omni.connect()
    print("\ncommands: cut <id>, quit")
    
    try:
        while True:
            cmd = input("OMNIMIX> ").strip().split()
            if not cmd: continue
            
            if cmd[0] == "cut" and len(cmd) > 1:
                try:
                    target_cam = int(cmd[1])
                    omni.cut_camera(target_cam)
                except ValueError:
                    print("Invalid ID")
            elif cmd[0] in ["quit", "exit"]:
                break
    except KeyboardInterrupt:
        pass
    finally:
        omni.close()
