import express from 'express';
import { spawn } from 'child_process';

const router = express.Router();

// ========== RTSP Live Preview System ==========
let rtspProcess = null;
let latestRtspFrame = null;
let rtspStarting = false;

export function startRtspCapture(url) {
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

router.get('/frame', (req, res) => {
    const defaultCameraIp = process.env.CAMERA_IP || '192.168.5.163';
    const url = req.query.url || `rtsp://${defaultCameraIp}/live/av0`;
    if (!rtspProcess) startRtspCapture(url);

    if (latestRtspFrame) {
        res.setHeader('Content-Type', 'image/jpeg');
        res.setHeader('Cache-Control', 'no-cache, no-store');
        res.send(latestRtspFrame);
    } else {
        res.status(503).json({ error: 'Stream starting...' });
    }
});

export default router;
