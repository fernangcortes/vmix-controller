import express from 'express';
import cors from 'cors';
import { parseStringPromise } from 'xml2js';
import fs from 'fs';
import path from 'path';
import axios from 'axios';
import { exec, spawn } from 'child_process';
import os from 'os';
import { sendVisca } from './backend/visca_controller.mjs';

// Temp dir for snapshots
const TEMP_DIR = path.join(process.cwd(), 'vmix-snapshots');
if (!fs.existsSync(TEMP_DIR)) {
    fs.mkdirSync(TEMP_DIR, { recursive: true });
}

// ========== RTSP Live Preview System ==========
let rtspProcess = null;
let latestRtspFrame = null;
let rtspStarting = false;

function startRtspCapture(url) {
    if (rtspProcess || rtspStarting) return;
    rtspStarting = true;
    console.log(`[RTSP] Starting capture: ${url}`);

    const ffmpeg = spawn('ffmpeg', [
        '-rtsp_transport', 'udp',
        '-i', url,
        '-f', 'image2pipe',
        '-vcodec', 'mjpeg',
        '-q:v', '10',
        '-r', '10',
        '-s', '640x360',
        '-an',
        '-'
    ], { stdio: ['pipe', 'pipe', 'pipe'] });

    rtspProcess = ffmpeg;
    rtspStarting = false;
    let buffer = Buffer.alloc(0);
    const SOI = Buffer.from([0xFF, 0xD8]);
    const EOI = Buffer.from([0xFF, 0xD9]);

    ffmpeg.stdout.on('data', (data) => {
        buffer = Buffer.concat([buffer, data]);
        while (true) {
            const startIdx = buffer.indexOf(SOI);
            if (startIdx === -1) { buffer = Buffer.alloc(0); break; }
            const endIdx = buffer.indexOf(EOI, startIdx + 2);
            if (endIdx === -1) break;
            latestRtspFrame = buffer.slice(startIdx, endIdx + 2);
            buffer = buffer.slice(endIdx + 2);
        }
    });

    ffmpeg.stderr.on('data', (d) => {
        const msg = d.toString().trim();
        if (msg.includes('Error') || msg.includes('error')) console.error(`[RTSP] ${msg}`);
    });

    ffmpeg.on('close', (code) => {
        console.log(`[RTSP] FFmpeg exited: ${code}`);
        rtspProcess = null;
        latestRtspFrame = null;
        // Auto-restart after 3s
        setTimeout(() => startRtspCapture(url), 3000);
    });
}

// Memory cache for snapshots to reduce disk I/O and API calls
const snapshotCache = new Map();
const CACHE_TTL_MS = 500;

async function getVmixSnapshot(key) {
    if (!key) return null;

    const CACHE_TTL = 200;
    const cached = snapshotCache.get(key);
    const now = Date.now();

    if (cached && (now - cached.timestamp < CACHE_TTL)) {
        return cached.data;
    }

    if (cached && cached.promise) {
        return cached.promise;
    }

    const fetchPromise = (async () => {
        const finalFilename = `snapshot_${key}.jpg`;
        const tempFilename = `snapshot_${key}_${Date.now()}.tmp.jpg`;

        const finalPath = path.join(TEMP_DIR, finalFilename);
        const tempPath = path.join(TEMP_DIR, tempFilename);

        const vmixPath = tempPath.replace(/\//g, '\\');

        try {
            const apiUrl = `${VMIX_URL}?Function=SnapshotInput&Input=${key}&Value=${encodeURIComponent(vmixPath)}`;

            await axios.get(apiUrl, { timeout: 1000 });

            let retries = 10;
            while (retries > 0) {
                if (fs.existsSync(tempPath)) {
                    const stats = await fs.promises.stat(tempPath);
                    if (stats.size > 0) break;
                }
                await new Promise(r => setTimeout(r, 50));
                retries--;
            }

            if (fs.existsSync(tempPath)) {
                const buffer = await fs.promises.readFile(tempPath);
                try { await fs.promises.unlink(tempPath); } catch (e) { }

                snapshotCache.set(key, {
                    timestamp: Date.now(),
                    data: buffer,
                    promise: null
                });
                return buffer;
            } else {
                throw new Error('Timeout waiting for vMix snapshot');
            }
        } catch (e) {
            console.error(`[Media] Failed ${key}: ${e.message}`);
            if (fs.existsSync(tempPath)) try { await fs.promises.unlink(tempPath); } catch (err) { }

            // Return stale data if available
            if (cached && cached.data) return cached.data;
            throw e;
        }
    })();

    // Store promise
    if (!cached) {
        snapshotCache.set(key, { data: null, timestamp: 0, promise: fetchPromise });
    } else {
        cached.promise = fetchPromise;
    }

    return fetchPromise;
}

// Endpoint to server media for an input key
// ... (existing code wrapper, replacing logic inside)




/*  --- REMOVED OLD LOGIC ---
    // Make sure to remove the old logic blocks that tried to read local files or proxy /thumbnail
    // ...
*/


const app = express();
const PORT = 3001;
const VMIX_URL = 'http://127.0.0.1:8088/api';
const ATEM_URL = 'http://127.0.0.1:8000';

app.use(express.json()); // Need json body parser for proxy
app.use(cors());

// Prevent crash on unhandled errors
process.on('uncaughtException', (err) => {
    console.error('UNCAUGHT EXCEPTION:', err);
});
process.on('unhandledRejection', (reason, p) => {
    console.error('UNHANDLED REJECTION:', reason);
});

// RTSP Live Preview Endpoint
app.get('/api/rtsp/frame', (req, res) => {
    const url = req.query.url || 'rtsp://10.90.0.159/live/av0';
    if (!rtspProcess) startRtspCapture(url);

    if (latestRtspFrame) {
        res.setHeader('Content-Type', 'image/jpeg');
        res.setHeader('Cache-Control', 'no-cache, no-store');
        res.send(latestRtspFrame);
    } else {
        res.status(503).json({ error: 'Stream starting...' });
    }
});

// [NEW] ATEM Proxy Routes
app.use('/api/atem', async (req, res) => {
    try {
        console.log(`[ATEM Proxy] Incoming: ${req.method} ${req.url}`);
        const url = `${ATEM_URL}${req.url}`;
        if (req.method === 'POST') {
            const response = await axios.post(url, req.body);
            res.json(response.data);
        } else {
            const response = await axios.get(url);
            res.json(response.data);
        }
    } catch (e) {
        console.error(`[ATEM Proxy] Error: ${e.message}`);
        res.status(502).json({ error: "ATEM Server Unreachable" });
    }
});

// [NEW] Hybrid Cut Endpoint (Optimized)
app.get('/api/hybrid/cut/:id', async (req, res) => {
    const camId = req.params.id;
    console.log(`[Hybrid] Requesting Cut to Input ${camId}`);

    try {
        // Parallel execution
        const vmixPromise = axios.get(`${VMIX_URL}?Function=Cut&Input=${camId}`).catch(e => console.error("vMix Cut Failed", e.message));

        // Call Python Server for ATEM
        const atemPromise = axios.post(`${ATEM_URL}/cut`, { input: parseInt(camId) }).catch(e => console.error("ATEM Cut Failed", e.message));

        await Promise.all([vmixPromise, atemPromise]);

        res.json({ status: 'success' });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
});

// [NEW] PTZ Control Endpoints
app.post('/api/ptz/move', (req, res) => {
    const { direction, speed } = req.body; // direction: up, down, left, right, stop
    sendVisca('move', { direction, speed: speed || 12 });
    res.json({ status: 'sent' });
});

app.post('/api/ptz/menu', (req, res) => {
    const { action } = req.body; // 'toggle', 'enter', 'back'
    if (['toggle', 'enter', 'back'].includes(action)) {
        sendVisca('menu' + action.charAt(0).toUpperCase() + action.slice(1));
        res.json({ status: 'ok', action: 'menu', subAction: action });
    } else {
        res.status(400).json({ error: 'Invalid menu action' });
    }
});

// --- New CCU Endpoints ---

app.post('/api/ptz/reset', (req, res) => {
    sendVisca('resetError');
    res.json({ status: 'ok', action: 'reset' });
});

app.get('/api/ptz/version', (req, res) => {
    sendVisca('inquiryVersion');
    // Note: This is async UDP. Frontend won't get the version in this HTTP response immediately.
    // It will appear in the server console logs.
    res.json({ status: 'ok', action: 'inquiryVersion', message: 'Check server logs for firmware' });
});

app.post('/api/ptz/focus', (req, res) => {
    // mode: 'auto', 'manual', 'onePush'
    // direction: 'near', 'far', 'stop'
    // speed: 1-7 (focus drive speed)
    const { mode, direction, speed } = req.body;

    if (mode === 'auto') sendVisca('focusAuto');
    else if (mode === 'manual') sendVisca('focusManual');
    else if (mode === 'onePush') sendVisca('focusOnePush');

    if (direction === 'near') sendVisca('focusNear', { speed });
    else if (direction === 'far') sendVisca('focusFar', { speed });
    else if (direction === 'stop') sendVisca('focusStop');

    res.json({ status: 'ok', action: 'focus', mode, direction, speed });
});

app.post('/api/ptz/exposure', (req, res) => {
    // mode: 'auto', 'manual', 'shutter', 'iris', 'bright'
    // action: 'irisUp', 'irisDown', 'shutterUp', 'shutterDown', 'gainUp', 'gainDown'
    const { mode, action } = req.body;

    if (mode === 'auto') sendVisca('expAuto');
    else if (mode === 'manual') sendVisca('expManual');
    else if (mode === 'shutter') sendVisca('expShutter');
    else if (mode === 'iris') sendVisca('expIris');

    if (action) {
        if (['irisUp', 'irisDown', 'shutterUp', 'shutterDown', 'gainUp', 'gainDown'].includes(action)) {
            sendVisca(action);
        }
    }

    res.json({ status: 'ok', action: 'exposure', mode, subAction: action });
});

app.post('/api/ptz/wb', (req, res) => {
    // mode: 'auto', 'indoor', 'outdoor', 'onePush', 'manual'
    // action: 'trigger' (for onePush)
    const { mode, action } = req.body;

    if (mode === 'auto') sendVisca('wbAuto');
    else if (mode === 'indoor') sendVisca('wbIndoor');
    else if (mode === 'outdoor') sendVisca('wbOutdoor');
    else if (mode === 'onePush') sendVisca('wbOnePush');
    else if (mode === 'manual') sendVisca('wbManual');

    if (action === 'trigger') sendVisca('wbTrigger');

    res.json({ status: 'ok', action: 'wb', mode });
});

app.post('/api/ptz/zoom', (req, res) => {
    const { direction, speed } = req.body; // direction: in, out, stop
    sendVisca('zoom', { direction, speed: speed || 3 });
    res.json({ status: 'sent' });
});

app.post('/api/ptz/preset', (req, res) => {
    const { id } = req.body;
    sendVisca('preset', { id });
    res.json({ status: 'sent' });
});

app.post('/api/ptz/store-preset', (req, res) => {
    const { id } = req.body;
    sendVisca('store-preset', { id });
    res.json({ status: 'sent' });
});


// Cache vMix state
let vmixStateCache = null;

// Helper to fetch vMix state
async function fetchVmixState() {
    try {
        const response = await axios.get(VMIX_URL, { timeout: 2000 });
        const text = response.data;
        const result = await parseStringPromise(text, { explicitArray: false, mergeAttrs: true });

        // Normalize structure
        if (result.vmix && result.vmix.inputs && result.vmix.inputs.input) {
            const inputs = Array.isArray(result.vmix.inputs.input)
                ? result.vmix.inputs.input
                : [result.vmix.inputs.input];

            // Create a map for quick access
            const inputMap = {};
            inputs.forEach(inp => {
                inputMap[inp.key] = inp;
            });

            vmixStateCache = { ...result.vmix, inputs: inputs, inputMap };
            // Debug: Log the first input to see structure
            if (inputs.length > 0) {
                // only log once every 10 polls to avoid spam, or just checking simple counter
                // For now, let's just log brief info
                // console.log('Debug Input 0:', JSON.stringify(inputs[0], null, 2));
            }
            // console.log(`[vMix Poll] Success - ${inputs.length} inputs found`); // Debug log
        }
    } catch (e) {
        if (e.code === 'ECONNREFUSED') {
            console.error('[vMix Poll] Connection refused - Is vMix running on port 8088?');
        } else {
            console.error(`[vMix Poll] Error: ${e.message}`);
        }
    }
}

// Poll vMix every 2s (reduced freq to avoid spamming if down)
setInterval(fetchVmixState, 2000);
fetchVmixState(); // Initial

// Endpoint to proxy commands to vMix
app.get('/api', async (req, res) => {
    console.log(`[API Proxy] Request: ${req.url}`);
    console.log(`[API Proxy] Params:`, req.query);
    try {
        const params = new URLSearchParams(req.query).toString();
        const vmixRes = await axios.get(`${VMIX_URL}?${params}`, { timeout: 5000 });
        res.send(vmixRes.data);
    } catch (e) {
        console.error(`[API Proxy] Failed to forward to vMix: ${e.message}`);
        res.status(500).send(e.message);
    }
});

// [NEW] Session Logging
app.post('/api/log', (req, res) => {
    const { action, details, timestamp } = req.body;
    const logEntry = `[${timestamp || new Date().toISOString()}] ${action}: ${JSON.stringify(details)}\n`;

    // Asynchronously append to file
    fs.appendFile(path.join(process.cwd(), 'session_events.log'), logEntry, (err) => {
        if (err) console.error('Failed to write log:', err);
    });

    // Also log to console for immediate visibility if needed
    console.log(`[SESSION LOG] ${action}`);
    res.json({ status: 'ok' });
});

// Endpoint to serve media for an input key
app.get('/media/:key', async (req, res) => {
    const key = req.params.key;
    console.log(`[Media] Request for key: ${key}`);

    if (!vmixStateCache || !vmixStateCache.inputMap || !vmixStateCache.inputMap[key]) {
        console.warn(`[Media] Key not found in cache`);
        return res.status(404).send('Input not found or vMix offline');
    }

    const input = vmixStateCache.inputMap[key];
    console.log(`[Media] Found input: ${input.title} (${input.type})`);
    console.log(`[Media] Debug Input Object:`, JSON.stringify(input, null, 2));

    // Check content
    // vMix XML: <input ...>PATH</input> -> maps to input._ in xml2js if attrs exist
    // If no attrs (unlikely), it might be just input? No, mergeAttrs is true.
    let filePath = input._;

    // Sometimes path is in 'shortTitle' or standard title if invalid char? 
    // vMix XML: <input ...>PATH</input>

    if (!filePath) {
        console.warn(`[Media] No file path in input body. Input Object:`, JSON.stringify(input, null, 2));
        return res.status(404).send('No file path for this input');
    }

    // List of common directories to search if absolute path fails
    const SEARCH_DIRS = [
        'C:\\Users\\FGC\\Desktop',
        'C:\\Users\\FGC\\Pictures\\Screenshots',
        'C:\\Users\\FGC\\Pictures',
        'C:\\Users\\FGC\\Videos',
        'C:\\Users\\FGC\\Downloads',
        'C:\\Users\\FGC\\Documents',
        process.cwd() // also check current dir
    ];

    // Find the input to see if we can use its Number instead of Key
    let identifier = key;
    if (input && input.number) {
        identifier = input.number;
        // console.log(`[Media] Using Number ${identifier} instead of Key ${key}`);
    } else {
        console.log(`[Media] Input ${key} has no 'number' property, using key directly`);
    }

    // FORCE SNAPSHOT GENERATION for live preview
    // This is the most reliable way to get what is actually on the input (video frame, camera, etc)
    try {
        const buffer = await getVmixSnapshot(identifier);
        res.setHeader('Content-Type', 'image/jpeg');
        res.setHeader('Cache-Control', 'public, max-age=0'); // Prevent browser caching
        res.send(buffer);
    } catch (e) {
        console.error(`[Media] Error serving snapshot: ${e.message}`);
        res.status(500).send('Error generating snapshot');
    }
    return;


});

app.listen(PORT, '0.0.0.0', () => {
    console.log(`vMix Middleware running on http://localhost:${PORT}`);
});
