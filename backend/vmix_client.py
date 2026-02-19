import requests
import urllib.parse
import json
import os

class VmixClient:
    def __init__(self, url="http://127.0.0.1:8088"):
        self.url = url
        self.connected = False

    def connect(self):
        # vMix doesn't have a persistent connection for HTTP, but we can check if it's reachable
        try:
            response = requests.get(f"{self.url}/api", timeout=2)
            if response.status_code == 200:
                self.connected = True
                print(f"Connected to vMix at {self.url}", flush=True)
            else:
                print(f"vMix reachable but returned {response.status_code}", flush=True)
        except Exception as e:
            print(f"Could not connect to vMix: {e}", flush=True)
            self.connected = False

    def send_function(self, function, input_id=None, value=None):
        if not self.connected:
            self.connect() # Try to reconnect
        
        if not self.connected:
            print("Cannot command vMix: Not connected")
            return

        params = {'Function': function}
        if input_id:
            params['Input'] = input_id
        if value:
            params['Value'] = value

        query_string = urllib.parse.urlencode(params)
        full_url = f"{self.url}/api?{query_string}"
        
        try:
            requests.get(full_url, timeout=1)
            print(f"vMix CMD: {function} Input={input_id} Value={value}", flush=True)
        except Exception as e:
            print(f"Error sending command to vMix: {e}", flush=True)

    def cut(self, input_id):
        self.send_function("Cut", input_id=input_id)

    def fade(self, input_id, duration=500):
        self.send_function("Fade", input_id=input_id, value=duration)
    
    def set_text(self, input_id, title_layer, text):
        # Format: Function=SetText&Input=InputId&SelectedName=TitleLayer&Value=Text
        self.send_function("SetText", input_id=input_id, value=text) 
        # Note: SetText URL structure might need specific handling for SelectedName vs Value depending on vMix version/API, 
        # but the request wrapper usually handles query params. 
        # For precise SetText with SelectedName (Title Field), we might need to adjust send_function to handle extra keys.
        # Keeping it simple for now as per requirements "Cut" focus.

if __name__ == "__main__":
    # Load config
    config_path = os.path.join(os.path.dirname(__file__), 'config.json')
    vmix_url = "http://127.0.0.1:8088"
    
    try:
        with open(config_path, 'r') as f:
            config = json.load(f)
            vmix_url = config.get('vmix', {}).get('url', vmix_url)
    except FileNotFoundError:
        pass

    client = VmixClient(vmix_url)
    client.connect()
    
    if client.connected:
        print("Test cut to Input 1...")
        client.cut(1)
