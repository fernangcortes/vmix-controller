@echo off
echo Adicionando IP secundario para a camera (SEM MEXER NA INTERNET)...

:: Verifica se ja existe
netsh interface ip show address "Ethernet" | find "192.168.5.200" >nul
if %errorlevel% equ 0 (
    echo O IP 192.168.5.200 ja esta configurado corretamente.
) else (
    :: Adiciona o IP 192.168.5.200 com mascara 255.255.255.0
    :: O segredo esta aqui: NAO COLOCAMOS GATEWAY no final do comando.
    netsh interface ip add address "Ethernet" 192.168.5.200 255.255.255.0
    
    if %errorlevel% equ 0 (
        echo SUCESSO! IP Adicionado.
    ) else (
        echo FALHA: Talvez voce precise rodar como Administrador.
    )
)

echo Testando conexao com a camera...
ping 192.168.5.162

pause
