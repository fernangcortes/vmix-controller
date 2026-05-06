# Pasta de Scripts 🛠️

Bem-vindo à pasta central de scripts do OmniMix. Aqui residem todas as ferramentas de automação, diagnóstico e atalhos de rede do sistema.

## 📂 O que tem aqui?

Esta pasta está dividida em 3 subcategorias:

1. **`diagnostics/` (Testes Médicos do Sistema)**: Contém scripts puros em JavaScript (`.mjs`) e Python (`.py`) que servem para testar a comunicação com o vMix e o ATEM de forma isolada. Se o OmniMix parar de funcionar, você roda esses scripts primeiro para descobrir se a falha é no hardware ou no nosso código.
2. **`network/` (Configurações de Rede)**: Scripts Windows (BAT e PowerShell) criados para forçar o computador a reconhecer placas de rede simultâneas ou adicionar regras de firewall.
3. **`startup/` (Inicialização)**: Contém o `start_omnimix.bat`, que é o "Botão de Ligar" manual do sistema caso você não queira usar o Docker.

## 🤖 Para Agentes de IA

**Grau de Modificação:** Alto e Isolado.
**Pode quebrar o sistema?** Não. Nenhum desses scripts é chamado pela aplicação principal (React/Node).
**Instruções para Codificação:**
- Se o usuário pedir "Crie um script para testar o tally da Câmera 1", você deve criar esse script dentro de `scripts/diagnostics/`.
- Esses scripts são excelentes "laboratórios". Se você precisar criar uma funcionalidade complexa no ATEM, escreva o rascunho como um script isolado aqui, teste, e só depois integre na pasta `backend/`.

## 👤 Para Leigos

**Posso deletar algo daqui?** Sim, nada aqui afeta o funcionamento do programa principal. Mas **NÃO** delete se você não souber o que está fazendo, pois são ferramentas úteis de salvação em momentos de pânico.
**Como usar?** 
- Para abrir o programa manualmente (sem o Docker), vá na pasta `startup/` e dê dois cliques no `start_omnimix.bat`.
- Se o desenvolvedor pedir para você testar a rede, ele pedirá para você clicar em algum arquivo da pasta `network/`.

> [!WARNING]
> Nunca coloque senhas ou IPs definitivos da produtora aqui diretamente. Use sempre o `config.json` ou variáveis de ambiente para dados sensíveis.
