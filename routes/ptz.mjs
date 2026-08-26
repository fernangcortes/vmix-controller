import express from 'express';
import { spawn } from 'child_process';
import path from 'path';
import { sendVisca, getCameraPosition, executeRoiFraming } from '../backend/visca_controller.mjs';

const router = express.Router();

router.get('/config', (req, res) => {
    res.json({
        cameraIp: process.env.CAMERA_IP || '192.168.5.163',
        cameraPort: process.env.CAMERA_PORT || 52381
    });
});

router.get('/position', async (req, res) => {
    try {
        const ip = req.query.ip;
        const pos = await getCameraPosition(ip);
        res.json({ status: 'ok', ...pos });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

router.post('/roi-frame', async (req, res) => {
    try {
        const { deltaPan, deltaTilt, targetZoom, speed, panSpeed, tiltSpeed, zoomDelayMs, ip } = req.body;
        const result = await executeRoiFraming({
            deltaPan: deltaPan || 0,
            deltaTilt: deltaTilt || 0,
            targetZoom,
            speed: speed || 12,
            panSpeed,
            tiltSpeed,
            zoomDelayMs,
            ip
        });
        res.json({ status: 'ok', result });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

router.post('/absolute', (req, res) => {
    const { pan, tilt, zoom, speed, panSpeed, tiltSpeed, ip } = req.body;
    if (pan !== undefined && tilt !== undefined) {
        sendVisca('move-absolute', { pan, tilt, speed, panSpeed, tiltSpeed, ip });
    }
    if (zoom !== undefined) {
        sendVisca('zoom-direct', { zoom, ip });
    }
    res.json({ status: 'sent', pan, tilt, zoom });
});

router.post('/relative', (req, res) => {
    const { deltaPan, deltaTilt, speed, panSpeed, tiltSpeed, ip } = req.body;
    sendVisca('move-relative', { deltaPan, deltaTilt, speed, panSpeed, tiltSpeed, ip });
    res.json({ status: 'sent', deltaPan, deltaTilt });
});

router.post('/move', (req, res) => {
    const { direction, speed, panSpeed, tiltSpeed, panDir, tiltDir, ip } = req.body;
    sendVisca('move', { direction, speed: speed || 12, panSpeed, tiltSpeed, panDir, tiltDir, ip });
    res.json({ status: 'sent' });
});

router.post('/home', (req, res) => {
    const { ip } = req.body;
    sendVisca('home', { ip });
    res.json({ status: 'sent' });
});

router.post('/menu', (req, res) => {
    const { action, ip } = req.body;
    if (['toggle', 'enter', 'back'].includes(action)) {
        sendVisca('menu' + action.charAt(0).toUpperCase() + action.slice(1), { ip });
        res.json({ status: 'ok', action: 'menu', subAction: action });
    } else {
        res.status(400).json({ error: 'Invalid menu action' });
    }
});

router.post('/reset', (req, res) => {
    const { ip } = req.body;
    sendVisca('resetError', { ip });
    res.json({ status: 'ok', action: 'reset' });
});

router.get('/version', (req, res) => {
    const ip = req.query.ip;
    sendVisca('inquiryVersion', { ip });
    res.json({ status: 'ok', action: 'inquiryVersion', message: 'Check server logs for firmware' });
});

router.post('/focus', (req, res) => {
    const { mode, direction, speed, ip } = req.body;

    if (mode === 'auto') sendVisca('focusAuto', { ip });
    else if (mode === 'manual') sendVisca('focusManual', { ip });
    else if (mode === 'onePush') sendVisca('focusOnePush', { ip });

    if (direction === 'near') sendVisca('focusNear', { speed, ip });
    else if (direction === 'far') sendVisca('focusFar', { speed, ip });
    else if (direction === 'stop') sendVisca('focusStop', { ip });

    res.json({ status: 'ok', action: 'focus', mode, direction, speed });
});

router.post('/exposure', (req, res) => {
    const { mode, action, ip } = req.body;

    if (mode === 'auto') sendVisca('expAuto', { ip });
    else if (mode === 'manual') sendVisca('expManual', { ip });
    else if (mode === 'shutter') sendVisca('expShutter', { ip });
    else if (mode === 'iris') sendVisca('expIris', { ip });

    if (action) {
        if (['irisUp', 'irisDown', 'shutterUp', 'shutterDown', 'gainUp', 'gainDown'].includes(action)) {
            sendVisca(action, { ip });
        }
    }

    res.json({ status: 'ok', action: 'exposure', mode, subAction: action });
});

router.post('/wb', (req, res) => {
    const { mode, action, ip } = req.body;

    if (mode === 'auto') sendVisca('wbAuto', { ip });
    else if (mode === 'indoor') sendVisca('wbIndoor', { ip });
    else if (mode === 'outdoor') sendVisca('wbOutdoor', { ip });
    else if (mode === 'onePush') sendVisca('wbOnePush', { ip });
    else if (mode === 'manual') sendVisca('wbManual', { ip });

    if (action === 'trigger') sendVisca('wbTrigger', { ip });

    res.json({ status: 'ok', action: 'wb', mode });
});

router.post('/zoom', (req, res) => {
    const { direction, speed, ip } = req.body;
    sendVisca('zoom', { direction, speed: speed || 3, ip });
    res.json({ status: 'sent' });
});

router.post('/zoom-direct', (req, res) => {
    const { zoom, ip } = req.body;
    sendVisca('zoom-direct', { zoom: zoom !== undefined ? zoom : 0, ip });
    res.json({ status: 'sent', zoom });
});

router.post('/preset', (req, res) => {
    const { id, speed, ip } = req.body;
    sendVisca('preset', { id, speed, ip });
    res.json({ status: 'sent' });
});

router.post('/store-preset', (req, res) => {
    const { id, ip } = req.body;
    sendVisca('store-preset', { id, ip });
    res.json({ status: 'sent' });
});

// ========== BACKEND PTZ AUTO-TRACKING PROXY (PORTA 5055) ==========
const TRACKER_URLS = [
    'http://tracker:5055',
    'http://host.docker.internal:5055',
    'http://127.0.0.1:5055',
    'http://localhost:5055'
];

async function callTrackerService(path, options = {}) {
    for (const baseUrl of TRACKER_URLS) {
        try {
            const res = await fetch(`${baseUrl}${path}`, {
                ...options,
                headers: { 'Content-Type': 'application/json', ...(options.headers || {}) }
            });
            if (res.ok) {
                return await res.json();
            }
        } catch {
            // Try next URL
        }
    }
    throw new Error('Serviço de IA Python (porta 5055) inacessível');
}

router.post('/auto-track/start', async (req, res) => {
    try {
        const data = await callTrackerService('/start', {
            method: 'POST',
            body: JSON.stringify(req.body)
        });
        res.json(data);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

router.post('/auto-track/stop', async (req, res) => {
    try {
        const data = await callTrackerService('/stop', {
            method: 'POST',
            body: JSON.stringify(req.body)
        });
        res.json(data);
    } catch (err) {
        // Envia stop manual VISCA como fallback
        sendVisca('move', { direction: 'stop', ip: req.body.ip || '192.168.5.163' });
        res.json({ status: 'stopped', fallback: true });
    }
});

router.get('/auto-track/status', async (req, res) => {
    try {
        const data = await callTrackerService('/status');
        res.json(data);
    } catch (err) {
        res.json({ running: false, error: err.message, fps: 0, box: null });
    }
});

export default router;


