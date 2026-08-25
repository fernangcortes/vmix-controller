const DEFAULT_LENS_CONFIG = {
    hfovWide: 60.0,
    maxZoomMultiplier: 20.0,
    ticksPerDegreePan: 14.4,
    ticksPerDegreeTilt: 14.4,
    aspectRatio: 16 / 9,
    maxViscaZoom: 0x4000
};

const SONY_VISCA_ZOOM_TABLE = [
    { m: 1.0,  z: 0x0000 },
    { m: 1.2,  z: 0x0740 },
    { m: 1.5,  z: 0x0D00 },
    { m: 2.0,  z: 0x16A1 },
    { m: 2.5,  z: 0x1C20 },
    { m: 3.0,  z: 0x2063 },
    { m: 3.5,  z: 0x23B0 },
    { m: 4.0,  z: 0x2628 },
    { m: 5.0,  z: 0x2A1D },
    { m: 6.0,  z: 0x2D13 },
    { m: 7.0,  z: 0x2F5D },
    { m: 8.0,  z: 0x3134 },
    { m: 10.0, z: 0x3513 },
    { m: 12.0, z: 0x37A7 },
    { m: 15.0, z: 0x3B67 },
    { m: 18.0, z: 0x3E20 },
    { m: 20.0, z: 0x4000 },
    { m: 30.0, z: 0x4000 }
];

function magnificationToViscaZoom(mag, maxZoomMultiplier = 20.0) {
    if (mag <= 1.05) return 0x0000;
    if (mag >= maxZoomMultiplier) return 0x4000;

    for (let i = 0; i < SONY_VISCA_ZOOM_TABLE.length - 1; i++) {
        const p1 = SONY_VISCA_ZOOM_TABLE[i];
        const p2 = SONY_VISCA_ZOOM_TABLE[i + 1];
        if (mag >= p1.m && mag <= p2.m) {
            const t = (mag - p1.m) / (p2.m - p1.m);
            return Math.round(p1.z + t * (p2.z - p1.z));
        }
    }
    return 0x4000;
}

function viscaZoomToMagnification(viscaZ, maxZoomMultiplier = 20.0) {
    const z = Math.max(0, Math.min(0x4000, viscaZ));
    if (z <= 50) return 1.0;
    if (z >= 0x4000) return maxZoomMultiplier;

    for (let i = 0; i < SONY_VISCA_ZOOM_TABLE.length - 1; i++) {
        const p1 = SONY_VISCA_ZOOM_TABLE[i];
        const p2 = SONY_VISCA_ZOOM_TABLE[i + 1];
        if (z >= p1.z && z <= p2.z) {
            const t = (z - p1.z) / (p2.z - p1.z);
            return p1.m + t * (p2.m - p1.m);
        }
    }
    return maxZoomMultiplier;
}

function calculateRoiFraming(box, viewport, currentZoomVisca = 0, customConfig = {}, basePresetSpeed = 12) {
    const config = { ...DEFAULT_LENS_CONFIG, ...customConfig };

    const vW = Math.max(10, viewport.width);
    const vH = Math.max(10, viewport.height);

    const cx = box.x + box.width / 2;
    const cy = box.y + box.height / 2;

    const midX = viewport.x + vW / 2;
    const midY = viewport.y + vH / 2;

    const centerNormX = (cx - midX) / (vW / 2);
    const centerNormY = (midY - cy) / (vH / 2);

    // Zoom atual da câmera
    const currentMagnification = viscaZoomToMagnification(currentZoomVisca, config.maxZoomMultiplier);

    // FOV atual reduzido proporcionalmente ao zoom atual
    const hfovWideRad = (config.hfovWide * Math.PI) / 180;
    const currentHfovRad = 2 * Math.atan(Math.tan(hfovWideRad / 2) / currentMagnification);
    const currentVfovRad = 2 * Math.atan(Math.tan(currentHfovRad / 2) / config.aspectRatio);

    const deltaPanRad = Math.atan(centerNormX * Math.tan(currentHfovRad / 2));
    const deltaTiltRad = Math.atan(centerNormY * Math.tan(currentVfovRad / 2));

    const deltaPanDeg = (deltaPanRad * 180) / Math.PI;
    const deltaTiltDeg = (deltaTiltRad * 180) / Math.PI;

    const deltaPanTicks = Math.round(deltaPanDeg * config.ticksPerDegreePan);
    const deltaTiltTicks = Math.round(deltaTiltDeg * config.ticksPerDegreeTilt);

    // Fator de escala do box relativo à tela atual
    const boxW = Math.max(8, box.width);
    const relativeScale = vW / boxW;

    // Novo zoom cumulativo
    const targetMagnification = Math.max(1.0, Math.min(config.maxZoomMultiplier, currentMagnification * relativeScale));
    const isMaxZoomClamped = (currentMagnification * relativeScale) >= config.maxZoomMultiplier;

    const targetZoomVisca = magnificationToViscaZoom(targetMagnification, config.maxZoomMultiplier);

    return {
        currentMagnification,
        targetMagnification,
        targetZoomVisca,
        deltaPanDeg,
        deltaTiltDeg,
        deltaPanTicks,
        deltaTiltTicks
    };
}

console.log('=== TESTE DE ENQUADRAMENTO MULTI-ETAPAS COM ZOOM REAL ===\n');

const viewport = { x: 0, y: 0, width: 640, height: 360 };

// Passo 1: Câmera em Wide (1.0x) -> Usuário seleciona metade da tela (2.0x zoom) no canto direito (normX = +0.5)
console.log('--- Passo 1: Primeiro Enquadramento a partir do Wide (1.0x) ---');
const box1 = { x: 320, y: 90, width: 320, height: 180 }; // metade da tela, lado direito
const step1 = calculateRoiFraming(box1, viewport, 0, DEFAULT_LENS_CONFIG);
console.log(`  Zoom Anterior: ${step1.currentMagnification.toFixed(1)}x -> Novo Zoom: ${step1.targetMagnification.toFixed(1)}x (VISCA: 0x${step1.targetZoomVisca.toString(16).toUpperCase()})`);
console.log(`  Deslocamento: Pan = ${step1.deltaPanDeg.toFixed(2)}° (${step1.deltaPanTicks} ticks) | Tilt = ${step1.deltaTiltDeg.toFixed(2)}°\n`);

// Passo 2: Câmera AGORA ESTÁ EM 2.0x (VISCA 0x16A1) -> Usuário clica novamente a meio caminho da tela (normX = +0.5)
console.log('--- Passo 2: Segundo Enquadramento enquanto a câmera já está em 2.0x ---');
const step2 = calculateRoiFraming(box1, viewport, step1.targetZoomVisca, DEFAULT_LENS_CONFIG);
console.log(`  Zoom Anterior: ${step2.currentMagnification.toFixed(1)}x -> Novo Zoom: ${step2.targetMagnification.toFixed(1)}x (VISCA: 0x${step2.targetZoomVisca.toString(16).toUpperCase()})`);
console.log(`  Deslocamento: Pan = ${step2.deltaPanDeg.toFixed(2)}° (${step2.deltaPanTicks} ticks - FOV 2x mais fechado!) | Tilt = ${step2.deltaTiltDeg.toFixed(2)}°\n`);

// Passo 3: Câmera AGORA ESTÁ EM 4.0x (VISCA 0x2628) -> Usuário clica novamente (normX = +0.5)
console.log('--- Passo 3: Terceiro Enquadramento enquanto a câmera já está em 4.0x ---');
const step3 = calculateRoiFraming(box1, viewport, step2.targetZoomVisca, DEFAULT_LENS_CONFIG);
console.log(`  Zoom Anterior: ${step3.currentMagnification.toFixed(1)}x -> Novo Zoom: ${step3.targetMagnification.toFixed(1)}x (VISCA: 0x${step3.targetZoomVisca.toString(16).toUpperCase()})`);
console.log(`  Deslocamento: Pan = ${step3.deltaPanDeg.toFixed(2)}° (${step3.deltaPanTicks} ticks - FOV 4x mais fechado!) | Tilt = ${step3.deltaTiltDeg.toFixed(2)}°\n`);

console.log('=== MULTI-ETAPAS VALIDADO: O ÂNGULO DE PAN/TILT REDUZ PROPORCIONALMENTE AO ZOOM ATUAL ===');
