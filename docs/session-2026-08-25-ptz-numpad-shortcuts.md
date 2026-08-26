# OmniMix - Resumo da Sessão: Atalhos no Teclado Numérico para Controle PTZ

**Data:** 25 de Agosto de 2026  
**Módulo:** Controle PTZ / VISCA / Atalhos de Teclado Numérico (Numpad Shortcuts)  
**Autor:** Antigravity (Pair Programming com Usuário)  

---

## 🎯 1. Objetivo da Sessão

Implementar controle ergonômico e profissional de câmeras PTZ motorizadas (Sony VISCA over IP / UDP) diretamente pelo teclado numérico físico (Numpad), transformando-o em um manche de controle com suporte a movimentações diagonais, centralização (Home), controle contínuo de zoom e gerenciamento rápido de posições pré-definidas (Presets):

1. **Movimentação Estilo Manche com Diagonais**:
   - `8`: Cima (Tilt Up)
   - `2`: Baixo (Tilt Down)
   - `4`: Esquerda (Pan Left)
   - `6`: Direita (Pan Right)
   - `7`: Diagonal Superior Esquerda (Up-Left)
   - `9`: Diagonal Superior Direita (Up-Right)
   - `1`: Diagonal Inferior Esquerda (Down-Left)
   - `3`: Diagonal Inferior Direita (Down-Right)
   - Suporte a combinações simultâneas de teclas ortogonais (ex: segurar `8` e `6` combina para `Up-Right`).
2. **Centralização Rápida (Home)**:
   - Tecla `5`: Centraliza a câmera via comando nativo VISCA Home (`81 01 06 04 FF`), zera o manche e ilumina a mira central.
3. **Zoom Progressivo**:
   - Tecla `+` (`NumpadAdd` / `+`): Zoom In com rampa suave de aceleração.
   - Tecla `-` (`NumpadSubtract` / `-`): Zoom Out com rampa suave de aceleração.
4. **Gerenciamento de Posições (Presets)**:
   - `Ctrl + [1..9]`: Chama a posição salva correspondente com feedback no HUD (`📍 Chamando Posição X`).
   - `Shift + [1..9]` ou `Ctrl + Shift + [1..9]`: Salva a posição atual da câmera no slot correspondente com toast no HUD (`💾 Posição X Salva!`).

---

## 🔬 2. Desafios Enfrentados & Soluções Técnicas

### Desafio 1: Inversão de NumLock e Códigos de Navegação no Windows
- **Problema**: No sistema operacional Windows, ao segurar a tecla `Shift` junto com o teclado numérico (com o NumLock ligado), o Windows temporariamente desativa o NumLock e emite códigos de navegação (`NumpadEnd`, `NumpadDown`, `NumpadPageDown`, etc.) ou símbolos (`!`, `@`, `#`, etc.).
- **Solução**: O helper `extractNumberFromKey` foi estruturado para mapear tanto os códigos de teclado (`codeMap`) quanto os caracteres gerados (`keyMap`):
  - Slot 1: `Numpad1`, `Digit1`, `NumpadEnd`, `1`, `End`, `!`
  - Slot 2: `Numpad2`, `Digit2`, `NumpadDown`, `2`, `ArrowDown`, `@`
  - Slot 3: `Numpad3`, `Digit3`, `NumpadPageDown`, `3`, `PageDown`, `#`
  - Slot 4: `Numpad4`, `Digit4`, `NumpadLeft`, `4`, `ArrowLeft`, `$`
  - Slot 5: `Numpad5`, `Digit5`, `NumpadClear`, `5`, `Clear`, `%`
  - Slot 6: `Numpad6`, `Digit6`, `NumpadRight`, `6`, `ArrowRight`, `¨`, `^`, `&`
  - Slot 7: `Numpad7`, `Digit7`, `NumpadHome`, `7`, `Home`, `/`
  - Slot 8: `Numpad8`, `Digit8`, `NumpadUp`, `8`, `ArrowUp`, `*`
  - Slot 9: `Numpad9`, `Digit9`, `NumpadPageUp`, `9`, `PageUp`, `(`
  - Slot 10 / 0: `Numpad0`, `Digit0`, `NumpadInsert`, `0`, `Insert`, `)`

### Desafio 2: Suporte Dual a Modificadores (`Shift` e `Ctrl+Shift`)
- Para garantir máxima usabilidade em qualquer teclado ou preferência de operador, o disparo de gravação de posição responde tanto a `Shift + [1..9]` quanto a `Ctrl + Shift + [1..9]`.

### Desafio 3: Conflito de Modificadores com Movimento Direcional
- Quando `Ctrl` ou `Shift` estão pressionados com números, o listener intercepta a ação de presets e **não** dispara movimentação mecânica de Pan/Tilt.

### Desafio 4: Animação e Sincronização Visual do Manche
- Ao acionar qualquer direção pelo teclado numérico, o disco virtual do manche (`manchePos`) desloca-se automaticamente na tela indicando a direção ativa em tempo real e retorna ao centro com freio suave ao soltar a tecla.

---

## 📁 3. Arquivos Modificados

| Arquivo | Modificações Realizadas |
|---|---|
| `backend/visca_controller.mjs` | Adicionado comando `VISCA.Home()` (`81 01 06 04 FF`) e suporte a `'home'` e `'center'` no despachador UDP. |
| `routes/ptz.mjs` | Adicionada rota REST `POST /api/ptz/home`. |
| `src/components/PTZWidget.tsx` | Implementação do listener global de teclado para o Numpad, resolução de diagonais, animação do manche virtual, sistema de toasts flutuantes no HUD, badge informativo `⌨️ NUMPAD` e expansão da barra de presets. |
| `README.md` | Atualização do manual de operação do controle PTZ com a tabela de atalhos do teclado numérico. |
