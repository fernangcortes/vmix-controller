import sys
import time
import PyATEMMax

class AtemClient:
    def __init__(self, ip_address):
        self.ip_address = ip_address
        self.switcher = PyATEMMax.ATEMMax()
        self.connected = False

    def connect(self):
        print(f"Connecting to ATEM at {self.ip_address}...", flush=True)
        self.switcher.connect(self.ip_address)
        
        # Wait for connection
        attempts = 0
        while not self.switcher.connected and attempts < 10:
            time.sleep(0.5)
            attempts += 1
            
        if self.switcher.connected:
            self.connected = True
            print("Connected to ATEM!", flush=True)
        else:
            print("Failed to connect to ATEM.", flush=True)

    def set_program(self, input_id, mix_effect=0):
        if self.connected:
            print(f"Setting Program Input to {input_id} on ME {mix_effect}", flush=True)
            self.switcher.setProgramInputVideoSource(mix_effect, input_id)
        else:
            print("Not connected to ATEM.", flush=True)

    def set_preview(self, input_id, mix_effect=0):
        if self.connected:
            print(f"Setting Preview Input to {input_id} on ME {mix_effect}", flush=True)
            self.switcher.setPreviewInputVideoSource(mix_effect, input_id)
        else:
            print("Not connected to ATEM.", flush=True)

    def cut(self, mix_effect=0):
        if self.connected:
            print(f"Performing CUT on ME {mix_effect}", flush=True)
            self.switcher.execCutME(mix_effect)
        else:
            print("Not connected to ATEM.", flush=True)

    def auto(self, mix_effect=0):
        if self.connected:
            print(f"Performing AUTO on ME {mix_effect}", flush=True)
            self.switcher.execAutoME(mix_effect)
        else:
            print("Not connected to ATEM.", flush=True)

    def disconnect(self):
        self.switcher.disconnect()
        self.connected = False
        print("Disconnected from ATEM.", flush=True)

if __name__ == "__main__":
    import json
    import os

    # Load config
    config_path = os.path.join(os.path.dirname(__file__), 'config.json')
    atem_ip = "192.168.10.240" # Default fallback
    
    try:
        with open(config_path, 'r') as f:
            config = json.load(f)
            atem_ip = config.get('atem', {}).get('ip_address', atem_ip)
            print(f"Loaded configuration. ATEM IP: {atem_ip}")
    except FileNotFoundError:
        print("config.json not found, using default IP.")
    except Exception as e:
        print(f"Error reading config: {e}")

    # Allow IP override via command line argument
    if len(sys.argv) > 1:
        atem_ip = sys.argv[1]

    client = AtemClient(atem_ip)
    client.connect()

    if client.connected:
        try:
            # Simple interactive loop for testing
            print("\ncommands: cut, auto, pgm <id>, pvw <id>, quit")
            while True:
                cmd = input("ATEM> ").strip().split()
                if not cmd:
                    continue
                
                op = cmd[0].lower()
                
                if op == "cut":
                    client.cut()
                elif op == "auto":
                    client.auto()
                elif op == "pgm" and len(cmd) > 1:
                    try:
                        client.set_program(int(cmd[1]))
                    except ValueError:
                        print("Invalid input ID")
                elif op == "pvw" and len(cmd) > 1:
                    try:
                        client.set_preview(int(cmd[1]))
                    except ValueError:
                        print("Invalid input ID")
                elif op == "quit" or op == "exit":
                    break
                else:
                    print("Unknown command")
                    
        except KeyboardInterrupt:
            print("\nExiting...")
        finally:
            client.disconnect()
