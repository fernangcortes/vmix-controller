# Pasta de Experimentos 🧪

Bem-vindo ao laboratório de ideias do projeto. 

## 📂 O que tem aqui?

Esta pasta é destinada a provas de conceito (PoCs), integrações com IAs (como o NotebookLM) e protótipos que ainda não estão maduros o suficiente para entrar no código oficial (`src/` ou `backend/`).

**Atualmente contém:**
- `notebooklm/`: Scripts em Python e saídas JSON/TXT usados para testar como extrair e enviar dados para a API do Google.

## 🤖 Para Agentes de IA

**Grau de Modificação:** Livre.
**Pode quebrar o sistema?** Não. O sistema em produção ignora totalmente o que está nesta pasta.
**Instruções para Codificação:**
- Esta é sua "Sandbox" (Caixa de areia). Se o usuário pedir para você tentar uma biblioteca maluca de transição de vídeo, ou testar uma nova IA, crie uma subpasta aqui (ex: `experiments/nova-ia/`) e faça todos os seus testes.
- **NÃO** importe arquivos desta pasta para o código principal (ex: não faça um `import` de `src/App.tsx` chamando um arquivo de `experiments/`).
- Quando um experimento for aprovado pelo usuário, você deve reescrever a lógica de forma limpa nas pastas `src/` ou `backend/` e deixar a versão bruta aqui (ou apagá-la).

## 👤 Para Leigos

**Posso deletar algo daqui?** Sim. Nada aqui faz falta para as câmeras, vMix ou ATEM funcionarem. É apenas sujeira de laboratório.
**Como usar?** 
Geralmente você não precisa usar nada daqui. Se precisar, o desenvolvedor (ou a IA) deixará um arquivo como `testar.bat` dentro da subpasta.

> [!NOTE]
> Mantenha essa pasta o mais contida possível. Experimentos que deram errado e não serão mais úteis devem ser deletados.
