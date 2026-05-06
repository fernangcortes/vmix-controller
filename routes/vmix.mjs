import express from 'express';
import { parseStringPromise } from 'xml2js';
import axios from 'axios';
import fs from 'fs';
import path from 'path';

const router = express.Router();
const VMIX_URL = process.env.VMIX_IP ? `http://${process.env.VMIX_IP}/api` : 'http://host.docker.internal:8088/api';

const TEMP_DIR = path.join(process.cwd(), 'vmix-snapshots');
if (!fs.existsSync(TEMP_DIR)) {
    fs.mkdirSync(TEMP_DIR, { recursive: true });
}

// Cache vMix state
let vmixStateCache = null;
const snapshotCache = new Map();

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
        }
    } catch (e) {
        if (e.code === 'ECONNREFUSED') {
            console.error('[vMix Poll] Connection refused - Is vMix running on port 8088?');
        } else {
            console.error(`[vMix Poll] Error: ${e.message}`);
        }
    }
}

// Poll vMix every 2s
setInterval(fetchVmixState, 2000);
fetchVmixState(); // Initial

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

// Endpoint to proxy commands to vMix
router.get('/', async (req, res) => {
    // console.log(`[API Proxy] Request: ${req.url}`);
    try {
        const params = new URLSearchParams(req.query).toString();
        const vmixRes = await axios.get(`${VMIX_URL}?${params}`, { timeout: 5000 });
        res.send(vmixRes.data);
    } catch (e) {
        console.error(`[API Proxy] Failed to forward to vMix: ${e.message}`);
        res.status(500).send(e.message);
    }
});

// Endpoint to serve media for an input key
router.get('/media/:key', async (req, res) => {
    const key = req.params.key;
    // console.log(`[Media] Request for key: ${key}`);

    if (!vmixStateCache || !vmixStateCache.inputMap || !vmixStateCache.inputMap[key]) {
        console.warn(`[Media] Key not found in cache`);
        return res.status(404).send('Input not found or vMix offline');
    }

    const input = vmixStateCache.inputMap[key];

    let filePath = input._;

    if (!filePath) {
        console.warn(`[Media] No file path in input body.`);
        return res.status(404).send('No file path for this input');
    }

    let identifier = key;
    if (input && input.number) {
        identifier = input.number;
    }

    try {
        const buffer = await getVmixSnapshot(identifier);
        res.setHeader('Content-Type', 'image/jpeg');
        res.setHeader('Cache-Control', 'public, max-age=0'); // Prevent browser caching
        res.send(buffer);
    } catch (e) {
        console.error(`[Media] Error serving snapshot: ${e.message}`);
        res.status(500).send('Error generating snapshot');
    }
});

export default router;
