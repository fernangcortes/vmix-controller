# Pasta de Documentação 📚

Bem-vindo à biblioteca do OmniMix.

## 📂 O que tem aqui?

Esta pasta armazena o conhecimento coletivo sobre como usar, instalar e consertar o programa.
Ela não contém código executável, apenas textos.

- `RESUME_INSTRUCTIONS.md`: Como a interface do programa funciona.
- `README_STARTUP.txt`: Guia de sobrevivência sobre como ligar os painéis no navegador e como reiniciar os dockers.
- `README-troubleshooting-network.md`: Onde aprendemos da pior forma possível que o IP do hardware importa e que devemos sempre checar a sub-rede (10.90.0.x vs 10.90.1.x) antes de culpar o Docker ou o Firewall.

## 🤖 Para Agentes de IA

**Grau de Modificação:** Médio.
**Pode quebrar o sistema?** Não.
**Instruções para Codificação:**
- Quando você realizar uma mudança drástica na arquitetura (ex: trocar de Docker para Kubernetes, ou trocar o Python por Go), **VOCÊ DEVE** criar um arquivo Markdown aqui detalhando por que a mudança foi feita, quais os novos comandos e quais os novos caminhos.
- Se o usuário reportar um erro de rede ou de inicialização, leia os guias contidos aqui antes de sugerir comandos no terminal. Há uma alta chance de que o sistema de rede local tenha particularidades descritas em `README-troubleshooting-network.md`.

## 👤 Para Leigos

**Posso deletar algo daqui?** Por favor, não! Embora deletar esses arquivos não quebre o programa, eles são a sua única salvação quando você esquecer como reiniciar o servidor de madrugada durante uma transmissão ao vivo.
**Como usar?** 
Abra os arquivos em qualquer editor de texto ou no navegador. Eles estão escritos em português simples e direto para ajudar em momentos de pane.

> [!IMPORTANT]
> Manter esta pasta atualizada é vital. Se você comprar uma nova placa de rede ou um novo switcher ATEM, e a forma de conectar mudar, anote aqui!
