import socket
import concurrent.futures
import ipaddress
import time
import requests

SUBNET = "10.90.0.0/24"
TIMEOUT = 0.5

def scan_host(ip):
    ip_str = str(ip)
    found = False
    details = []

    # 1. VISCA UDP Probe (52381)
    try:
        sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        sock.settimeout(0.5)
        sock.sendto(bytes([0x81, 0x09, 0x04, 0x47, 0xFF]), (ip_str, 52381))
        data, _ = sock.recvfrom(1024)
        if data:
            found = True
            details.append("VISCA UDP")
        sock.close()
    except: pass

    # 2. Datavideo UDP Probe (1259)
    try:
        sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        sock.settimeout(0.5)
        # Try same VISCA payload or just empty
        sock.sendto(b'whois', (ip_str, 1259)) 
        data, _ = sock.recvfrom(1024)
        if data:
            found = True
            details.append("DV UDP")
    except: pass

    # 3. HTTP Title
    try:
        s = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
        s.settimeout(0.3)
        if s.connect_ex((ip_str, 80)) == 0:
            found = True
            details.append("HTTP")
            try:
                res = requests.get(f"http://{ip_str}", timeout=1)
                if res.status_code == 200:
                    start = res.text.find('<title>')
                    end = res.text.find('</title>')
                    if start != -1:
                        details.append(f"Title: {res.text[start+7:end].strip()[:30]}")
            except: pass
        s.close()
    except: pass

    if found:
        return f"{ip_str} | {', '.join(details)}"
    return None

def scan():
    print(f"Scanning {SUBNET}...")
    net = ipaddress.ip_network(SUBNET)
    hosts = list(net.hosts())
    
    with concurrent.futures.ThreadPoolExecutor(max_workers=100) as executor:
        results = executor.map(scan_host, hosts)
        for r in results:
            if r: print(r)

if __name__ == "__main__":
    scan()
