# Servidor Backend (Hardware ATEM) 🐍

Bem-vindo ao motor responsável por conversar com o hardware físico da Blackmagic.

## 📂 O que tem aqui?

Esta pasta contém um microserviço escrito em Python, empacotado no framework Uvicorn/Starlette. O único propósito dessa aplicação é ser uma "Ponte" entre a internet HTTP (nosso Middleware) e o mundo UDP restrito e perigoso dos switchers ATEM.

- `atem_server.py`: O cérebro do servidor. Ele inicializa uma conexão com o ATEM em background usando a biblioteca `PyATEMMax` e expõe rotas HTTP (`/state`, `/cut`, `/auto`, `/input`) na porta `8000`.
- `config.json`: O coração do sistema de rede. Define o IP exato onde a mesa de corte física está localizada.
- `requirements.txt`: Lista de dependências Python.
- `Dockerfile`: O projeto de montagem do Container Docker isolado.

## 🤖 Para Agentes de IA

**Grau de Modificação:** Muito Crítico.
**Pode quebrar o sistema?** Sim. Se você quebrar este servidor, os painéis do usuário deixarão de se comunicar com o equipamento físico imediatamente.
**Instruções para Codificação:**
- **NÃO** altere a lógica do "Lifespan" (context manager) em `atem_server.py`. Ele foi criado especificamente para resolver incompatibilidades crônicas com o `on_startup` do Starlette que causavam crash-loops no Docker.
- Se o usuário pedir para o painel conseguir realizar um novo tipo de ação (Ex: Ligar uma macro no ATEM, ou colocar um Chroma Key), você **pode e deve** codificar essa nova rota diretamente em `atem_server.py`.
- Lembre-se: O servidor só pode expor a porta `8000`. O container cuidará do resto no `docker-compose.yml`.

## 👤 Para Leigos

**Posso deletar algo daqui?** ABSOLUTAMENTE NÃO. Nada!
**Como usar?** 
Você não precisa encostar em nada aqui. A única exceção de toda a pasta é o arquivo `config.json`.
Se a sua produtora trocar de rede ou o ATEM mudar de IP, é lá que você deve entrar, alterar o IP para o novo, e reiniciar os computadores.

> [!CAUTION]
> Ao mudar o `config.json`, garanta sempre que o IP inserido pertença à mesma sub-rede (mesma família de IPs) que o cabo de rede do computador. Caso contrário, o servidor acusará Timeout eterno (aprendemos isso do jeito difícil).
