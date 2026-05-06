@echo off
:: Verifica permissoes de Administrador
net session >nul 2>&1
if %errorlevel% neq 0 (
    color 4F
    echo.
    echo ==============================================================
    echo  ERROCRITICO: VOCE NAO EXECUTOU COMO ADMINISTRADOR!
    echo ==============================================================
    echo.
    echo  Para funcionar, voce PRECISA:
    echo  1. Fechar esta janela.
    echo  2. Clicar com o BOTAO DIREITO neste arquivo.
    echo  3. Escolher "Executar como Administrador".
    echo.
    pause
    exit
)

color 1F
echo ==============================================================
echo  CONFIGURANDO REDE (MODO ADMINISTRADOR)
echo ==============================================================

echo 1. Definindo IP Principal (Internet/ATEM)...
:: Define IP Estatico: IP Mascara Gateway
netsh interface ip set address "Ethernet" static 10.90.0.212 255.255.255.0 10.90.0.254

echo 2. Configurando DNS...
netsh interface ip set dns "Ethernet" static 10.90.0.10
netsh interface ip add dns "Ethernet" 8.8.8.8 index=2

echo 3. Adicionando IP Secundario (Camera)...
:: Adiciona segundo IP sem Gateway
netsh interface ip add address "Ethernet" 192.168.5.200 255.255.255.0

echo.
echo ==============================================================
echo  TESTANDO CONEXAO
echo ==============================================================
echo Pingando Camera (192.168.5.162)...
ping 192.168.5.162

echo.
echo Se voce ver "Resposta de...", DEU CERTO!
pause
