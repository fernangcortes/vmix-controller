import dgram from 'dgram';
import { Buffer } from 'buffer';

const getCameraIp = (targetIp) => targetIp || process.env.CAMERA_IP || '192.168.5.163';
const CAMERA_PORT = process.env.CAMERA_PORT ? parseInt(process.env.CAMERA_PORT, 10) : 52381; // Sony VISCA over IP Port

let client = null;
let sequenceNumber = 1; // Start at 1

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
        console.log(`[VISCA] < Rx ${rinfo.address}:${rinfo.port}: ${hex}`);

        // Analyze Packet
        if (hex.startsWith('01110202')) {
            console.log(`[VISCA] FIRMWARE: ${hex}`);
        }

        // 90 50 ... = Completion (Good!)
        // 90 60 02 ... = Syntax Error
        // 90 60 03 ... = Command Buffer Full
        if (hex.includes('906002')) console.error('[VISCA] ERROR: Syntax Error (Camera rejected command)');
        if (hex.includes('906003')) console.error('[VISCA] ERROR: Buffer Full');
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

function wrapSonyVisca(payloadBuffer) {
    const header = Buffer.alloc(8);
    // Type 01 00 = VISCA Command
    header.writeUInt16BE(0x0100, 0);
    header.writeUInt16BE(payloadBuffer.length, 2);
    header.writeUInt32BE(sequenceNumber, 4);

    sequenceNumber = (sequenceNumber + 1) % 0xFFFFFFFF;

    return Buffer.concat([header, payloadBuffer]);
}

// --- VISCA Commands ---

const VISCA = {
    // Movement
    PanTilt: (panSpeed, tiltSpeed, panDir, tiltDir) =>
        Buffer.from([0x81, 0x01, 0x06, 0x01, panSpeed, tiltSpeed, panDir, tiltDir, 0xFF]),

    PanTiltStop: () => Buffer.from([0x81, 0x01, 0x06, 0x01, 0x00, 0x00, 0x03, 0x03, 0xFF]),

    // Zoom
    Zoom: (code) => Buffer.from([0x81, 0x01, 0x04, 0x07, code, 0xFF]),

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
};

export function sendVisca(commandType, params = {}) {
    if (!client) initSocket();

    let payload = null;
    let { speed, direction, panSpeed, tiltSpeed, panDir, tiltDir, id, action, mode, ip } = params;
    const cameraIp = getCameraIp(ip);

    // Defaults & speed mapping (VISCA Pan: 1..24, Tilt: 1..20, Zoom: 0..7)
    const baseSpeed = speed !== undefined ? Math.max(1, Math.min(24, speed)) : 12;
    const baseTiltSpeed = speed !== undefined ? Math.max(1, Math.min(20, speed)) : 10;
    const pSpeed = panSpeed !== undefined ? Math.max(1, Math.min(24, panSpeed)) : baseSpeed;
    const tSpeed = tiltSpeed !== undefined ? Math.max(1, Math.min(20, tiltSpeed)) : baseTiltSpeed;
    const zSpeed = Math.max(0, Math.min(7, speed !== undefined ? (speed > 7 ? Math.round(speed / 3.5) : speed) : 3));

    switch (commandType) {
        // PTZ
        case 'move':
            if (panDir !== undefined && tiltDir !== undefined) {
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

        case 'zoom':
            if (direction === 'stop') payload = VISCA.Zoom(0x00);
            else if (direction === 'in') payload = VISCA.Zoom(0x20 | zSpeed);
            else if (direction === 'out') payload = VISCA.Zoom(0x30 | zSpeed);
            break;

        case 'preset':
            // Try to prime the camera's speed before recall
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

        // System
        case 'resetError': resetSequenceNumber(ip); return;
        case 'inquiryVersion': payload = VISCA.InquiryVersion(); break;

        default: console.log("Unknown command:", commandType); return;
    }

    if (payload) {
        const packets = wrapSonyVisca(payload);
        console.log(`[VISCA] > Tx to ${cameraIp}:${CAMERA_PORT} : ${packets.toString('hex')}`);

        if (client) {
            client.send(packets, CAMERA_PORT, cameraIp, (err) => {
                if (err) console.error('[VISCA] Tx Error:', err);
            });
        }
    }
}
