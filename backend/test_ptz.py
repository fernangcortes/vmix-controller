import socket
import time
import requests

TARGET_IP = "10.90.0.251"

def check_tcp_port(port):
    try:
        sock = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
        sock.settimeout(1.0)
        result = sock.connect_ex((TARGET_IP, port))
        sock.close()
        return result == 0
    except:
        return False

def check_http():
    try:
        response = requests.get(f"http://{TARGET_IP}", timeout=2)
        print(f"HTTP {response.status_code}: {response.headers.get('Server', 'Unknown Server')}")
        if response.text:
            title_start = response.text.find('<title>')
            title_end = response.text.find('</title>')
            if title_start != -1 and title_end != -1:
                print(f"Page Title: {response.text[title_start+7:title_end]}")
    except Exception as e:
        print(f"HTTP Check Failed: {e}")

def check_visca_udp(port):
    print(f"Checking UDP {port}...")
    try:
        sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        sock.settimeout(2.0)
        # VISCA Inquiry: 81 09 04 47 FF
        payload = bytes([0x81, 0x09, 0x04, 0x47, 0xFF])
        sock.sendto(payload, (TARGET_IP, port))
        data, addr = sock.recvfrom(1024)
        print(f"UDP {port} RESPONSE: {data.hex()}")
        return True
    except socket.timeout:
        print(f"UDP {port} Timeout")
        return False
    except Exception as e:
        print(f"UDP {port} Error: {e}")
        return False
    finally:
        sock.close()

# List of candidates from previous scan
CANDIDATES = [
    "10.90.0.207", "10.90.0.213", "10.90.0.222", "10.90.0.224", 
    "10.90.0.225", "10.90.0.226", "10.90.0.228", "10.90.0.229",
    "10.90.0.235", "10.90.0.236", "10.90.0.237", "10.90.0.238",
    "10.90.0.239", "10.90.0.240", "10.90.0.245", "10.90.0.246",
    "10.90.0.254"
]

def run_tests():
    print(f"--- Scanning {len(CANDIDATES)} Candidates for VISCA ---")
    
    for ip in CANDIDATES:
        global TARGET_IP
        TARGET_IP = ip
        print(f"\nProbing {ip}...")
        
        # Fast UDP Check first
        if check_visca_udp(52381):
            print(f"!!! FOUND IT !!! Camera is at {ip}")
            break
            
        # Fast HTTP Title Check
        check_http()


if __name__ == "__main__":
    run_tests()
