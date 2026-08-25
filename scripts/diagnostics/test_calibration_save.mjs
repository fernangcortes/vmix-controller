import fs from 'fs';
import path from 'path';

console.log('=== TESTE DE SALVAMENTO DE SESSÃO DE CALIBRAÇÃO ===\n');

// 1x1 transparent pixel base64
const dummyPng = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

const payload = {
    initialImage: dummyPng,
    selectionImage: dummyPng,
    expectedCropImage: dummyPng,
    finalImage: dummyPng,
    selectionBox: { x: 100, y: 50, width: 320, height: 180 },
    viewport: { x: 0, y: 0, width: 640, height: 360 },
    framingCalc: {
        deltaPanTicks: 120,
        deltaTiltTicks: -80,
        deltaPanDeg: 8.33,
        deltaTiltDeg: -5.55,
        targetZoomVisca: 0x2628,
        scaleFactor: 2.0,
        panSpeed: 16,
        tiltSpeed: 11
    },
    lensConfig: {
        hfovWide: 60.0,
        maxZoomMultiplier: 20.0,
        ticksPerDegreePan: 14.4,
        ticksPerDegreeTilt: 14.4,
        panTrimPercent: 0,
        tiltTrimPercent: 0
    },
    notes: 'Teste de calibração automática com 3 prints'
};

const CALIBRATION_DIR = path.resolve('captures/calibration');
const timestamp = Date.now();
const sessionFolder = path.join(CALIBRATION_DIR, `session_${timestamp}`);
fs.mkdirSync(sessionFolder, { recursive: true });

const saveBase64Png = (base64Str, filename) => {
    const cleanBase64 = base64Str.replace(/^data:image\/\w+;base64,/, '');
    const filePath = path.join(sessionFolder, filename);
    fs.writeFileSync(filePath, Buffer.from(cleanBase64, 'base64'));
    return filename;
};

const f1 = saveBase64Png(payload.initialImage, '01_initial_wide.png');
const f2 = saveBase64Png(payload.selectionImage, '02_selection_overlay.png');
const f3 = saveBase64Png(payload.expectedCropImage, '03_expected_target_crop.png');
const f4 = saveBase64Png(payload.finalImage, '04_actual_final_camera.png');

const metadata = {
    id: `session_${timestamp}`,
    timestamp,
    date: new Date(timestamp).toISOString(),
    files: {
        initialWide: f1,
        selectionOverlay: f2,
        expectedCrop: f3,
        actualFinalCamera: f4
    },
    ...payload
};

fs.writeFileSync(
    path.join(sessionFolder, 'metadata.json'),
    JSON.stringify(metadata, null, 2),
    'utf8'
);

console.log(`✓ Sessão salva com sucesso em: ${sessionFolder}`);
console.log('✓ Arquivos criados:');
console.log('  - 01_initial_wide.png');
console.log('  - 02_selection_overlay.png');
console.log('  - 03_expected_target_crop.png');
console.log('  - 04_actual_final_camera.png');
console.log('  - metadata.json');
