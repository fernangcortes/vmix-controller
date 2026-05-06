# Lições de Troubleshooting: Redes, Docker e Hardware Físico

Este documento registra uma das regras de ouro descobertas na integração do OmniMix (Docker) com o hardware físico (Blackmagic ATEM).

## A Regra de Ouro
**Sempre olhe os endereços IP reais do Hardware e compare com os arquivos de configuração (ex: `config.json`), e verifique as sub-redes!**

### O Caso
- O sistema apresentava erro `502 Bad Gateway` no frontend.
- O Middleware não conseguia obter o status do servidor Python do ATEM.
- O servidor Python do ATEM indicava `Attempting to connect to ATEM...` eternamente e nunca mudava para `Connected`.
- Pensava-se ser um problema de Firewall do Windows bloqueando portas UDP (9910) do Docker.
- Foi constatado que o computador do host estava na rede `10.90.1.x` e a configuração do painel do OmniMix estava tentando chamar `10.90.0.210`.
- Como a máscara era `255.255.255.0`, tratavam-se de sub-redes diferentes. 
- A verdadeira configuração de IP do aparelho ATEM na rede local era, na verdade, `10.90.1.210`.

### Solução
Ao consertar 1 único dígito no `config.json` de `10.90.0.210` para `10.90.1.210`, e rodar o container, tudo se conectou instantaneamente. 

### Checklist para o futuro:
1. Pingar o IP e garantir que ele pertence à mesma sub-rede (comparar com `ipconfig`).
2. Se o ping falhar, lembre-se: Dispositivos Blackmagic geralmente ignoram o ping (ICMP), mas isso não quer dizer que estão inacessíveis (UDP).
3. Confirmar se o software oficial (ATEM Software Control) não está usando a conexão USB. Se o USB estiver conectado, o software oficial funciona mesmo com o IP de rede errado.
4. Conferir sempre os logs do Docker (`docker logs vmix-atem-be`).
