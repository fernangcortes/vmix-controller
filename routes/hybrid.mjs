import express from 'express';
import axios from 'axios';

const router = express.Router();

const VMIX_URL = process.env.VMIX_IP ? `http://${process.env.VMIX_IP}/api` : 'http://host.docker.internal:8088/api';
const ATEM_URL = 'http://atem:8000';

router.get('/cut/:id', async (req, res) => {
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

export default router;
