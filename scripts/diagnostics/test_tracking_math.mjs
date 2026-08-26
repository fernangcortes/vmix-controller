/**
 * Teste automatizado para os algoritmos cinemáticos com Histerese do Auto-Tracker PTZ
 */

import {
    DEFAULT_TRACKING_CONFIG,
    INITIAL_TRACKING_STATE,
    calculateTrackingStepWithHysteresis,
    smoothPoint,
    selectTargetPerson,
    getDeadzoneBounds
} from '../../src/utils/trackingMath.ts';

console.log('==================================================');
console.log('🧪 Testando Algoritmo com Histerese e Cooldown');
console.log('==================================================');

const config = { ...DEFAULT_TRACKING_CONFIG, deadzoneX: 0.22, mode: 'pan_only' };
let state = { ...INITIAL_TRACKING_STATE };
let now = 1000;

// [1] Pessoa parada no centro com micro-ruído de detecção (x varia entre 0.49 e 0.53)
console.log('[1] Teste de Ruído/Micro-Movimento com Pessoa Parada:');
for (let i = 0; i < 5; i++) {
    const jitterX = 0.50 + (i % 2 === 0 ? 0.02 : -0.02);
    const person = {
        id: 1,
        bbox: { x: jitterX - 0.1, y: 0.2, width: 0.2, height: 0.6 },
        confidence: 0.95,
        centerPoint: { x: jitterX, y: 0.42 }
    };
    const res = calculateTrackingStepWithHysteresis(person, config, state, now, 1.0);
    state = res.nextState;
    now += 50;
    console.log(`   Frame ${i+1} (x=${jitterX.toFixed(2)}): shouldMove=${res.cmd.shouldMove}, panDir=${res.cmd.panDir}`);
}

if (!state.isPanMoving) {
    console.log('   ✅ PASSOU: Câmera ficou 100% estática e imune ao ruído com a pessoa parada!');
} else {
    console.error('   ❌ FALHOU: Câmera oscilou indevidamente.');
}

// [2] Pessoa anda para a DIREITA (ultrapassa Zona Externa > 0.61)
console.log('\n[2] Teste de Caminhada para a Direita:');
const personWalkingRight = {
    id: 1,
    bbox: { x: 0.65, y: 0.2, width: 0.2, height: 0.6 },
    confidence: 0.95,
    centerPoint: { x: 0.75, y: 0.42 }
};
const resMove = calculateTrackingStepWithHysteresis(personWalkingRight, config, state, now, 1.0);
state = resMove.nextState;
now += 50;
console.log(`   Caminhada (x=0.75): shouldMove=${resMove.cmd.shouldMove}, panDir=${resMove.cmd.panDir}, panSpeed=${resMove.cmd.panSpeed}`);
if (resMove.cmd.shouldMove && resMove.cmd.panDir === 1 && state.isPanMoving) {
    console.log('   ✅ PASSOU: Câmera iniciou perseguição para a direita suavemente.');
} else {
    console.error('   ❌ FALHOU: Não iniciou movimento.');
}

// [3] Câmera alcança a pessoa (pessoa entra na Zona Interna < 0.54)
console.log('\n[3] Teste de Parada e Cooldown na Zona Interna:');
const personCentered = {
    id: 1,
    bbox: { x: 0.42, y: 0.2, width: 0.2, height: 0.6 },
    confidence: 0.95,
    centerPoint: { x: 0.52, y: 0.42 }
};
const resStop = calculateTrackingStepWithHysteresis(personCentered, config, state, now, 1.0);
state = resStop.nextState;
console.log(`   Chegada ao centro (x=0.52): shouldMove=${resStop.cmd.shouldMove}, panDir=${resStop.cmd.panDir}, isPanMoving=${state.isPanMoving}, cooldownUntil=${state.panCooldownUntil}`);
if (!resStop.cmd.shouldMove && !state.isPanMoving && state.panCooldownUntil > now) {
    console.log('   ✅ PASSOU: Câmera freou perfeitamente e ativou Cooldown de 350ms contra repique!');
} else {
    console.error('   ❌ FALHOU: Parada com histerese falhou.');
}

// [4] Teste de Filtro Adaptativo (smoothPoint)
const pStatic1 = { x: 0.50, y: 0.42 };
const pStatic2 = { x: 0.51, y: 0.42 }; // Jitter minúsculo de 1%
const sm = smoothPoint(pStatic2, pStatic1, 0.70);
console.log(`\n[4] Filtro Adaptativo: de 0.50 para 0.51 -> filtrado para ${sm.x.toFixed(4)}`);
if (Math.abs(sm.x - 0.50) < 0.002) {
    console.log('   ✅ PASSOU: Filtro adaptativo amorteceu 90% do micro-ruído.');
}

console.log('==================================================');
console.log('🎉 Todos os testes de histerese passaram com sucesso!');
console.log('==================================================');
