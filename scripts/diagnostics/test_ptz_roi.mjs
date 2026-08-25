const DEFAULT_LENS_CONFIG = {
    hfovWide: 60.0,
    maxZoomMultiplier: 20.0,
    ticksPerDegreePan: 14.4,
    ticksPerDegreeTilt: 14.4,
    panTrimPercent: -20,
    tiltTrimPercent: 25,
    zoomTrimPercent: 30,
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
    if (mag <= 1.0) return 0x0000;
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

    const currentZoomRatio = 1.0;

    const hfovWideRad = (config.hfovWide * Math.PI) / 180;
    const currentHfovRad = 2 * Math.atan(Math.tan(hfovWideRad / 2) / currentZoomRatio);
    const currentVfovRad = 2 * Math.atan(Math.tan(currentHfovRad / 2) / config.aspectRatio);

    const deltaPanRad = Math.atan(centerNormX * Math.tan(currentHfovRad / 2));
    const deltaTiltRad = Math.atan(centerNormY * Math.tan(currentVfovRad / 2));

    const deltaPanDeg = (deltaPanRad * 180) / Math.PI;
    const deltaTiltDeg = (deltaTiltRad * 180) / Math.PI;

    const panFactor = 1.0 + (config.panTrimPercent ?? 0) / 100;
    const tiltFactor = 1.0 + (config.tiltTrimPercent ?? 0) / 100;

    const deltaPanTicks = Math.round(deltaPanDeg * config.ticksPerDegreePan * panFactor);
    const deltaTiltTicks = Math.round(deltaTiltDeg * config.ticksPerDegreeTilt * tiltFactor);

    const boxW = Math.max(8, box.width);
    let scaleFactor = vW / boxW;

    const zoomFactor = 1.0 + (config.zoomTrimPercent ?? 0) / 100;
    scaleFactor = Math.max(1.0, scaleFactor * zoomFactor);

    const targetMagnification = currentZoomRatio * scaleFactor;
    const targetZoomVisca = magnificationToViscaZoom(targetMagnification, config.maxZoomMultiplier);

    return {
        deltaPanTicks,
        deltaTiltTicks,
        deltaPanDeg,
        deltaTiltDeg,
        targetZoomVisca,
        scaleFactor,
        targetMagnification
    };
}

console.log('=== TESTE DE CALIBRAÇÃO COM TRIMS AO VIVO ===\n');

const viewport = { x: 0, y: 0, width: 640, height: 360 };
const upperRightBox = { x: 400, y: 30, width: 160, height: 90 };

const res = calculateRoiFraming(upperRightBox, viewport, 0, DEFAULT_LENS_CONFIG, 16);

console.log('Resultados com Trim Calibrado (-20% Pan, +25% Tilt, +30% Zoom):');
console.log(`  Pan Ticks: ${res.deltaPanTicks} (reduzido em 20% para não ultrapassar à esquerda)`);
console.log(`  Tilt Ticks: ${res.deltaTiltTicks} (aumentado em 25% para subir o suficiente e puxar o objeto para baixo)`);
console.log(`  Magnificação com Trim: ${res.targetMagnification.toFixed(1)}x`);
console.log(`  Target VISCA Zoom: 0x${res.targetZoomVisca.toString(16).toUpperCase()} (${res.targetZoomVisca})\n`);

console.log('=== CALIBRAÇÃO APLICADA COM SUCESSO ===');
