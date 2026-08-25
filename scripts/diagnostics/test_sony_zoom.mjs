// Tabela Oficial de Zoom Sony VISCA (Magnificação M -> Posição VISCA Z)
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

function magnificationToViscaZoom(mag, maxZoomMultiplier = 20) {
    if (mag <= 1.0) return 0x0000;
    if (mag >= maxZoomMultiplier) return 0x4000;

    // Interpolação na curva ótica Sony VISCA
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

function viscaZoomToMagnification(viscaZ, maxZoomMultiplier = 20) {
    const z = Math.max(0, Math.min(0x4000, viscaZ));
    if (z <= 0) return 1.0;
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

console.log('=== TESTE COMPARATIVO DA CURVA DE ZOOM SONY VISCA ===\n');

const testScales = [1.0, 1.5, 2.0, 3.0, 4.0, 5.0, 8.0, 10.0, 15.0, 20.0, 30.0];

console.log('Magnificação | VISCA Hex | VISCA Dec | % do Range Máximo');
console.log('----------------------------------------------------');
for (const m of testScales) {
    const z = magnificationToViscaZoom(m, 20);
    const pct = ((z / 0x4000) * 100).toFixed(1);
    const mRound = viscaZoomToMagnification(z, 20).toFixed(2);
    console.log(`   ${m.toFixed(1)}x      |  0x${z.toString(16).toUpperCase().padStart(4, '0')}   |   ${z.toString().padStart(5, ' ')}   |   ${pct}% (inv: ${mRound}x)`);
}
