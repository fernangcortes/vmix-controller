import dgram from 'dgram';
import { Buffer } from 'buffer';

const getCameraIp = (targetIp) => targetIp || process.env.CAMERA_IP || '192.168.5.163';
const CAMERA_PORT = process.env.CAMERA_PORT ? parseInt(process.env.CAMERA_PORT, 10) : 52381; // Sony VISCA over IP Port

let client = null;
let sequenceNumber = 1; // Start at 1

// Cache of last known positions
const cameraStateCache = new Map(); // ip -> { pan, tilt, zoom, lastUpdate }

// Pending inquiry promises: Map of `${ip}_${inquiryType}` -> { resolve, reject, timer }
const pendingInquiries = new Map();

// --- Socket Management ---

function initSocket() {
    if (client) {
        try { client.close(); } catch (e) { }
    }

    client = dgram.createSocket('udp4');

    client.on('error', (err) => {
        console.error(`[VISCA] Socket Error: ${err.message}`);
        try { client.close(); } catch (e) { }
        client = null;
    });

    client.on('message', (msg, rinfo) => {
        const hex = msg.toString('hex');
        const rIp = rinfo.address;
        // console.log(`[VISCA] < Rx ${rIp}:${rinfo.port}: ${hex}`);

        // VISCA over IP packet structure:
        // Byte 0-1: Type (0100=cmd, 0110=inquiry, 0111=reply)
        // Byte 2-3: Payload length
        // Byte 4-7: Sequence number
        // Byte 8+: VISCA payload

        let viscaPayload = msg;
        if (msg.length >= 8 && (msg[0] === 0x01 || msg[0] === 0x02)) {
            viscaPayload = msg.subarray(8);
        }

        const payloadHex = viscaPayload.toString('hex');

        // Check for Pan/Tilt Position Inquiry response: 90 50 0w 0w 0w 0w 0z 0z 0z 0z FF (11 bytes)
        if (viscaPayload.length >= 11 && viscaPayload[0] === 0x90 && viscaPayload[1] === 0x50 && viscaPayload[viscaPayload.length - 1] === 0xFF) {
            if (viscaPayload.length === 11) {
                // Pan/Tilt Position response
                const p0 = viscaPayload[2] & 0x0F;
                const p1 = viscaPayload[3] & 0x0F;
                const p2 = viscaPayload[4] & 0x0F;
                const p3 = viscaPayload[5] & 0x0F;
                let pan = (p0 << 12) | (p1 << 8) | (p2 << 4) | p3;
                if (pan > 0x7FFF) pan -= 0x10000;

                const t0 = viscaPayload[6] & 0x0F;
                const t1 = viscaPayload[7] & 0x0F;
                const t2 = viscaPayload[8] & 0x0F;
                const t3 = viscaPayload[9] & 0x0F;
                let tilt = (t0 << 12) | (t1 << 8) | (t2 << 4) | t3;
                if (tilt > 0x7FFF) tilt -= 0x10000;

                const cur = cameraStateCache.get(rIp) || { pan: 0, tilt: 0, zoom: 0 };
                cur.pan = pan;
                cur.tilt = tilt;
                cur.lastUpdate = Date.now();
                cameraStateCache.set(rIp, cur);

                const key = `${rIp}_pantilt`;
                if (pendingInquiries.has(key)) {
                    const { resolve, timer } = pendingInquiries.get(key);
                    clearTimeout(timer);
                    pendingInquiries.delete(key);
                    resolve({ pan, tilt });
                }
            } else if (viscaPayload.length === 7) {
                // Zoom Position response: 90 50 0p 0q 0r 0s FF (7 bytes)
                const z0 = viscaPayload[2] & 0x0F;
                const z1 = viscaPayload[3] & 0x0F;
                const z2 = viscaPayload[4] & 0x0F;
                const z3 = viscaPayload[5] & 0x0F;
                const zoom = (z0 << 12) | (z1 << 8) | (z2 << 4) | z3;

                const cur = cameraStateCache.get(rIp) || { pan: 0, tilt: 0, zoom: 0 };
                cur.zoom = zoom;
                cur.lastUpdate = Date.now();
                cameraStateCache.set(rIp, cur);

                const key = `${rIp}_zoom`;
                if (pendingInquiries.has(key)) {
                    const { resolve, timer } = pendingInquiries.get(key);
                    clearTimeout(timer);
                    pendingInquiries.delete(key);
                    resolve({ zoom });
                }
            }
        }

        // Analyze Firmware inquiry
        if (payloadHex.startsWith('90500202')) {
            console.log(`[VISCA] FIRMWARE: ${payloadHex}`);
        }

        // 90 60 02 ... = Syntax Error
        // 90 60 03 ... = Command Buffer Full
        if (payloadHex.includes('906002')) console.error('[VISCA] ERROR: Syntax Error (Camera rejected command)');
        if (payloadHex.includes('906003')) console.error('[VISCA] ERROR: Buffer Full');
    });

    client.on('listening', () => {
        const address = client.address();
        console.log(`[VISCA] Listening on ${address.address}:${address.port}`);
    });

    client.bind(); // Bind to random port
}

export function resetSequenceNumber(targetIp) {
    const cameraIp = getCameraIp(targetIp);
    console.log(`[VISCA] Resetting Sequence & Socket for ${cameraIp}...`);
    sequenceNumber = 1;
    initSocket();

    // Send IF_Clear (Broadcast to reset interface)
    const ifClearPayload = Buffer.from([0x01, 0x00, 0x00, 0x01]);
    const packet = wrapSonyVisca(ifClearPayload);

    if (client) client.send(packet, CAMERA_PORT, cameraIp, (err) => {
        if (err) console.error("Reset Send Error:", err);
    });
}

// Initial start
initSocket();

// --- Protocol Helper ---

function wrapSonyVisca(payloadBuffer, type = 0x0100) {
    const header = Buffer.alloc(8);
    // Type 01 00 = VISCA Command, 01 10 = VISCA Inquiry
    header.writeUInt16BE(type, 0);
    header.writeUInt16BE(payloadBuffer.length, 2);
    header.writeUInt32BE(sequenceNumber, 4);

    sequenceNumber = (sequenceNumber + 1) % 0xFFFFFFFF;

    return Buffer.concat([header, payloadBuffer]);
}

// Format 16-bit integer into 4 VISCA nibbles (0p 0q 0r 0s)
function toViscaNibbles(val) {
    const u = (val < 0 ? (0x10000 + val) : val) & 0xFFFF;
    return [
        (u >> 12) & 0x0F,
        (u >> 8) & 0x0F,
        (u >> 4) & 0x0F,
        u & 0x0F
    ];
}

// --- VISCA Commands ---

const VISCA = {
    // Movement
    PanTilt: (panSpeed, tiltSpeed, panDir, tiltDir) =>
        Buffer.from([0x81, 0x01, 0x06, 0x01, panSpeed, tiltSpeed, panDir, tiltDir, 0xFF]),

    PanTiltStop: () => Buffer.from([0x81, 0x01, 0x06, 0x01, 0x00, 0x00, 0x03, 0x03, 0xFF]),
    Home: () => Buffer.from([0x81, 0x01, 0x06, 0x04, 0xFF]),

    // Absolute Pan/Tilt (81 01 06 02 VV WW 0Y 0Y 0Y 0Y 0Z 0Z 0Z 0Z FF)
    PanTiltAbsolute: (panSpeed, tiltSpeed, pan, tilt) => {
        const panN = toViscaNibbles(pan);
        const tiltN = toViscaNibbles(tilt);
        return Buffer.from([
            0x81, 0x01, 0x06, 0x02,
            panSpeed, tiltSpeed,
            panN[0], panN[1], panN[2], panN[3],
            tiltN[0], tiltN[1], tiltN[2], tiltN[3],
            0xFF
        ]);
    },

    // Relative Pan/Tilt (81 01 06 03 VV WW 0Y 0Y 0Y 0Y 0Z 0Z 0Z 0Z FF)
    PanTiltRelative: (panSpeed, tiltSpeed, deltaPan, deltaTilt) => {
        const panN = toViscaNibbles(deltaPan);
        const tiltN = toViscaNibbles(deltaTilt);
        return Buffer.from([
            0x81, 0x01, 0x06, 0x03,
            panSpeed, tiltSpeed,
            panN[0], panN[1], panN[2], panN[3],
            tiltN[0], tiltN[1], tiltN[2], tiltN[3],
            0xFF
        ]);
    },

    // Zoom
    Zoom: (code) => Buffer.from([0x81, 0x01, 0x04, 0x07, code, 0xFF]),
    ZoomDirect: (zoom) => {
        const zN = toViscaNibbles(Math.max(0, Math.min(0x4000, Math.round(zoom))));
        return Buffer.from([0x81, 0x01, 0x04, 0x47, zN[0], zN[1], zN[2], zN[3], 0xFF]);
    },

    // Memory
    Recall: (p) => Buffer.from([0x81, 0x01, 0x04, 0x3F, 0x02, p, 0xFF]),
    Store: (p) => Buffer.from([0x81, 0x01, 0x04, 0x3F, 0x01, p, 0xFF]), // 01=Set

    // Menu
    MenuToggle: () => Buffer.from([0x81, 0x01, 0x06, 0x06, 0x10, 0xFF]),
    MenuEnter: () => Buffer.from([0x81, 0x01, 0x06, 0x06, 0x05, 0xFF]),
    MenuReturn: () => Buffer.from([0x81, 0x01, 0x06, 0x06, 0x04, 0xFF]),

    // CCU
    Focus: (mode) => Buffer.from([0x81, 0x01, 0x04, 0x38, mode, 0xFF]), // 02=Auto, 03=Man
    FocusDrive: (cmd) => Buffer.from([0x81, 0x01, 0x04, 0x08, cmd, 0xFF]), // 00=Stop, 02=Far, 03=Near

    ExposureMode: (mode) => Buffer.from([0x81, 0x01, 0x04, 0x39, mode, 0xFF]),
    Iris: (cmd) => Buffer.from([0x81, 0x01, 0x04, 0x0B, cmd, 0xFF]), // 02=Up, 03=Down
    Gain: (cmd) => Buffer.from([0x81, 0x01, 0x04, 0x0C, cmd, 0xFF]),

    WBMode: (mode) => Buffer.from([0x81, 0x01, 0x04, 0x35, mode, 0xFF]),
    WBTrigger: () => Buffer.from([0x81, 0x01, 0x04, 0x10, 0x05, 0xFF]),

    // Inquiry
    InquiryVersion: () => Buffer.from([0x81, 0x09, 0x00, 0x02, 0xFF]),
    InquiryPanTiltPos: () => Buffer.from([0x81, 0x09, 0x06, 0x12, 0xFF]),
    InquiryZoomPos: () => Buffer.from([0x81, 0x09, 0x04, 0x47, 0xFF]),
};

// --- Inquiries with Async / Promise Resolution ---

export function queryPanTiltPosition(targetIp, timeoutMs = 800) {
    return new Promise((resolve) => {
        if (!client) initSocket();
        const cameraIp = getCameraIp(targetIp);
        const key = `${cameraIp}_pantilt`;

        if (pendingInquiries.has(key)) {
            clearTimeout(pendingInquiries.get(key).timer);
        }

        const timer = setTimeout(() => {
            pendingInquiries.delete(key);
            // Return cached or fallback position
            const cached = cameraStateCache.get(cameraIp) || { pan: 0, tilt: 0 };
            resolve(cached);
        }, timeoutMs);

        pendingInquiries.set(key, { resolve, timer });

        const payload = VISCA.InquiryPanTiltPos();
        const packet = wrapSonyVisca(payload, 0x0110);
        client.send(packet, CAMERA_PORT, cameraIp, (err) => {
            if (err) {
                clearTimeout(timer);
                pendingInquiries.delete(key);
                resolve(cameraStateCache.get(cameraIp) || { pan: 0, tilt: 0 });
            }
        });
    });
}

export function queryZoomPosition(targetIp, timeoutMs = 800) {
    return new Promise((resolve) => {
        if (!client) initSocket();
        const cameraIp = getCameraIp(targetIp);
        const key = `${cameraIp}_zoom`;

        if (pendingInquiries.has(key)) {
            clearTimeout(pendingInquiries.get(key).timer);
        }

        const timer = setTimeout(() => {
            pendingInquiries.delete(key);
            const cached = cameraStateCache.get(cameraIp) || { zoom: 0 };
            resolve(cached);
        }, timeoutMs);

        pendingInquiries.set(key, { resolve, timer });

        const payload = VISCA.InquiryZoomPos();
        const packet = wrapSonyVisca(payload, 0x0110);
        client.send(packet, CAMERA_PORT, cameraIp, (err) => {
            if (err) {
                clearTimeout(timer);
                pendingInquiries.delete(key);
                resolve(cameraStateCache.get(cameraIp) || { zoom: 0 });
            }
        });
    });
}

export async function getCameraPosition(targetIp) {
    const cameraIp = getCameraIp(targetIp);
    const [pt, z] = await Promise.all([
        queryPanTiltPosition(cameraIp),
        queryZoomPosition(cameraIp)
    ]);
    return {
        pan: pt.pan !== undefined ? pt.pan : 0,
        tilt: pt.tilt !== undefined ? pt.tilt : 0,
        zoom: z.zoom !== undefined ? z.zoom : 0,
        ip: cameraIp
    };
}

// --- Main sendVisca Function ---

export function sendVisca(commandType, params = {}) {
    if (!client) initSocket();

    let payload = null;
    let isQuery = false;
    let { speed, direction, panSpeed, tiltSpeed, panDir, tiltDir, pan, tilt, deltaPan, deltaTilt, zoom, id, ip } = params;
    const cameraIp = getCameraIp(ip);

    // Defaults & speed mapping (VISCA Pan: 1..24, Tilt: 1..20, Zoom: 0..7)
    const baseSpeed = speed !== undefined ? Math.max(1, Math.min(24, speed)) : 12;
    const baseTiltSpeed = speed !== undefined ? Math.max(1, Math.min(20, speed)) : 10;
    const pSpeed = panSpeed !== undefined ? Math.max(1, Math.min(24, panSpeed)) : baseSpeed;
    const tSpeed = tiltSpeed !== undefined ? Math.max(1, Math.min(20, tiltSpeed)) : baseTiltSpeed;
    const zSpeed = Math.max(0, Math.min(7, speed !== undefined ? (speed > 7 ? Math.round(speed / 3.5) : speed) : 3));

    switch (commandType) {
        // PTZ
        case 'home':
            payload = VISCA.Home();
            break;

        case 'move':
            if (direction === 'home' || direction === 'center') {
                payload = VISCA.Home();
            } else if (panDir !== undefined && tiltDir !== undefined) {
                // Direct panDir & tiltDir passed (0x01=Left/Up, 0x02=Right/Down, 0x03=Stop)
                payload = VISCA.PanTilt(pSpeed, tSpeed, panDir, tiltDir);
            } else if (direction === 'stop') {
                payload = VISCA.PanTiltStop();
            } else if (direction === 'up') {
                payload = VISCA.PanTilt(pSpeed, tSpeed, 0x03, 0x01);
            } else if (direction === 'down') {
                payload = VISCA.PanTilt(pSpeed, tSpeed, 0x03, 0x02);
            } else if (direction === 'left') {
                payload = VISCA.PanTilt(pSpeed, tSpeed, 0x01, 0x03);
            } else if (direction === 'right') {
                payload = VISCA.PanTilt(pSpeed, tSpeed, 0x02, 0x03);
            } else if (direction === 'upleft' || direction === 'up-left') {
                payload = VISCA.PanTilt(pSpeed, tSpeed, 0x01, 0x01);
            } else if (direction === 'upright' || direction === 'up-right') {
                payload = VISCA.PanTilt(pSpeed, tSpeed, 0x02, 0x01);
            } else if (direction === 'downleft' || direction === 'down-left') {
                payload = VISCA.PanTilt(pSpeed, tSpeed, 0x01, 0x02);
            } else if (direction === 'downright' || direction === 'down-right') {
                payload = VISCA.PanTilt(pSpeed, tSpeed, 0x02, 0x02);
            }
            break;

        case 'move-absolute':
            payload = VISCA.PanTiltAbsolute(pSpeed, tSpeed, pan || 0, tilt || 0);
            break;

        case 'move-relative':
            payload = VISCA.PanTiltRelative(pSpeed, tSpeed, deltaPan || 0, deltaTilt || 0);
            break;

        case 'zoom':
            if (direction === 'stop') payload = VISCA.Zoom(0x00);
            else if (direction === 'in') payload = VISCA.Zoom(0x20 | zSpeed);
            else if (direction === 'out') payload = VISCA.Zoom(0x30 | zSpeed);
            break;

        case 'zoom-direct':
            payload = VISCA.ZoomDirect(zoom !== undefined ? zoom : 0);
            break;

        case 'preset':
            if (speed) {
                const ps = Math.max(1, Math.min(0x18, speed));
                const primePacket = wrapSonyVisca(Buffer.from([0x81, 0x01, 0x06, 0x01, ps, ps, 0x03, 0x03, 0xFF]));
                console.log(`[VISCA] > Preset speed prime: ${ps}`);
                if (client) client.send(primePacket, CAMERA_PORT, cameraIp, () => { });
            }
            payload = VISCA.Recall(id);
            break;
        case 'store-preset': payload = VISCA.Store(id); break;

        // Menu
        case 'menuToggle': payload = VISCA.MenuToggle(); break;
        case 'menuEnter': payload = VISCA.MenuEnter(); break;
        case 'menuBack': payload = VISCA.MenuReturn(); break;

        // Focus
        case 'focusAuto': payload = VISCA.Focus(0x02); break;
        case 'focusManual': payload = VISCA.Focus(0x03); break;
        case 'focusNear': payload = VISCA.FocusDrive(0x20 | zSpeed); break;
        case 'focusFar': payload = VISCA.FocusDrive(0x30 | zSpeed); break;
        case 'focusStop': payload = VISCA.FocusDrive(0x00); break;
        case 'focusOnePush': payload = Buffer.from([0x81, 0x01, 0x04, 0x18, 0x01, 0xFF]); break;

        // Exposure
        case 'expAuto': payload = VISCA.ExposureMode(0x00); break;
        case 'expManual': payload = VISCA.ExposureMode(0x03); break;
        case 'expShutter': payload = VISCA.ExposureMode(0x0A); break;
        case 'irisUp': payload = VISCA.Iris(0x02); break;
        case 'irisDown': payload = VISCA.Iris(0x03); break;
        case 'gainUp': payload = VISCA.Gain(0x02); break;
        case 'gainDown': payload = VISCA.Gain(0x03); break;

        // WB
        case 'wbAuto': payload = VISCA.WBMode(0x00); break;
        case 'wbIndoor': payload = VISCA.WBMode(0x01); break;
        case 'wbOutdoor': payload = VISCA.WBMode(0x02); break;
        case 'wbOnePush': payload = VISCA.WBMode(0x03); break;
        case 'wbTrigger': payload = VISCA.WBTrigger(); break;

        // System & Inquiries
        case 'resetError': resetSequenceNumber(ip); return;
        case 'inquiryVersion': payload = VISCA.InquiryVersion(); isQuery = true; break;
        case 'inquiryPanTilt': payload = VISCA.InquiryPanTiltPos(); isQuery = true; break;
        case 'inquiryZoom': payload = VISCA.InquiryZoomPos(); isQuery = true; break;

        default: console.log("Unknown command:", commandType); return;
    }

    if (payload) {
        const packets = wrapSonyVisca(payload, isQuery ? 0x0110 : 0x0100);
        console.log(`[VISCA] > Tx to ${cameraIp}:${CAMERA_PORT} : ${packets.toString('hex')}`);

        if (client) {
            client.send(packets, CAMERA_PORT, cameraIp, (err) => {
                if (err) console.error('[VISCA] Tx Error:', err);
            });
        }
    }
}

// --- ROI / Region-of-Interest Framing Orchestrator ---

export async function executeRoiFraming({
    deltaPan = 0,
    deltaTilt = 0,
    targetZoom = null,
    speed = 12,
    panSpeed = null,
    tiltSpeed = null,
    zoomDelayMs = 0,
    ip = null
}) {
    const cameraIp = getCameraIp(ip);
    const pSpeed = Math.max(1, Math.min(24, panSpeed || speed || 12));
    const tSpeed = Math.max(1, Math.min(20, tiltSpeed || Math.round(pSpeed * (20 / 24))));
    const delayZ = Math.max(40, zoomDelayMs || 40);

    console.log(`[ROI] Executing Framing on ${cameraIp}: deltaPan=${deltaPan} (speed ${pSpeed}), deltaTilt=${deltaTilt} (speed ${tSpeed}), targetZoom=${targetZoom}`);

    // 1. Send Pan & Tilt immediately with synchronized speeds
    sendVisca('move-relative', {
        deltaPan: Math.round(deltaPan),
        deltaTilt: Math.round(deltaTilt),
        panSpeed: pSpeed,
        tiltSpeed: tSpeed,
        ip: cameraIp
    });

    // 2. Trigger Zoom with calculated delay to guarantee Pan/Tilt arrives before or with Zoom
    if (targetZoom !== null && targetZoom !== undefined) {
        setTimeout(() => {
            sendVisca('zoom-direct', { zoom: Math.round(targetZoom), ip: cameraIp });
        }, delayZ);
    }

    return {
        status: 'ok',
        deltaPan,
        deltaTilt,
        targetZoom,
        panSpeed: pSpeed,
        tiltSpeed: tSpeed,
        zoomDelayMs: delayZ
    };
}


