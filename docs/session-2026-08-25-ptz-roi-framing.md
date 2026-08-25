# OmniMix - Resumo da Sessão: Enquadramento Inteligente PTZ por ROI (16:9)

**Data:** 25 de Agosto de 2026  
**Módulo:** Controle PTZ / VISCA / Enquadramento Inteligente por Região de Interesse (ROI)  
**Autor:** Antigravity (Pair Programming com Usuário)  
**Commit:** `e0f39d1` (`feat(ptz): Enquadramento inteligente por ROI 16:9 travado com atalho CTRL e curvas ópticas VISCA`)

---

## 🎯 1. A Ideia e Objetivo Original

O objetivo principal desta sessão foi desenvolver e calibrar um sistema inovador de **Enquadramento Inteligente por ROI (Region of Interest)** para câmeras robóticas PTZ (protocolo Sony VISCA over IP / UDP):

1. **Seleção Travada em 16:9**: O operador desenha uma caixa no preview da câmera. Essa caixa **deve ser obrigatoriamente travada na proporção de aspecto 16:9**, impedindo distorções anamórficas ou caixas livres.
2. **Enquadramento Óptico Automático**: A câmera calcula os ângulos de deslocamento em Pan (horizontal) e Tilt (vertical) e a quantidade exata de Zoom óptico necessária para fazer com que a área delimitada pelo operador preencha exatamente todo o quadro da transmissão.
3. **Sincronia Cinemática Obrigatória**: O movimento de Pan e Tilt deve terminar **junto com o Zoom** ou, quando não for possível, o Zoom deve terminar depois. **Jamais o Zoom pode terminar antes de Pan e Tilt ainda estarem em movimento**.
4. **Comportamento nos Limites da Lente**: Se a área selecionada for extremamente pequena e distante, a câmera deve aplicar o zoom óptico máximo disponível (ex: 20x). Quando a área for ampla, deve aplicar zoom proporcional suave.

---

## 🔬 2. Os Problemas Enfrentados & Diagnósticos

Durante as baterias de testes ao vivo com a câmera física real, surgiram desafios ópticos, matemáticos, de protocolo VISCA e de experiência de usuário (UX):

### Problema A: Distorção de Proporção e Letras Pretas (Letterbox / Pillarbox)
- **Causa**: O widget de visualização no frontend frequentemente não possui proporção exata de 16:9 devido ao redimensionamento da janela do dashboard. O vídeo exibe faixas pretas nas bordas.
- **Efeito**: Clicar na tela calculava o centro com base nas dimensões brutas da `<div>` e não no vídeo ativo real, gerando erro angular acumulado.

### Problema B: Não-Linearidade da Curva de Zoom Sony VISCA
- **Causa**: O registro de zoom VISCA (`0x0000` a `0x4000`) **não é linear**. Em uma lente 20x, 2x de aproximação consome 35% do curso do registrador (`0x16A1`), 4x consome 60% (`0x2628`), e os últimos 10x de zoom ficam comprimidos nos 17% finais do registrador.
- **Efeito**: Cálculos de zoom lineares faziam a câmera dar pouquíssimo zoom em áreas pequenas e parar antes da aproximação desejada.

### Problema C: Inquiries Assíncronos UDP e "Zoom Central Fantasma"
- **Causa**: Ao tentar implementar posicionamento absoluto consultando a posição atual via inquéritos VISCA UDP (`81 09 06 12 FF`), câmeras que não respondem à porta efêmera causavam timeout. O sistema caía num fallback de coordenadas `(0, 0)`.
- **Efeito**: A câmera acreditava que a posição atual era a origem e voava para o centro absoluto da sala com zoom máximo descontrolado.

### Problema D: Contaminação de Estado Óptico (FOV vs Zoom Prévio)
- **Causa**: No 1º enquadramento em plano aberto (Wide 1.0x), o campo de visão (HFOV) é de $60^\circ$. Mas após a câmera já estar em 4x de zoom, o campo de visão real da lente física encolhe para apenas $15^\circ$. O código continuava calculando Pan e Tilt como se o plano ainda estivesse em $60^\circ$.
- **Efeito**: O 1º enquadramento funcionava perfeitamente. No 2º enquadramento (com a câmera já aproximada), ela girava um ângulo 4x maior do que o necessário, arremessando a câmera para fora da cena. Além disso, ao dar Zoom Out manual, o estado de zoom no React continuava retendo o valor antigo (4x), corrompendo as seleções posteriores.

### Problema E: Conflito de Interface e Bloqueio dos Controles Normais
- **Causa**: A camada de captura de clique do ROI cobria 100% do vídeo.
- **Efeito**: O operador não conseguia usar o Manche (joystick virtual), o D-Pad, os botões de Presets nem dar Zoom Out sem antes desligar o botão `ROI ON`. Ao desligar e ligar o ROI, a camada era remontada e quebrava o fluxo de trabalho.

### Problema F: Race Condition Assíncrona no React (`handleRoiPointerUp`)
- **Causa**: O evento de soltar o mouse (`PointerUp`) lia a variável de estado `framingCalc` que estava assíncrona no ciclo de renderização anterior.
- **Efeito**: Ao desenhar um 3º ROI em outro canto, o código despachava os parâmetros do 2º ROI, fazendo a câmera voltar para a posição anterior.

### Problema G: Polling Repetitivo de ATEM e vMix Inundando os Logs
- **Causa**: Quando o switcher ATEM ou o vMix estavam desligados, as rotas de backend disparavam logs de erro a cada 1-2 segundos.
- **Efeito**: Terminal ficava ilegível e dificultava a leitura dos comandos VISCA.

---

## 🛠️ 3. As Soluções Implementadas

### Solução 1: Geometria 16:9 Estrita e Viewport Ativo
- **`getVideoViewportBounds`**: Desconta automaticamente as faixas pretas horizontais ou verticais, mapeando o retângulo ativo real do vídeo.
- **`getStrict16x9Box`**: Implementa algoritmo de trava matemática de arraste que força proporção $16/9 = 1.7778$ com contenção inteligente dentro dos limites do viewport.

### Solução 2: Curva Óptica Sony VISCA (`SONY_VISCA_ZOOM_TABLE`)
- Mapeamento exato da tabela de conversão Magnificação $\leftrightarrow$ Registrador VISCA:
  - `1.0x` $\to$ `0x0000`
  - `2.0x` $\to$ `0x16A1` (5.793)
  - `4.0x` $\to$ `0x2628` (9.768)
  - `5.0x` $\to$ `0x2A1D` (10.781)
  - `10.0x` $\to$ `0x3513` (13.587)
  - `20.0x` $\to$ `0x4000` (16.384)
- **`magnificationToViscaZoom`** e **`viscaZoomToMagnification`**: Interpolação linear precisa entre os degraus oficiais da Sony.

### Solução 3: Sincronização Cinemática Pan/Tilt vs Zoom
- Cálculo de velocidade proporcional entre os eixos:
  $$Speed_{Tilt} = \text{round}\left(Speed_{Pan} \cdot \frac{20}{24} \cdot \frac{|\Delta\text{Tilt}|}{|\Delta\text{Pan}|}\right)$$
- Introdução de **`zoomDelayMs`**: Se a rotação mecânica de Pan/Tilt levar mais tempo que o acionamento do zoom óptico, o comando de zoom aguarda o atraso calculado antes de disparar, garantindo que o zoom nunca termine antes de Pan e Tilt.

### Solução 4: Arquitetura Pura, Sem Estados Ocultos e Cálculo Síncrono
- **Eliminação de variáveis acumulativas descontroladas**: A matemática do ROI passou a ser puramente geométrica a partir da visualização da tela no instante do clique.
- **Cálculo síncrono no `handleRoiPointerUp`**: As coordenadas `(startX, startY ➔ endX, endY)` são calculadas no exato milissegundo do disparo, eliminando qualquer race condition com o ciclo de renderização do React.

### Solução 5: Ativação por Tecla `CTRL` (UX Profissional)
- O ROI permanece **sempre ativado em segundo plano** (`roiActive = true`), sem risco de perda de calibração ou desmontagem de listeners.
- **Operação Normal**: A camada de vídeo fica com `pointerEvents: none`. O operador pode usar o Manche (joystick 360°), o D-Pad, chamar Presets e clicar em qualquer controle sem nenhuma interferência.
- **Operação de ROI**: Basta **segurar a tecla `CTRL`** no teclado! O cursor vira crosshair e o operador arrasta a caixa 16:9 livremente sobre o vídeo (mesmo por cima de outros botões). Ao soltar o mouse, o enquadramento é executado na hora.

### Solução 6: Botão `1x WIDE` e Correção de Rotas
- Adicionado botão dedicado azul **`1x WIDE`** na barra superior para retorno imediato ao plano aberto geral.
- Registrada a rota `POST /api/ptz/zoom-direct` no Express (`routes/ptz.mjs`).

### Solução 7: Silenciamento Total de Logs de Polling
- Suprimidos todos os logs contínuos de erro de conexão do ATEM (`routes/atem.mjs`) e do vMix (`routes/vmix.mjs`) quando os equipamentos estiverem desligados, mantendo o terminal 100% limpo.

---

## 📁 4. Arquivos Modificados & Criados

| Arquivo | Descrição das Mudanças |
|---|---|
| `src/utils/ptzMath.ts` | Algoritmos de proporção 16:9, viewport ativo, tabela óptica Sony VISCA, cálculo de framing angular e sincronia de velocidades. |
| `src/components/PTZWidget.tsx` | Integração do atalho `CTRL` para ROI, cálculo síncrono no PointerUp, botão `1x WIDE` no Top Bar, trims finos na aba CFG e eliminação de overlays conflitantes. |
| `backend/visca_controller.mjs` | Orquestrador `executeRoiFraming` com envio de timing de velocidades e atraso de zoom sincronizado (`zoomDelayMs`). |
| `routes/ptz.mjs` | Rota `POST /api/ptz/zoom-direct` e endpoint `POST /api/ptz/roi-frame`. |
| `routes/atem.mjs` | Silenciamento total de logs repetitivos de polling quando ATEM estiver offline. |
| `routes/vmix.mjs` | Silenciamento total de logs repetitivos de polling quando vMix estiver offline. |
| `scripts/diagnostics/*` | Scripts de diagnóstico e testes ópticos automatizados (`test_ptz_roi.mjs`, `test_multistep_roi.mjs`, `test_sony_zoom.mjs`). |

---

## 🏁 5. Conclusão e Estado do Projeto

O recurso de **Enquadramento Inteligente por ROI** atingiu maturidade operacional completa e comportamento cinematográfico profissional:
- **Precisão Geométrica**: Centralização milimétrica e aproximação fiel ao tamanho da caixa desenhada.
- **Fluidez de Operação**: O operador transita entre Manche, Presets e Enquadramento por ROI via tecla `CTRL` sem precisar ligar/desligar modos ou sofrer com bloqueio de interface.
- **Estabilidade do Backend**: Código modular, silencioso e sem race conditions assíncronas.
