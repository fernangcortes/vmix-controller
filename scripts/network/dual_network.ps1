# Script para configurar IP Duplo (Internet + Camera)
# Execute como Administrador

$IP_Principal = "10.90.0.212"
$Mascara_Principal = 24
$Gateway = "10.90.0.254"
$DNS1 = "10.90.0.10"
$DNS2 = "8.8.8.8"

$IP_Camera = "192.168.5.200"
$Mascara_Camera = 24

Write-Host "Configurando Rede..." -ForegroundColor Yellow

# 1. Habilitar IP Estatico Principal (Isso evita perder a internet)
try {
    New-NetIPAddress -InterfaceAlias "Ethernet" -IPAddress $IP_Principal -PrefixLength $Mascara_Principal -DefaultGateway $Gateway -ErrorAction Stop
    Write-Host "IP Principal ($IP_Principal) configurado com sucesso." -ForegroundColor Green
} catch {
    Write-Host "IP Principal ja parece estar configurado ou houve erro. Tentando ajustar..." -ForegroundColor Yellow
}

# 2. Configurar DNS
try {
    Set-DnsClientServerAddress -InterfaceAlias "Ethernet" -ServerAddresses ($DNS1, $DNS2)
    Write-Host "DNS Configurado." -ForegroundColor Green
} catch {
    Write-Host "Erro ao configurar DNS: $_" -ForegroundColor Red
}

# 3. Adicionar IP Secundario da Camera
try {
    # Remove se ja existir para evitar duplicidade
    Remove-NetIPAddress -InterfaceAlias "Ethernet" -IPAddress $IP_Camera -Confirm:$false -ErrorAction SilentlyContinue
    
    # Adiciona
    New-NetIPAddress -InterfaceAlias "Ethernet" -IPAddress $IP_Camera -PrefixLength $Mascara_Camera
    Write-Host "IP da Camera ($IP_Camera) adicionado com sucesso!" -ForegroundColor Green
} catch {
    Write-Host "Erro ao adicionar IP da Camera: $_" -ForegroundColor Red
}

Write-Host "--------------------------------"
Write-Host "Testando conexao com a camera..."
Ping 192.168.5.162

Pause
