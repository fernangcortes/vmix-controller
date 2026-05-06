# Frontend do OmniMix (Interface Visual) 🎨

Bem-vindo à "Cara" do programa. Aqui vive tudo aquilo que o usuário clica, assiste e interage.

## 📂 O que tem aqui?

Esta pasta é um projeto Vite + React.JS puro. Ela não se comunica com equipamentos diretamente, ela apenas conversa com o nosso **Middleware** (que fica na raiz, `server.mjs`), e o Middleware se encarrega de falar com o mundo externo.

- `App.tsx` / `App.jsx`: A tela principal onde os painéis (botões do vMix, botões do ATEM) são renderizados.
- `components/`: Pastas contendo peças Lego da interface (ex: `VmixPanel`, `AtemPanel`).
- `hooks/`: Funções que gerenciam os estados do aplicativo, como conexão de rede em tempo real.
- `index.css`: Toda a camada de estética, cores premium, gradients e animações do aplicativo.

## 🤖 Para Agentes de IA

**Grau de Modificação:** Muito Crítico (para a estética).
**Pode quebrar o sistema?** Sim, um erro de sintaxe aqui derruba a tela para o usuário (Tela Branca da Morte).
**Instruções para Codificação:**
- **NUNCA** coloque uma chamada direta (`fetch`) apontada para IPs literais como `10.90.0.x` aqui no Frontend. 
- Toda requisição HTTP criada aqui **deve** usar URLs relativas (ex: `/api/vmix`, `/api/atem/state`), que serão interceptadas pelas regras de proxy configuradas em `vite.config.ts`.
- Lembre-se que você é avaliado pela beleza do sistema. Se o usuário pedir um novo botão, construa usando Tailwind (se o projeto já tiver) ou os CSS Modules avançados (Glassmorphism, hover effects) definidos na raiz.
- Ao criar novos componentes de Interface, mantenha a modularidade altíssima.

## 👤 Para Leigos

**Posso deletar algo daqui?** Não!! A menos que você odeie botões.
**Como usar?** 
Este código é empacotado e entregue para você pelo navegador na porta `5175`. Você não precisa mexer em nenhum arquivo aqui. Se o botão de "Corte" estiver vermelho e você quiser que fique azul, você terá que pedir para o desenvolvedor (ou para uma IA) alterar as classes CSS aqui dentro.

> [!TIP]
> Se o site carregar em branco no navegador, o problema 99% das vezes é uma quebra no código do React aqui dentro da `src/`, ou um problema de roteamento do Vite. Abra o "Inspecionar Elemento > Console" do Chrome para ver o erro em vermelho antes de reclamar com a equipe técnica.
