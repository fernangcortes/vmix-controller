import socket
import concurrent.futures
import ipaddress
import time

# Configuration
SUBNET = "10.90.0.0/24"
PORTS = [80, 52381, 5678, 1259] # HTTP, VISCA UDP, VISCA TCP, Datavideo
TIMEOUT = 0.5

def scan_host(ip):
    ip_str = str(ip)
    open_ports = []
    
    # TCP Scan
    for port in [80, 5678, 1259]:
        sock = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
        sock.settimeout(TIMEOUT)
        result = sock.connect_ex((ip_str, port))
        if result == 0:
            open_ports.append(port)
        sock.close()
    
    # UDP Scan (Active Inquiry)
    try:
        udp_sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        udp_sock.settimeout(0.2)
        # VISCA Inquiry: 81 09 04 47 FF (Zoom Position Inquiry) - Standard
        payload = bytes([0x81, 0x09, 0x04, 0x47, 0xFF])
        udp_sock.sendto(payload, (ip_str, 52381))
        data, addr = udp_sock.recvfrom(1024)
        if data:
            open_ports.append(52381)
            print(f"UDP Response from {ip_str}: {data.hex()}")
    except:
        pass
    finally:
        udp_sock.close()

    if open_ports:
        try:
            hostname = socket.gethostbyaddr(ip_str)[0]
        except:
            hostname = "Unknown"
        return {"ip": ip_str, "ports": open_ports, "hostname": hostname}
    return None

def scan_network():
    print(f"Scanning {SUBNET}...")
    network = ipaddress.ip_network(SUBNET)
    hosts = list(network.hosts())
    
    found_devices = []
    
    with concurrent.futures.ThreadPoolExecutor(max_workers=50) as executor:
        results = executor.map(scan_host, hosts)
        
        for result in results:
            if result:
                found_devices.append(result)
                print(f"FOUND: {result['ip']} ({result['hostname']}) - Ports: {result['ports']}")

    print("Scan Complete.")
    return found_devices

if __name__ == "__main__":
    scan_network()
