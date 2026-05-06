import express from 'express';
import { sendVisca } from '../backend/visca_controller.mjs';

const router = express.Router();

router.post('/move', (req, res) => {
    const { direction, speed } = req.body;
    sendVisca('move', { direction, speed: speed || 12 });
    res.json({ status: 'sent' });
});

router.post('/menu', (req, res) => {
    const { action } = req.body;
    if (['toggle', 'enter', 'back'].includes(action)) {
        sendVisca('menu' + action.charAt(0).toUpperCase() + action.slice(1));
        res.json({ status: 'ok', action: 'menu', subAction: action });
    } else {
        res.status(400).json({ error: 'Invalid menu action' });
    }
});

router.post('/reset', (req, res) => {
    sendVisca('resetError');
    res.json({ status: 'ok', action: 'reset' });
});

router.get('/version', (req, res) => {
    sendVisca('inquiryVersion');
    res.json({ status: 'ok', action: 'inquiryVersion', message: 'Check server logs for firmware' });
});

router.post('/focus', (req, res) => {
    const { mode, direction, speed } = req.body;

    if (mode === 'auto') sendVisca('focusAuto');
    else if (mode === 'manual') sendVisca('focusManual');
    else if (mode === 'onePush') sendVisca('focusOnePush');

    if (direction === 'near') sendVisca('focusNear', { speed });
    else if (direction === 'far') sendVisca('focusFar', { speed });
    else if (direction === 'stop') sendVisca('focusStop');

    res.json({ status: 'ok', action: 'focus', mode, direction, speed });
});

router.post('/exposure', (req, res) => {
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

router.post('/wb', (req, res) => {
    const { mode, action } = req.body;

    if (mode === 'auto') sendVisca('wbAuto');
    else if (mode === 'indoor') sendVisca('wbIndoor');
    else if (mode === 'outdoor') sendVisca('wbOutdoor');
    else if (mode === 'onePush') sendVisca('wbOnePush');
    else if (mode === 'manual') sendVisca('wbManual');

    if (action === 'trigger') sendVisca('wbTrigger');

    res.json({ status: 'ok', action: 'wb', mode });
});

router.post('/zoom', (req, res) => {
    const { direction, speed } = req.body;
    sendVisca('zoom', { direction, speed: speed || 3 });
    res.json({ status: 'sent' });
});

router.post('/preset', (req, res) => {
    const { id } = req.body;
    sendVisca('preset', { id });
    res.json({ status: 'sent' });
});

router.post('/store-preset', (req, res) => {
    const { id } = req.body;
    sendVisca('store-preset', { id });
    res.json({ status: 'sent' });
});

export default router;
