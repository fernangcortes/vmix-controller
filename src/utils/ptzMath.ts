export interface LensConfig {
    hfovWide: number;             // Campo de visão horizontal em Wide (graus, padrão: 60°)
    maxZoomMultiplier: number;    // Zoom óptico máximo da câmera (ex: 20x, 30x)
    ticksPerDegreePan: number;    // Ticks VISCA por grau em Pan (padrão: 14.4)
    ticksPerDegreeTilt: number;   // Ticks VISCA por grau em Tilt (padrão: 14.4)
    panCalibrationFactor?: number;
    tiltCalibrationFactor?: number;
    zoomCalibrationFactor?: number;
    panTrimPercent?: number;
    tiltTrimPercent?: number;
    zoomTrimPercent?: number;
    panInvert?: boolean;
    tiltInvert?: boolean;
    aspectRatio: number;          // Proporção de aspecto (16/9 = 1.777778)
    maxViscaZoom: number;         // 0x4000 = 16384
}

export const DEFAULT_LENS_CONFIG: LensConfig = {
    hfovWide: 60.0,
    maxZoomMultiplier: 20.0,
    ticksPerDegreePan: 14.4,
    ticksPerDegreeTilt: 14.4,
    panCalibrationFactor: 1.0,
    tiltCalibrationFactor: 1.0,
    zoomCalibrationFactor: 1.0,
    panTrimPercent: 0,
    tiltTrimPercent: 0,
    zoomTrimPercent: 0,
    panInvert: false,
    tiltInvert: false,
    aspectRatio: 16 / 9,
    maxViscaZoom: 0x4000
};

export interface SelectionBox {
    x: number;
    y: number;
    width: number;
    height: number;
}

export interface ViewportBounds {
    x: number;
    y: number;
    width: number;
    height: number;
}

export interface RoiFramingResult {
    deltaPanTicks: number;
    deltaTiltTicks: number;
    deltaPanDeg: number;
    deltaTiltDeg: number;
    targetZoomVisca: number;
    scaleFactor: number;
    centerNormX: number;
    centerNormY: number;
    panSpeed: number;
    tiltSpeed: number;
    zoomDelayMs: number;
    isMaxZoomClamped: boolean;
    targetMagnification: number;
}

// ========== TABELA ÓPTICA OFICIAL SONY VISCA ==========
export const SONY_VISCA_ZOOM_TABLE = [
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

export function magnificationToViscaZoom(mag: number, maxZoomMultiplier: number = 20.0): number {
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

export function viscaZoomToMagnification(viscaZ: number, maxZoomMultiplier: number = 20.0): number {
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

export function getVideoViewportBounds(
    containerWidth: number,
    containerHeight: number,
    videoFit: string = 'contain'
): ViewportBounds {
    const ASPECT = 16 / 9;
    const cW = Math.max(10, containerWidth);
    const cH = Math.max(10, containerHeight);

    if (videoFit === 'cover' || videoFit === 'fill') {
        return { x: 0, y: 0, width: cW, height: cH };
    }

    const containerAspect = cW / cH;
    if (containerAspect > ASPECT) {
        const activeW = cH * ASPECT;
        const offsetX = (cW - activeW) / 2;
        return {
            x: Math.round(offsetX),
            y: 0,
            width: Math.round(activeW),
            height: Math.round(cH)
        };
    } else {
        const activeH = cW / ASPECT;
        const offsetY = (cH - activeH) / 2;
        return {
            x: 0,
            y: Math.round(offsetY),
            width: Math.round(cW),
            height: Math.round(activeH)
        };
    }
}

export function getStrict16x9Box(
    start: { x: number; y: number },
    current: { x: number; y: number },
    viewport: ViewportBounds
): SelectionBox {
    const ASPECT = 16 / 9;
    const minX = viewport.x;
    const maxX = viewport.x + viewport.width;
    const minY = viewport.y;
    const maxY = viewport.y + viewport.height;

    const startX = Math.max(minX, Math.min(maxX, start.x));
    const startY = Math.max(minY, Math.min(maxY, start.y));
    const curX = Math.max(minX, Math.min(maxX, current.x));
    const curY = Math.max(minY, Math.min(maxY, current.y));

    const dx = curX - startX;
    const dy = curY - startY;

    let w = Math.max(Math.abs(dx), Math.abs(dy) * ASPECT);
    let h = w / ASPECT;

    const isRight = dx >= 0;
    const isDown = dy >= 0;

    const maxAvailableW = isRight ? (maxX - startX) : (startX - minX);
    const maxAvailableH = isDown ? (maxY - startY) : (startY - minY);

    if (w > maxAvailableW) {
        w = maxAvailableW;
        h = w / ASPECT;
    }
    if (h > maxAvailableH) {
        h = maxAvailableH;
        w = h * ASPECT;
    }

    w = Math.max(16, w);
    h = w / ASPECT;

    const x = isRight ? startX : Math.max(minX, startX - w);
    const y = isDown ? startY : Math.max(minY, startY - h);

    return {
        x: Math.round(x),
        y: Math.round(y),
        width: Math.round(w),
        height: Math.round(h)
    };
}

export function calculateRoiFraming(
    box: SelectionBox,
    viewport: ViewportBounds,
    _currentZoomVisca: number = 0,
    customConfig: Partial<LensConfig> = {},
    basePresetSpeed: number = 12
): RoiFramingResult {
    const config: LensConfig = { ...DEFAULT_LENS_CONFIG, ...customConfig };

    const vW = Math.max(10, viewport.width);
    const vH = Math.max(10, viewport.height);

    // Centro do box 16:9 em relação ao viewport
    const cx = box.x + box.width / 2;
    const cy = box.y + box.height / 2;

    const midX = viewport.x + vW / 2;
    const midY = viewport.y + vH / 2;

    const centerNormX = (cx - midX) / (vW / 2);
    const centerNormY = (midY - cy) / (vH / 2);

    // Campo de Visão da lente Wide (Determinístico e Puro)
    const hfovWideRad = (config.hfovWide * Math.PI) / 180;
    const vfovWideRad = 2 * Math.atan(Math.tan(hfovWideRad / 2) / config.aspectRatio);

    const deltaPanRad = Math.atan(centerNormX * Math.tan(hfovWideRad / 2));
    const deltaTiltRad = Math.atan(centerNormY * Math.tan(vfovWideRad / 2));

    const deltaPanDeg = (deltaPanRad * 180) / Math.PI;
    const deltaTiltDeg = (deltaTiltRad * 180) / Math.PI;

    // Trims aplicados
    const panGain = (1.0 + (config.panTrimPercent ?? 0) / 100) * (config.panInvert ? -1 : 1);
    const tiltGain = (1.0 + (config.tiltTrimPercent ?? 0) / 100) * (config.tiltInvert ? -1 : 1);

    const deltaPanTicks = Math.round(deltaPanDeg * config.ticksPerDegreePan * panGain);
    const deltaTiltTicks = Math.round(deltaTiltDeg * config.ticksPerDegreeTilt * tiltGain);

    // Fator de escala do box relativo à tela atual
    const boxW = Math.max(8, box.width);
    const scaleFactor = vW / boxW;

    // Zoom direto da proporção da caixa: box de 50% = 2x, box de 25% = 4x, etc.
    const zoomTrimMult = 1.0 + (config.zoomTrimPercent ?? 0) / 100;
    const targetMagnification = Math.max(1.0, Math.min(config.maxZoomMultiplier, scaleFactor * zoomTrimMult));
    const isMaxZoomClamped = (scaleFactor * zoomTrimMult) >= config.maxZoomMultiplier;

    const targetZoomVisca = magnificationToViscaZoom(targetMagnification, config.maxZoomMultiplier);

    const absPan = Math.abs(deltaPanDeg);
    const absTilt = Math.abs(deltaTiltDeg);

    const baseP = Math.max(1, Math.min(24, basePresetSpeed || 12));
    let panSpeed = baseP;
    let tiltSpeed = Math.max(1, Math.min(20, Math.round(baseP * (20 / 24))));

    if (absPan > 0.2 && absTilt > 0.2) {
        if (absPan / 24 > absTilt / 20) {
            panSpeed = baseP;
            const ratio = (absTilt / absPan) * (24 / 20);
            tiltSpeed = Math.max(1, Math.min(20, Math.round(panSpeed * (20 / 24) * ratio)));
        } else {
            tiltSpeed = Math.max(1, Math.min(20, Math.round(baseP * (20 / 24))));
            const ratio = (absPan / absTilt) * (20 / 24);
            panSpeed = Math.max(1, Math.min(24, Math.round(tiltSpeed * (24 / 20) * ratio)));
        }
    }

    const panDegPerSec = Math.max(4, panSpeed * 4.0);
    const tiltDegPerSec = Math.max(3, tiltSpeed * 3.5);
    const estPanDurationMs = (absPan / panDegPerSec) * 1000;
    const estTiltDurationMs = (absTilt / tiltDegPerSec) * 1000;
    const estPtDurationMs = Math.max(estPanDurationMs, estTiltDurationMs);

    const zoomDeltaVisca = targetZoomVisca;
    const estZoomDurationMs = (zoomDeltaVisca / config.maxViscaZoom) * 2500;

    let zoomDelayMs = 0;
    if (estPtDurationMs > estZoomDurationMs && zoomDeltaVisca > 300) {
        zoomDelayMs = Math.max(0, Math.round(estPtDurationMs - estZoomDurationMs * 0.75));
    }

    return {
        deltaPanTicks,
        deltaTiltTicks,
        deltaPanDeg,
        deltaTiltDeg,
        targetZoomVisca,
        scaleFactor,
        centerNormX,
        centerNormY,
        panSpeed,
        tiltSpeed,
        zoomDelayMs,
        isMaxZoomClamped,
        targetMagnification
    };
}

export function calculateTapToCenter(
    clickX: number,
    clickY: number,
    viewport: ViewportBounds,
    _currentZoomVisca: number = 0,
    customConfig: Partial<LensConfig> = {},
    basePresetSpeed: number = 12
): { deltaPanTicks: number; deltaTiltTicks: number; deltaPanDeg: number; deltaTiltDeg: number; panSpeed: number; tiltSpeed: number } {
    const config: LensConfig = { ...DEFAULT_LENS_CONFIG, ...customConfig };

    const vW = Math.max(10, viewport.width);
    const vH = Math.max(10, viewport.height);

    const midX = viewport.x + vW / 2;
    const midY = viewport.y + vH / 2;

    const centerNormX = (clickX - midX) / (vW / 2);
    const centerNormY = (midY - clickY) / (vH / 2);

    const hfovWideRad = (config.hfovWide * Math.PI) / 180;
    const vfovWideRad = 2 * Math.atan(Math.tan(hfovWideRad / 2) / config.aspectRatio);

    const deltaPanRad = Math.atan(centerNormX * Math.tan(hfovWideRad / 2));
    const deltaTiltRad = Math.atan(centerNormY * Math.tan(vfovWideRad / 2));

    const deltaPanDeg = (deltaPanRad * 180) / Math.PI;
    const deltaTiltDeg = (deltaTiltRad * 180) / Math.PI;

    const panGain = (1.0 + (config.panTrimPercent ?? 0) / 100) * (config.panInvert ? -1 : 1);
    const tiltGain = (1.0 + (config.tiltTrimPercent ?? 0) / 100) * (config.tiltInvert ? -1 : 1);

    const baseP = Math.max(1, Math.min(24, basePresetSpeed || 12));
    let panSpeed = baseP;
    let tiltSpeed = Math.max(1, Math.min(20, Math.round(baseP * (20 / 24))));

    const absPan = Math.abs(deltaPanDeg);
    const absTilt = Math.abs(deltaTiltDeg);
    if (absPan > 0.2 && absTilt > 0.2) {
        if (absPan / 24 > absTilt / 20) {
            panSpeed = baseP;
            const ratio = (absTilt / absPan) * (24 / 20);
            tiltSpeed = Math.max(1, Math.min(20, Math.round(panSpeed * (20 / 24) * ratio)));
        } else {
            tiltSpeed = Math.max(1, Math.min(20, Math.round(baseP * (20 / 24))));
            const ratio = (absPan / absTilt) * (20 / 24);
            panSpeed = Math.max(1, Math.min(24, Math.round(tiltSpeed * (24 / 20) * ratio)));
        }
    }

    return {
        deltaPanTicks: Math.round(deltaPanDeg * config.ticksPerDegreePan * panGain),
        deltaTiltTicks: Math.round(deltaTiltDeg * config.ticksPerDegreeTilt * tiltGain),
        deltaPanDeg,
        deltaTiltDeg,
        panSpeed,
        tiltSpeed
    };
}
