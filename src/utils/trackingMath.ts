/**
 * OmniMix - Motor Cinemático de Rastreamento de Pessoas (PTZ Tracking Math)
 * Algoritmos com Histerese (Schmitt Trigger), Deadzone Dupla, Cooldown de Frenagem e Suavização Adaptativa.
 */

export interface NormalizedBox {
    x: number;      // 0.0 -> 1.0 (canto superior esquerdo)
    y: number;      // 0.0 -> 1.0
    width: number;  // 0.0 -> 1.0
    height: number; // 0.0 -> 1.0
}

export interface TrackedPerson {
    id: number;
    bbox: NormalizedBox;
    confidence: number;
    headPoint?: { x: number; y: number };
    chestPoint?: { x: number; y: number };
    centerPoint: { x: number; y: number };
}

export interface TrackingConfig {
    enabled: boolean;
    engine: 'auto' | 'browser' | 'backend';
    mode: 'pan_only' | 'pan_tilt';
    deadzoneX: number;          // 0.10 -> 0.40 (ex: 0.22 = 22% de tolerância horizontal externa)
    deadzoneY: number;          // 0.10 -> 0.40 (ex: 0.25 = 25% de tolerância vertical)
    headroomRatio: number;      // 0.20 -> 0.60 (ex: 0.42 = peito/ombros)
    anchorMode: 'chest' | 'head' | 'center';
    panInvert: boolean;
    tiltInvert: boolean;
    panSensitivity: number;     // 1 -> 10 (padrão: 4)
    tiltSensitivity: number;    // 1 -> 10 (padrão: 2)
    smoothing: number;          // 0.1 -> 0.9 (padrão: 0.70)
    maxPanSpeed: number;        // 1 -> 12 (padrão: 5)
    maxTiltSpeed: number;       // 1 -> 6 (padrão: 2)
    autoZoom: boolean;
    targetHeightRatio: number;
    zoomTolerance: number;
}

export const DEFAULT_TRACKING_CONFIG: TrackingConfig = {
    enabled: false,
    engine: 'auto',
    mode: 'pan_only',           // Padrão: Rastreamento horizontal sem desvios de tilt
    deadzoneX: 0.22,            // 22% de zona morta externa (firme quando parado)
    deadzoneY: 0.25,            // 25% de zona morta vertical
    headroomRatio: 0.42,        // 42% do topo (Plano Americano / Médio)
    anchorMode: 'chest',        // Peito / Ombros
    panInvert: false,
    tiltInvert: false,
    panSensitivity: 4,          // Sensibilidade suave
    tiltSensitivity: 2,         // Tilt lento
    smoothing: 0.70,            // Alta suavização para estabilidade máxima
    maxPanSpeed: 5,             // Velocidade Pan suave (1 a 5)
    maxTiltSpeed: 2,            // Velocidade Tilt ultra-lenta (1 a 2)
    autoZoom: false,
    targetHeightRatio: 0.55,
    zoomTolerance: 0.15
};

export interface TrackingState {
    isPanMoving: boolean;
    isTiltMoving: boolean;
    lastPanDir: number;
    lastTiltDir: number;
    panCooldownUntil: number;
    tiltCooldownUntil: number;
}

export const INITIAL_TRACKING_STATE: TrackingState = {
    isPanMoving: false,
    isTiltMoving: false,
    lastPanDir: 0,
    lastTiltDir: 0,
    panCooldownUntil: 0,
    tiltCooldownUntil: 0
};

export interface TrackingCommand {
    shouldMove: boolean;
    panDir: number;             // -1 = Esquerda, 0 = Parado, 1 = Direita
    tiltDir: number;            // -1 = Baixo, 0 = Parado, 1 = Cima
    panSpeed: number;           // 0 -> 24
    tiltSpeed: number;          // 0 -> 20
    zoomDir: number;            // -1 = Out, 0 = Parado, 1 = In
    zoomSpeed: number;          // 0 -> 7
    errorX: number;
    errorY: number;
    targetPoint: { x: number; y: number };
    deadzoneBounds: { minX: number; maxX: number; minY: number; maxY: number; targetCenterX: number; targetCenterY: number };
}

/**
 * Filtro Adaptativo para suavizar coordenadas:
 * - Se o movimento for minúsculo (ruído/respiração < 1.5%), aplica congelamento pesado.
 * - Se o apresentador der passos rápidos (> 4%), responde com agilidade.
 */
export function smoothPoint(
    current: { x: number; y: number },
    previous: { x: number; y: number } | null,
    baseSmoothing: number = 0.70
): { x: number; y: number } {
    if (!previous) return current;

    const dist = Math.hypot(current.x - previous.x, current.y - previous.y);

    let alpha = 1.0 - Math.max(0.1, Math.min(0.95, baseSmoothing));
    if (dist < 0.015) {
        alpha = 0.08; // Suavização profunda para eliminar micro-tremor
    } else if (dist > 0.05) {
        alpha = Math.min(0.55, alpha * 2.2); // Aceleração de resposta ao caminhar
    }

    return {
        x: previous.x + alpha * (current.x - previous.x),
        y: previous.y + alpha * (current.y - previous.y)
    };
}

/**
 * Calcula o ponto de ancoragem ideal para o enquadramento (peito, cabeça ou centro do corpo).
 */
export function getPersonAnchor(person: TrackedPerson, config: TrackingConfig): { x: number; y: number } {
    if (config.anchorMode === 'head' && person.headPoint) {
        return person.headPoint;
    }

    if (config.anchorMode === 'center') {
        return {
            x: person.bbox.x + person.bbox.width / 2,
            y: person.bbox.y + person.bbox.height / 2
        };
    }

    // Modo 'chest' (Padrão de Transmissão):
    if (person.chestPoint) {
        return person.chestPoint;
    }

    if (person.headPoint) {
        return {
            x: person.headPoint.x,
            y: person.headPoint.y + person.bbox.height * 0.20
        };
    }

    return {
        x: person.bbox.x + person.bbox.width / 2,
        y: person.bbox.y + person.bbox.height * 0.35
    };
}

/**
 * Calcula os limites da Zona Morta (Deadzone) com base na altura configurada.
 */
export function getDeadzoneBounds(config: TrackingConfig) {
    const targetCenterX = 0.50; // Centro horizontal da tela
    const targetCenterY = config.headroomRatio; // Alvo vertical

    return {
        minX: targetCenterX - config.deadzoneX / 2,
        maxX: targetCenterX + config.deadzoneX / 2,
        minY: targetCenterY - config.deadzoneY / 2,
        maxY: targetCenterY + config.deadzoneY / 2,
        targetCenterX,
        targetCenterY
    };
}

/**
 * Loop principal de controle cinemático com Histerese (Schmitt Trigger) e Cooldown pós-parada.
 * Garante que a câmera NUNCA fique oscilando ou caçando quando a pessoa estiver parada.
 */
export function calculateTrackingStepWithHysteresis(
    targetPerson: TrackedPerson | null,
    config: TrackingConfig,
    state: TrackingState,
    currentTimeMs: number,
    currentZoomMultiplier: number = 1.0
): { cmd: TrackingCommand; nextState: TrackingState } {
    const deadzone = getDeadzoneBounds(config);
    const nextState: TrackingState = { ...state };

    if (!targetPerson) {
        return {
            cmd: {
                shouldMove: false,
                panDir: 0,
                tiltDir: 0,
                panSpeed: 0,
                tiltSpeed: 0,
                zoomDir: 0,
                zoomSpeed: 0,
                errorX: 0,
                errorY: 0,
                targetPoint: { x: 0.5, y: config.headroomRatio },
                deadzoneBounds: deadzone
            },
            nextState: {
                isPanMoving: false,
                isTiltMoving: false,
                lastPanDir: 0,
                lastTiltDir: 0,
                panCooldownUntil: currentTimeMs + 250,
                tiltCooldownUntil: currentTimeMs + 250
            }
        };
    }

    const anchor = getPersonAnchor(targetPerson, config);
    const targetCenterX = 0.50;
    const targetCenterY = config.headroomRatio;

    const diffX = anchor.x - targetCenterX;
    const diffY = anchor.y - targetCenterY;

    // Histerese Horizontal:
    // Zona Externa (gatilho de início): deadzoneX (ex: 22% -> raio 11%)
    // Zona Interna (alvo de parada): deadzoneX * 0.40 (ex: 8.8% -> raio 4.4%)
    const outerRadiusX = config.deadzoneX / 2;
    const innerRadiusX = (config.deadzoneX * 0.40) / 2;

    const opticalDamping = 1.0 / Math.sqrt(Math.max(1.0, currentZoomMultiplier));

    let panDir = 0;
    let panSpeed = 0;
    let errorX = 0;

    // 1. Lógica Pan com Histerese e Cooldown
    if (currentTimeMs >= state.panCooldownUntil) {
        if (!state.isPanMoving) {
            // Em repouso: só acorda se a pessoa ultrapassar a borda externa
            if (Math.abs(diffX) > outerRadiusX) {
                nextState.isPanMoving = true;
                panDir = diffX > 0 ? 1 : -1;
                if (config.panInvert) panDir = -panDir;
                nextState.lastPanDir = panDir;
            }
        } else {
            // Em movimento: continua até a pessoa entrar na zona interna de repouso
            if (Math.abs(diffX) <= innerRadiusX) {
                // Entrou na zona central de repouso -> PARAR e aplicar pausa de amortecimento
                nextState.isPanMoving = false;
                nextState.lastPanDir = 0;
                nextState.panCooldownUntil = currentTimeMs + 350; // 350ms de pausa para evitar efeito pêndulo
                panDir = 0;
            } else {
                panDir = diffX > 0 ? 1 : -1;
                if (config.panInvert) panDir = -panDir;

                // Se a pessoa cruzou pro lado oposto subitamente, interrompe antes de inverter
                if (panDir !== state.lastPanDir && state.lastPanDir !== 0) {
                    nextState.isPanMoving = false;
                    nextState.lastPanDir = 0;
                    nextState.panCooldownUntil = currentTimeMs + 300;
                    panDir = 0;
                } else {
                    nextState.lastPanDir = panDir;
                }
            }
        }

        if (panDir !== 0) {
            const rawDist = Math.abs(diffX) - innerRadiusX;
            errorX = diffX > 0 ? rawDist : -rawDist;
            const computedSpeed = Math.round(rawDist * config.panSensitivity * 16 * opticalDamping);
            panSpeed = Math.min(config.maxPanSpeed, Math.max(1, computedSpeed));
        }
    }

    // 2. Lógica Tilt com Histerese e Cooldown (se habilitado)
    let tiltDir = 0;
    let tiltSpeed = 0;
    let errorY = 0;

    if (config.mode === 'pan_tilt' && currentTimeMs >= state.tiltCooldownUntil) {
        const outerRadiusY = config.deadzoneY / 2;
        const innerRadiusY = (config.deadzoneY * 0.45) / 2;

        if (!state.isTiltMoving) {
            if (Math.abs(diffY) > outerRadiusY) {
                nextState.isTiltMoving = true;
                tiltDir = diffY > 0 ? -1 : 1;
                if (config.tiltInvert) tiltDir = -tiltDir;
                nextState.lastTiltDir = tiltDir;
            }
        } else {
            if (Math.abs(diffY) <= innerRadiusY) {
                nextState.isTiltMoving = false;
                nextState.lastTiltDir = 0;
                nextState.tiltCooldownUntil = currentTimeMs + 400;
                tiltDir = 0;
            } else {
                tiltDir = diffY > 0 ? -1 : 1;
                if (config.tiltInvert) tiltDir = -tiltDir;
                nextState.lastTiltDir = tiltDir;
            }
        }

        if (tiltDir !== 0) {
            const rawDistY = Math.abs(diffY) - innerRadiusY;
            errorY = diffY > 0 ? rawDistY : -rawDistY;
            const computedTiltSpeed = Math.round(rawDistY * config.tiltSensitivity * 10 * opticalDamping);
            tiltSpeed = Math.min(config.maxTiltSpeed, Math.max(1, computedTiltSpeed));
        }
    }

    const shouldMove = panDir !== 0 || tiltDir !== 0;

    return {
        cmd: {
            shouldMove,
            panDir,
            tiltDir,
            panSpeed,
            tiltSpeed,
            zoomDir: 0,
            zoomSpeed: 0,
            errorX,
            errorY,
            targetPoint: anchor,
            deadzoneBounds: deadzone
        },
        nextState
    };
}

/**
 * Função de retrocompatibilidade para chamadas diretas sem estado.
 */
export function calculateTrackingStep(
    targetPerson: TrackedPerson | null,
    config: TrackingConfig,
    currentZoomMultiplier: number = 1.0
): TrackingCommand {
    const res = calculateTrackingStepWithHysteresis(
        targetPerson,
        config,
        INITIAL_TRACKING_STATE,
        Date.now(),
        currentZoomMultiplier
    );
    return res.cmd;
}

/**
 * Seleciona a melhor pessoa para travar o rastreamento (Target Lock).
 */
export function selectTargetPerson(
    persons: TrackedPerson[],
    lockedId: number | null,
    clickPoint: { x: number; y: number } | null,
    previousTarget: TrackedPerson | null
): TrackedPerson | null {
    if (!persons || persons.length === 0) return null;

    if (clickPoint) {
        let bestDist = Infinity;
        let bestMatch: TrackedPerson | null = null;
        for (const p of persons) {
            const cx = p.bbox.x + p.bbox.width / 2;
            const cy = p.bbox.y + p.bbox.height / 2;
            const dist = Math.hypot(cx - clickPoint.x, cy - clickPoint.y);
            if (dist < bestDist && dist < 0.30) {
                bestDist = dist;
                bestMatch = p;
            }
        }
        if (bestMatch) return bestMatch;
    }

    if (lockedId !== null) {
        const match = persons.find(p => p.id === lockedId);
        if (match) return match;
    }

    if (previousTarget) {
        const prevAnchor = previousTarget.centerPoint;
        let closestDist = Infinity;
        let closestPerson: TrackedPerson | null = null;
        for (const p of persons) {
            const dist = Math.hypot(p.centerPoint.x - prevAnchor.x, p.centerPoint.y - prevAnchor.y);
            if (dist < closestDist) {
                closestDist = dist;
                closestPerson = p;
            }
        }
        if (closestPerson && closestDist < 0.35) {
            return closestPerson;
        }
    }

    let bestScore = -Infinity;
    let selected: TrackedPerson | null = null;
    for (const p of persons) {
        const cx = p.bbox.x + p.bbox.width / 2;
        const distFromCenter = Math.abs(cx - 0.5);
        const score = p.confidence * (1.0 - distFromCenter);
        if (score > bestScore) {
            bestScore = score;
            selected = p;
        }
    }

    return selected;
}
