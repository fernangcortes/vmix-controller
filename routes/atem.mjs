import express from 'express';
import axios from 'axios';

const router = express.Router();

const VMIX_URL = process.env.VMIX_IP ? `http://${process.env.VMIX_IP}/api` : 'http://host.docker.internal:8088/api';
const ATEM_URL = 'http://atem:8000';

router.use('/', async (req, res, next) => {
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

export default router;
