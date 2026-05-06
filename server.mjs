import express from 'express';
import cors from 'cors';

// Routers
import ptzRouter from './routes/ptz.mjs';
import rtspRouter from './routes/rtsp.mjs';
import atemRouter from './routes/atem.mjs';
import vmixRouter from './routes/vmix.mjs';
import logsRouter from './routes/logs.mjs';

const app = express();
const PORT = 3001;

app.use(express.json()); // Need json body parser for proxy
app.use(cors());

// Prevent crash on unhandled errors
process.on('uncaughtException', (err) => {
    console.error('UNCAUGHT EXCEPTION:', err);
});
process.on('unhandledRejection', (reason, p) => {
    console.error('UNHANDLED REJECTION:', reason);
});

import hybridRouter from './routes/hybrid.mjs';
app.use('/api/hybrid', hybridRouter);

app.use('/api/ptz', ptzRouter);
app.use('/api/rtsp', rtspRouter);
app.use('/api/atem', atemRouter);
app.use('/api/log', logsRouter);

// Important: vmixRouter has a catch-all '/' proxy, so it must be registered last among API routes.
// Also, the media route is '/media/:key', not '/api/media/:key' in the original file.
app.use('/media', vmixRouter); 
app.use('/api', vmixRouter); 

app.listen(PORT, '0.0.0.0', () => {
    console.log(`vMix Middleware running on http://localhost:${PORT}`);
});
