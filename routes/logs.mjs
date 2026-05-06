import express from 'express';
import fs from 'fs';
import path from 'path';

const router = express.Router();

router.post('/', (req, res) => {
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

export default router;
