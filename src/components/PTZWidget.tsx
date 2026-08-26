import { useState, useEffect, useCallback, useRef } from 'react';
import { ChevronUp, ChevronDown, ChevronLeft, ChevronRight, ZoomIn, ZoomOut, Save, Menu, Activity, Crosshair, Sun, Eye, EyeOff, Settings, Aperture, Video, Clock, Layers, Sliders, RefreshCw, Disc, Target, Check, X, Maximize2, User, UserCheck, Sparkles, Radio, ShieldAlert } from 'lucide-react';
import { calculateRoiFraming, calculateTapToCenter, getStrict16x9Box, getVideoViewportBounds, viscaZoomToMagnification, SelectionBox, ViewportBounds, RoiFramingResult, LensConfig, DEFAULT_LENS_CONFIG } from '../utils/ptzMath';
import { TrackingConfig, DEFAULT_TRACKING_CONFIG, TrackedPerson, calculateTrackingStep, calculateTrackingStepWithHysteresis, INITIAL_TRACKING_STATE, TrackingState, smoothPoint, selectTargetPerson, getDeadzoneBounds } from '../utils/trackingMath';
import { initBrowserVision, detectPersonsInFrame } from '../utils/visionTracker';

declare const Wfs: any; // Loaded globally from /wfs.js

const getBackendUrl = () => `http://${window.location.hostname}:3001`;
const getSnapshotUrl = (host: string, port: string, key: string) => `http://${host}:${port}/api/v1/image?key=${key}`;
const DEFAULT_CAMERA_IP = '192.168.5.163';

interface PTZWidgetProps { id: string; }

const RAMP_MS = 1000;
const RAMP_STEPS = 12;
const STEP_MS = RAMP_MS / RAMP_STEPS;

const PTZWidget = ({ id }: PTZWidgetProps) => {
    const [activeTab, setActiveTab] = useState('move');
    const [saveMode, setSaveMode] = useState(false);
    const [menuMode, setMenuMode] = useState(false);
    const [speed, setSpeed] = useState(12);
    const speedRef = useRef(speed);
    speedRef.current = speed;

    const [isAltKeyHeld, setIsAltKeyHeld] = useState(false);
    const isAltKeyHeldRef = useRef(false);
    isAltKeyHeldRef.current = isAltKeyHeld;
    const manchePuckOffsetRef = useRef<{ dx: number; dy: number; maxRadius: number } | null>(null);

    const [presetSpeed, setPresetSpeed] = useState(8);
    const [brakeMs, setBrakeMs] = useState<number>(() => {
        const saved = localStorage.getItem(`ptz_brake_ms_${id}`);
        return saved !== null ? parseInt(saved, 10) : 800;
    });
    const [imageUrl, setImageUrl] = useState<string | null>(null);
    const [cameraIp, setCameraIp] = useState<string>(localStorage.getItem(`ptz_camera_ip_${id}`) || DEFAULT_CAMERA_IP);
    const [videoFit, setVideoFit] = useState<string>(localStorage.getItem(`ptz_video_fit_${id}`) || 'contain');
    const [vmixInputKey, setVmixInputKey] = useState<string | null>(localStorage.getItem(`ptz_vmix_key_${id}`));
    const [connected, setConnected] = useState(true);
    const [activeBtn, setActiveBtn] = useState<string | null>(null);

    // Framing States
    const [roiMode, setRoiMode] = useState<'confirm' | 'direct'>(() => {
        const saved = localStorage.getItem(`ptz_roi_mode_${id}`);
        return (saved as any) || 'confirm';
    });
    const [lensHfov, setLensHfov] = useState<number>(() => {
        const saved = localStorage.getItem(`ptz_lens_hfov_${id}`);
        return saved !== null ? parseFloat(saved) : 60.0;
    });
    const [lensMaxZoom, setLensMaxZoom] = useState<number>(() => {
        const saved = localStorage.getItem(`ptz_lens_max_zoom_${id}`);
        return saved !== null ? parseFloat(saved) : 20.0;
    });
    const [ticksPerDeg, setTicksPerDeg] = useState<number>(() => {
        const saved = localStorage.getItem(`ptz_ticks_per_deg_${id}`);
        return saved !== null ? parseFloat(saved) : 14.4;
    });
    const [panTrim, setPanTrim] = useState<number>(() => {
        const saved = localStorage.getItem(`ptz_pan_trim_${id}`);
        return saved !== null ? parseFloat(saved) : 0.0;
    });
    const [tiltTrim, setTiltTrim] = useState<number>(() => {
        const saved = localStorage.getItem(`ptz_tilt_trim_${id}`);
        return saved !== null ? parseFloat(saved) : 0.0;
    });
    const [zoomTrim, setZoomTrim] = useState<number>(() => {
        const saved = localStorage.getItem(`ptz_zoom_trim_${id}`);
        return saved !== null ? parseFloat(saved) : 0.0;
    });

    const [isDrawingRoi, setIsDrawingRoi] = useState(false);
    const [roiStart, setRoiStart] = useState<{ x: number; y: number } | null>(null);
    const [roiBox, setRoiBox] = useState<SelectionBox | null>(null);
    const [framingCalc, setFramingCalc] = useState<RoiFramingResult | null>(null);
    const [isFramingExecuting, setIsFramingExecuting] = useState(false);
    const [framingFlash, setFramingFlash] = useState(false);
    const [liveZoomVisca, setLiveZoomVisca] = useState<number>(0);
    const [isCtrlKeyHeld, setIsCtrlKeyHeld] = useState(false);
    const [toastMsg, setToastMsg] = useState<{ text: string; type: 'info' | 'success' | 'warn' } | null>(null);
    const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const [activePresetPill, setActivePresetPill] = useState<{ id: number; mode: 'call' | 'store' } | null>(null);
    const activePtzKeysRef = useRef<Set<string>>(new Set());
    const previewContainerRef = useRef<HTMLDivElement>(null);

    // Opacity & Preview Adjustments (Default button opacity 50%, full opaque icons, can reach 0%)
    const [btnOpacity, setBtnOpacity] = useState<number>(() => {
        const saved = localStorage.getItem(`ptz_btn_opacity_${id}`);
        return saved !== null ? parseInt(saved, 10) : 50;
    });
    const [showIcons, setShowIcons] = useState<boolean>(() => {
        const saved = localStorage.getItem(`ptz_show_icons_${id}`);
        return saved !== null ? saved === 'true' : true;
    });
    const [previewBrightness, setPreviewBrightness] = useState<number>(() => {
        const saved = localStorage.getItem(`ptz_preview_brightness_${id}`);
        return saved !== null ? parseInt(saved, 10) : 100;
    });
    const [previewOpacity, setPreviewOpacity] = useState<number>(() => {
        const saved = localStorage.getItem(`ptz_preview_opacity_${id}`);
        return saved !== null ? parseInt(saved, 10) : 100;
    });
    const [previewContrast, setPreviewContrast] = useState<number>(() => {
        const saved = localStorage.getItem(`ptz_preview_contrast_${id}`);
        return saved !== null ? parseInt(saved, 10) : 100;
    });

    // ========== AUTO-TRACKING DE PESSOAS (IA) ==========
    const [trackingConfig, setTrackingConfig] = useState<TrackingConfig>(() => {
        const saved = localStorage.getItem(`ptz_tracking_config_${id}`);
        if (saved) {
            try { return { ...DEFAULT_TRACKING_CONFIG, ...JSON.parse(saved) }; } catch { }
        }
        return DEFAULT_TRACKING_CONFIG;
    });
    const [isTrackingActive, setIsTrackingActive] = useState<boolean>(false);
    const [trackedPersons, setTrackedPersons] = useState<TrackedPerson[]>([]);
    const [activeTarget, setActiveTarget] = useState<TrackedPerson | null>(null);
    const [lockedTargetId, setLockedTargetId] = useState<number | null>(null);
    const [trackingStatus, setTrackingStatus] = useState<'idle' | 'loading' | 'tracking' | 'searching' | 'paused'>('idle');
    const [showTrackingGuides, setShowTrackingGuides] = useState<boolean>(() => {
        const saved = localStorage.getItem(`ptz_tracking_guides_${id}`);
        return saved !== null ? saved === 'true' : false;
    });

    const isTrackingActiveRef = useRef(false);
    isTrackingActiveRef.current = isTrackingActive;

    const trackingConfigRef = useRef(trackingConfig);
    trackingConfigRef.current = trackingConfig;

    const lockedTargetIdRef = useRef<number | null>(null);
    lockedTargetIdRef.current = lockedTargetId;

    const clickTargetPointRef = useRef<{ x: number; y: number } | null>(null);
    const prevTargetAnchorRef = useRef<{ x: number; y: number } | null>(null);
    const prevTrackingErrorRef = useRef<{ x: number; y: number; dt: number } | null>(null);
    const lastTrackingCommandRef = useRef<{ panDir: number; tiltDir: number; panSpeed: number; tiltSpeed: number } | null>(null);
    const trackingStateRef = useRef<TrackingState>({ ...INITIAL_TRACKING_STATE });
    const trackingAnimationIdRef = useRef<number | null>(null);
    const lastInferenceTimeRef = useRef<number>(0);
    const safetyPauseUntilRef = useRef<number>(0);

    const backendUrl = getBackendUrl();
    const videoRef = useRef<HTMLVideoElement>(null);
    const wfsRef = useRef<any>(null);

    // Ramp state ref (not React state — no re-renders needed)
    const rampRef = useRef<{ interval: ReturnType<typeof setInterval> | null; dir: string | null; curSpeed: number }>({
        interval: null, dir: null, curSpeed: 0
    });
    const zoomRampRef = useRef<{ interval: ReturnType<typeof setInterval> | null; dir: string | null; curSpeed: number }>({
        interval: null, dir: null, curSpeed: 0
    });

    // Virtual Joystick ("Manche") States & Refs
    const [manchePos, setManchePos] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
    const [isDraggingManche, setIsDraggingManche] = useState(false);
    const mancheContainerRef = useRef<HTMLDivElement>(null);
    const mancheCommandRef = useRef<{ panDir: number; tiltDir: number; panSpeed: number; tiltSpeed: number } | null>(null);
    const mancheIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
    const brakeRampRef = useRef<ReturnType<typeof setInterval> | null>(null);

    const clearBrakeRamp = useCallback(() => {
        if (brakeRampRef.current) {
            clearInterval(brakeRampRef.current);
            brakeRampRef.current = null;
        }
    }, []);

    useEffect(() => {
        return () => {
            if (mancheIntervalRef.current) clearInterval(mancheIntervalRef.current);
            if (brakeRampRef.current) clearInterval(brakeRampRef.current);
        };
    }, []);

    useEffect(() => {
        localStorage.setItem(`ptz_brake_ms_${id}`, String(brakeMs));
    }, [brakeMs, id]);

    useEffect(() => {
        if (vmixInputKey) localStorage.setItem(`ptz_vmix_key_${id}`, vmixInputKey);
    }, [vmixInputKey, id]);

    useEffect(() => {
        if (cameraIp) localStorage.setItem(`ptz_camera_ip_${id}`, cameraIp);
    }, [cameraIp, id]);

    useEffect(() => {
        if (videoFit) localStorage.setItem(`ptz_video_fit_${id}`, videoFit);
    }, [videoFit, id]);

    useEffect(() => {
        localStorage.setItem(`ptz_btn_opacity_${id}`, String(btnOpacity));
    }, [btnOpacity, id]);

    useEffect(() => {
        localStorage.setItem(`ptz_show_icons_${id}`, String(showIcons));
    }, [showIcons, id]);

    useEffect(() => {
        localStorage.setItem(`ptz_preview_brightness_${id}`, String(previewBrightness));
    }, [previewBrightness, id]);

    useEffect(() => {
        localStorage.setItem(`ptz_preview_opacity_${id}`, String(previewOpacity));
    }, [previewOpacity, id]);

    useEffect(() => {
        localStorage.setItem(`ptz_preview_contrast_${id}`, String(previewContrast));
    }, [previewContrast, id]);

    useEffect(() => {
        localStorage.setItem(`ptz_roi_mode_${id}`, roiMode);
    }, [roiMode, id]);

    useEffect(() => {
        localStorage.setItem(`ptz_lens_hfov_${id}`, String(lensHfov));
    }, [lensHfov, id]);

    useEffect(() => {
        localStorage.setItem(`ptz_lens_max_zoom_${id}`, String(lensMaxZoom));
    }, [lensMaxZoom, id]);

    useEffect(() => {
        localStorage.setItem(`ptz_ticks_per_deg_${id}`, String(ticksPerDeg));
    }, [ticksPerDeg, id]);

    useEffect(() => {
        localStorage.setItem(`ptz_pan_trim_${id}`, String(panTrim));
    }, [panTrim, id]);

    useEffect(() => {
        localStorage.setItem(`ptz_tilt_trim_${id}`, String(tiltTrim));
    }, [tiltTrim, id]);

    useEffect(() => {
        localStorage.setItem(`ptz_zoom_trim_${id}`, String(zoomTrim));
    }, [zoomTrim, id]);

    useEffect(() => {
        localStorage.setItem(`ptz_tracking_config_${id}`, JSON.stringify(trackingConfig));
    }, [trackingConfig, id]);

    useEffect(() => {
        localStorage.setItem(`ptz_tracking_guides_${id}`, String(showTrackingGuides));
    }, [showTrackingGuides, id]);

    // Preview: WebSocket H.264 (default) or vMix snapshot (if key set)
    useEffect(() => {
        if (vmixInputKey) {
            // vMix snapshot polling mode
            if (wfsRef.current) { wfsRef.current.destroy(); wfsRef.current = null; }
            const interval = setInterval(() => {
                setImageUrl(`${getSnapshotUrl('127.0.0.1', '8088', vmixInputKey)}&_=${Date.now()}`);
            }, 500);
            return () => clearInterval(interval);
        } else {
            // WebSocket H.264 live preview (direct from camera)
            setImageUrl(null);
            const cameraWsUrl = `ws://${cameraIp}:8088/live/av0`;
            const initWfs = () => {
                if (typeof Wfs === 'undefined' || !videoRef.current) return;
                if (wfsRef.current) { wfsRef.current.destroy(); wfsRef.current = null; }
                const wfs = new Wfs();
                wfs.attachMedia(videoRef.current, cameraWsUrl);
                videoRef.current.muted = true;
                wfsRef.current = wfs;
                console.log('[PTZ] WebSocket preview started:', cameraWsUrl);
            };
            // Small delay to ensure video element is mounted
            const t = setTimeout(initWfs, 200);
            return () => {
                clearTimeout(t);
                if (wfsRef.current) { wfsRef.current.destroy(); wfsRef.current = null; }
            };
        }
    }, [vmixInputKey, cameraIp]);

    const sendPtz = useCallback(async (endpoint: string, body: any = {}) => {
        try {
            await fetch(`${backendUrl}/api/ptz/${endpoint}`, {
                method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ ...body, ip: cameraIp })
            });
            setConnected(true);
        } catch { setConnected(false); }
    }, [backendUrl, cameraIp]);

    const showToast = useCallback((text: string, type: 'info' | 'success' | 'warn' = 'info') => {
        if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
        setToastMsg({ text, type });
        toastTimerRef.current = setTimeout(() => {
            setToastMsg(null);
            toastTimerRef.current = null;
        }, 1800);
    }, []);

    // ========== AUTO-TRACKING CONTROLS & SAFETY OVERRIDE ==========
    const triggerSafetyOverride = useCallback((reason: string = 'Comando Manual') => {
        if (isTrackingActiveRef.current) {
            safetyPauseUntilRef.current = Date.now() + 3500; // Pausa por 3.5 segundos
            setTrackingStatus('paused');
            showToast(`⚠️ Auto-Tracking Pausado (${reason})`, 'warn');
        }
    }, [showToast]);

    const toggleAutoTracking = useCallback(async () => {
        if (isTrackingActive) {
            setIsTrackingActive(false);
            setTrackingStatus('idle');
            setTrackedPersons([]);
            setActiveTarget(null);
            setLockedTargetId(null);
            prevTargetAnchorRef.current = null;
            lastTrackingCommandRef.current = null;
            trackingStateRef.current = { ...INITIAL_TRACKING_STATE };
            if (trackingAnimationIdRef.current) {
                cancelAnimationFrame(trackingAnimationIdRef.current);
                trackingAnimationIdRef.current = null;
            }
            try {
                await fetch(`http://localhost:5055/stop`, { method: 'POST' }).catch(() => {});
                await fetch(`${backendUrl}/api/ptz/auto-track/stop`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ ip: cameraIp })
                }).catch(() => {});
            } catch {}
            sendPtz('move', { panDir: 0x03, tiltDir: 0x03, panSpeed: 1, tiltSpeed: 1 });
            sendPtz('move', { direction: 'stop' });
            showToast('⏹️ Auto-Tracking Desativado', 'info');
        } else {
            setTrackingStatus('loading');

            const useBackend = trackingConfig.engine === 'backend' || trackingConfig.engine === 'auto';
            if (useBackend) {
                showToast('🚀 Iniciando Motor YOLOv8 (Backend / CPU & GPU)...', 'info');
                try {
                    const payload = {
                        ip: cameraIp,
                        rtspUrl: `rtsp://${cameraIp}:554/live/av0`,
                        deadzone: trackingConfig.deadzoneX,
                        mode: trackingConfig.mode,
                        panInvert: trackingConfig.panInvert,
                        tiltInvert: trackingConfig.tiltInvert
                    };

                    let started = false;
                    // Tenta porta direta 5055 no host
                    try {
                        const r5055 = await fetch(`http://localhost:5055/start`, {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify(payload)
                        });
                        if (r5055.ok) started = true;
                    } catch {}

                    // Fallback para rota do middleware
                    if (!started) {
                        const resp = await fetch(`${backendUrl}/api/ptz/auto-track/start`, {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify(payload)
                        });
                        const data = await resp.json();
                        if (data.status === 'started') started = true;
                    }

                    if (started) {
                        setIsTrackingActive(true);
                        setTrackingStatus('searching');
                        showToast('🎯 Auto-Tracking YOLOv8 Ativo e Rastreando!', 'success');
                        return;
                    }
                } catch (e: any) {
                    console.warn('[PTZ Backend AutoTrack Fallback]:', e);
                }
            }

            // Fallback para Browser se Backend não responder
            showToast('🔄 Inicializando IA no Navegador (MediaPipe)...', 'info');
            try {
                await initBrowserVision();
                setIsTrackingActive(true);
                setTrackingStatus('searching');
                showToast('🎯 Auto-Tracking Ativo! (Motor Navegador)', 'success');
            } catch (err: any) {
                setTrackingStatus('idle');
                showToast(`❌ Falha ao iniciar IA: ${err.message || 'Erro de carregamento'}`, 'warn');
            }
        }
    }, [isTrackingActive, trackingConfig, cameraIp, backendUrl, sendPtz, showToast]);

    // ========== BACKEND AUTO-TRACKING STATUS POLLER ==========
    useEffect(() => {
        if (!isTrackingActive) return;
        const useBackend = trackingConfig.engine === 'backend' || trackingConfig.engine === 'auto';
        if (!useBackend) return;

        const interval = setInterval(async () => {
            try {
                let data: any = null;
                try {
                    const r = await fetch(`http://localhost:5055/status`);
                    if (r.ok) data = await r.json();
                } catch {}

                if (!data) {
                    const r = await fetch(`${backendUrl}/api/ptz/auto-track/status`);
                    if (r.ok) data = await r.json();
                }

                if (data && data.box) {
                    setTrackingStatus('tracking');
                    const targetPerson: TrackedPerson = {
                        id: 1,
                        bbox: {
                            x: data.box.x,
                            y: data.box.y,
                            width: data.box.w,
                            height: data.box.h
                        },
                        confidence: data.box.conf || 0.9,
                        centerPoint: { x: data.box.x + data.box.w / 2, y: data.box.y + data.box.h * 0.35 }
                    };
                    setTrackedPersons([targetPerson]);
                    setActiveTarget(targetPerson);
                } else if (data && data.running) {
                    setTrackingStatus('searching');
                    setTrackedPersons([]);
                    setActiveTarget(null);
                }
            } catch {}
        }, 80);

        return () => clearInterval(interval);
    }, [isTrackingActive, trackingConfig.engine, backendUrl]);

    // ========== BROWSER AUTO-TRACKING INFERENCE & MOTION LOOP (Apenas quando engine === 'browser') ==========
    useEffect(() => {
        if (!isTrackingActive || trackingConfig.engine === 'backend') {
            if (trackingAnimationIdRef.current) {
                cancelAnimationFrame(trackingAnimationIdRef.current);
                trackingAnimationIdRef.current = null;
            }
            return;
        }

        let isRunning = true;

        const processTrackingFrame = () => {
            if (!isRunning) return;

            const now = performance.now();
            const realTime = Date.now();

            // 1. Checa se está em pausa de segurança por comando do operador humano
            if (realTime < safetyPauseUntilRef.current) {
                setTrackingStatus('paused');
                trackingAnimationIdRef.current = requestAnimationFrame(processTrackingFrame);
                return;
            }

            // 2. Throttling de inferência (~50ms = ~20 FPS para manter CPU < 10%)
            if (now - lastInferenceTimeRef.current >= 50 && videoRef.current && videoRef.current.videoWidth > 0) {
                lastInferenceTimeRef.current = now;

                try {
                    const persons = detectPersonsInFrame(videoRef.current, now);
                    setTrackedPersons(persons);

                    const target = selectTargetPerson(
                        persons,
                        lockedTargetIdRef.current,
                        clickTargetPointRef.current,
                        activeTarget
                    );
                    clickTargetPointRef.current = null;
                    setActiveTarget(target);

                    if (target) {
                        setTrackingStatus('tracking');

                        // Suaviza o ponto âncora com filtro adaptativo
                        const smoothedAnchor = smoothPoint(
                            target.centerPoint,
                            prevTargetAnchorRef.current,
                            trackingConfigRef.current.smoothing
                        );
                        prevTargetAnchorRef.current = smoothedAnchor;

                        // Calcula comandos com histerese (Schmitt trigger) e cooldown pós-parada
                        const currentMag = viscaZoomToMagnification(liveZoomVisca, lensMaxZoom);
                        const { cmd, nextState } = calculateTrackingStepWithHysteresis(
                            { ...target, centerPoint: smoothedAnchor },
                            trackingConfigRef.current,
                            trackingStateRef.current,
                            realTime,
                            currentMag
                        );
                        trackingStateRef.current = nextState;

                        if (cmd.shouldMove) {
                            const pDir = cmd.panDir === -1 ? 0x01 : (cmd.panDir === 1 ? 0x02 : 0x03);
                            const tDir = cmd.tiltDir === 1 ? 0x01 : (cmd.tiltDir === -1 ? 0x02 : 0x03);

                            const lastCmd = lastTrackingCommandRef.current;
                            const hasChanged = !lastCmd || lastCmd.panDir !== pDir || lastCmd.tiltDir !== tDir ||
                                Math.abs(lastCmd.panSpeed - cmd.panSpeed) >= 1 || Math.abs(lastCmd.tiltSpeed - cmd.tiltSpeed) >= 1;

                            if (hasChanged) {
                                sendPtz('move', {
                                    panDir: pDir,
                                    tiltDir: tDir,
                                    panSpeed: cmd.panSpeed,
                                    tiltSpeed: cmd.tiltSpeed
                                });
                                lastTrackingCommandRef.current = { panDir: pDir, tiltDir: tDir, panSpeed: cmd.panSpeed, tiltSpeed: cmd.tiltSpeed };
                            }

                            if (cmd.zoomDir !== 0 && trackingConfigRef.current.autoZoom) {
                                sendPtz('zoom', { direction: cmd.zoomDir > 0 ? 'in' : 'out', speed: cmd.zoomSpeed });
                            }
                        } else {
                            if (lastTrackingCommandRef.current && (lastTrackingCommandRef.current.panDir !== 0x03 || lastTrackingCommandRef.current.tiltDir !== 0x03)) {
                                sendPtz('move', { panDir: 0x03, tiltDir: 0x03, panSpeed: 1, tiltSpeed: 1 });
                                sendPtz('move', { direction: 'stop' });
                                lastTrackingCommandRef.current = { panDir: 0x03, tiltDir: 0x03, panSpeed: 0, tiltSpeed: 0 };
                                if (trackingConfigRef.current.autoZoom) {
                                    sendPtz('zoom', { direction: 'stop' });
                                }
                            }
                        }
                    } else {
                        setTrackingStatus('searching');
                        prevTargetAnchorRef.current = null;
                        trackingStateRef.current = { ...INITIAL_TRACKING_STATE, panCooldownUntil: realTime + 200, tiltCooldownUntil: realTime + 200 };
                        if (lastTrackingCommandRef.current && (lastTrackingCommandRef.current.panDir !== 0x03 || lastTrackingCommandRef.current.tiltDir !== 0x03)) {
                            sendPtz('move', { panDir: 0x03, tiltDir: 0x03, panSpeed: 1, tiltSpeed: 1 });
                            sendPtz('move', { direction: 'stop' });
                            lastTrackingCommandRef.current = { panDir: 0x03, tiltDir: 0x03, panSpeed: 0, tiltSpeed: 0 };
                        }
                    }
                } catch (e) {
                    console.warn('[AutoTracker Loop Error]:', e);
                }
            }

            trackingAnimationIdRef.current = requestAnimationFrame(processTrackingFrame);
        };

        trackingAnimationIdRef.current = requestAnimationFrame(processTrackingFrame);

        return () => {
            isRunning = false;
            if (trackingAnimationIdRef.current) {
                cancelAnimationFrame(trackingAnimationIdRef.current);
                trackingAnimationIdRef.current = null;
            }
        };
    }, [isTrackingActive, liveZoomVisca, lensMaxZoom, sendPtz]);

    // ========== ROI / BOX SELECTION & FRAMING LOGIC ==========
    const refreshCameraPosition = useCallback(async () => {
        try {
            const res = await fetch(`${backendUrl}/api/ptz/position?ip=${cameraIp}`);
            const data = await res.json();
            if (data && data.position && data.position.zoom !== undefined) {
                setLiveZoomVisca(data.position.zoom);
            }
        } catch { }
    }, [backendUrl, cameraIp]);

    const executeFramingMove = useCallback(async (calc: RoiFramingResult) => {
        setIsFramingExecuting(true);
        setFramingFlash(true);
        setTimeout(() => setFramingFlash(false), 700);

        try {
            const payload: any = {
                deltaPan: calc.deltaPanTicks,
                deltaTilt: calc.deltaTiltTicks,
                panSpeed: calc.panSpeed || presetSpeed || speed || 12,
                tiltSpeed: calc.tiltSpeed || Math.round((presetSpeed || speed || 12) * (20 / 24)),
                zoomDelayMs: calc.zoomDelayMs || 0,
                speed: presetSpeed || speed || 12,
                ip: cameraIp
            };
            // Send target zoom if scaleFactor > 1.05
            if (calc.scaleFactor > 1.05 && calc.targetZoomVisca >= 0) {
                payload.targetZoom = calc.targetZoomVisca;
            }

            console.log('[ROI Frontend] Dispatched framing payload:', payload, 'from calc:', calc);

            const resp = await fetch(`${backendUrl}/api/ptz/roi-frame`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            });
            const resultData = await resp.json();
            console.log('[ROI Backend Response]:', resultData);
            setConnected(true);
        } catch (err) {
            console.error("ROI Framing Error:", err);
            setConnected(false);
        } finally {
            setTimeout(() => {
                setIsFramingExecuting(false);
                if (roiMode === 'direct') {
                    setRoiBox(null);
                    setFramingCalc(null);
                }
            }, 400);
        }
    }, [backendUrl, cameraIp, presetSpeed, speed, roiMode]);

    const handleRoiPointerDown = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
        // Apenas processa se o usuário estiver intencionalmente usando ROI Framing (segurando CTRL)
        if (!isCtrlKeyHeld || !previewContainerRef.current) return;

        const target = e.target as HTMLElement;
        if (target.closest('button') || target.closest('input') || target.closest('.no-roi-drag')) {
            return;
        }

        const rect = previewContainerRef.current.getBoundingClientRect();
        const startX = e.clientX - rect.left;
        const startY = e.clientY - rect.top;

        e.preventDefault();
        try { (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); } catch { }

        triggerSafetyOverride('Enquadramento ROI Manual');
        refreshCameraPosition();

        setIsDrawingRoi(true);
        setRoiStart({ x: startX, y: startY });
        setRoiBox(null);
        setFramingCalc(null);
    }, [refreshCameraPosition, isCtrlKeyHeld, triggerSafetyOverride]);

    const handleRoiPointerMove = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
        if (!isDrawingRoi || !roiStart || !previewContainerRef.current) return;
        e.preventDefault();

        const rect = previewContainerRef.current.getBoundingClientRect();
        const curX = Math.max(0, Math.min(rect.width, e.clientX - rect.left));
        const curY = Math.max(0, Math.min(rect.height, e.clientY - rect.top));

        // Get exact active video viewport accounting for letterbox/pillarbox
        const viewport = getVideoViewportBounds(rect.width, rect.height, videoFit);

        // Lock selection strictly to 16:9 aspect ratio within active video area
        const box = getStrict16x9Box(roiStart, { x: curX, y: curY }, viewport);

        setRoiBox(box);

        const calc = calculateRoiFraming(
            box,
            viewport,
            liveZoomVisca,
            {
                hfovWide: lensHfov,
                maxZoomMultiplier: lensMaxZoom,
                ticksPerDegreePan: ticksPerDeg,
                ticksPerDegreeTilt: ticksPerDeg,
                panTrimPercent: panTrim,
                tiltTrimPercent: tiltTrim,
                zoomTrimPercent: zoomTrim
            },
            presetSpeed || speed || 12
        );
        setFramingCalc(calc);
    }, [isDrawingRoi, roiStart, videoFit, liveZoomVisca, lensHfov, lensMaxZoom, ticksPerDeg, panTrim, tiltTrim, zoomTrim, presetSpeed, speed]);

    const handleRoiPointerUp = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
        if (!isDrawingRoi || !roiStart || !previewContainerRef.current) return;
        try { (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId); } catch { }
        setIsDrawingRoi(false);

        const rect = previewContainerRef.current.getBoundingClientRect();
        const curX = Math.max(0, Math.min(rect.width, e.clientX - rect.left));
        const curY = Math.max(0, Math.min(rect.height, e.clientY - rect.top));
        const viewport = getVideoViewportBounds(rect.width, rect.height, videoFit);

        const box = getStrict16x9Box(roiStart, { x: curX, y: curY }, viewport);
        setRoiBox(box);

        // Tap-to-Center (single click / minimal drag <= 20px)
        if (box.width <= 20 && box.height <= 20) {
            const clickX = Math.max(viewport.x, Math.min(viewport.x + viewport.width, curX));
            const clickY = Math.max(viewport.y, Math.min(viewport.y + viewport.height, curY));

            const tap = calculateTapToCenter(
                clickX,
                clickY,
                viewport,
                0,
                {
                    hfovWide: lensHfov,
                    maxZoomMultiplier: lensMaxZoom,
                    ticksPerDegreePan: ticksPerDeg,
                    ticksPerDegreeTilt: ticksPerDeg,
                    panTrimPercent: panTrim,
                    tiltTrimPercent: tiltTrim
                },
                presetSpeed || speed || 12
            );

            const tapBox: SelectionBox = {
                x: Math.max(viewport.x, Math.min(viewport.x + viewport.width - 64, Math.round(clickX - 32))),
                y: Math.max(viewport.y, Math.min(viewport.y + viewport.height - 36, Math.round(clickY - 18))),
                width: 64,
                height: 36 // 16:9
            };
            setRoiBox(tapBox);

            const tapCalc: RoiFramingResult = {
                deltaPanTicks: tap.deltaPanTicks,
                deltaTiltTicks: tap.deltaTiltTicks,
                deltaPanDeg: tap.deltaPanDeg,
                deltaTiltDeg: tap.deltaTiltDeg,
                targetZoomVisca: 0,
                scaleFactor: 1.0,
                centerNormX: (clickX - (viewport.x + viewport.width / 2)) / (viewport.width / 2),
                centerNormY: ((viewport.y + viewport.height / 2) - clickY) / (viewport.height / 2),
                panSpeed: tap.panSpeed,
                tiltSpeed: tap.tiltSpeed,
                zoomDelayMs: 0,
                isMaxZoomClamped: false,
                targetMagnification: 1.0
            };
            setFramingCalc(tapCalc);

            if (roiMode === 'direct') {
                executeFramingMove(tapCalc);
            }
        } else {
            // Direct synchronous calculation of the final dragged box to avoid any stale React state
            const finalCalc = calculateRoiFraming(
                box,
                viewport,
                0,
                {
                    hfovWide: lensHfov,
                    maxZoomMultiplier: lensMaxZoom,
                    ticksPerDegreePan: ticksPerDeg,
                    ticksPerDegreeTilt: ticksPerDeg,
                    panTrimPercent: panTrim,
                    tiltTrimPercent: tiltTrim,
                    zoomTrimPercent: zoomTrim
                },
                presetSpeed || speed || 12
            );
            setFramingCalc(finalCalc);

            if (roiMode === 'direct') {
                executeFramingMove(finalCalc);
            }
        }
    }, [isDrawingRoi, roiStart, videoFit, lensHfov, lensMaxZoom, ticksPerDeg, panTrim, tiltTrim, zoomTrim, presetSpeed, speed, roiMode, executeFramingMove]);


    // ========== VIRTUAL JOYSTICK ("MANCHE") LOGIC ==========
    const stopManche = useCallback(() => {
        manchePuckOffsetRef.current = null;
        if (mancheIntervalRef.current) {
            clearInterval(mancheIntervalRef.current);
            mancheIntervalRef.current = null;
        }
        clearBrakeRamp();
        setIsDraggingManche(false);
        setManchePos({ x: 0, y: 0 });

        const initialCmd = mancheCommandRef.current;
        if (!initialCmd || brakeMs <= 0) {
            mancheCommandRef.current = null;
            setActiveBtn(null);
            sendPtz('move', { direction: 'stop' });
            return;
        }

        const startPan = initialCmd.panDir !== 0x03 ? (initialCmd.panSpeed || 0) : 0;
        const startTilt = initialCmd.tiltDir !== 0x03 ? (initialCmd.tiltSpeed || 0) : 0;

        if (startPan <= 1 && startTilt <= 1) {
            mancheCommandRef.current = null;
            setActiveBtn(null);
            sendPtz('move', { direction: 'stop' });
            return;
        }

        const STEP_INTERVAL_MS = 45;
        const totalSteps = Math.max(2, Math.round(brakeMs / STEP_INTERVAL_MS));
        let step = 0;

        brakeRampRef.current = setInterval(() => {
            step++;
            const t = Math.min(step / totalSteps, 1);
            // Cubic ease-out deceleration curve for ultra smooth stop
            const factor = (1 - t) * (1 - t) * (1 - t);
            const curPan = Math.round(startPan * factor);
            const curTilt = Math.round(startTilt * factor);

            if (step >= totalSteps || (curPan <= 0 && curTilt <= 0)) {
                clearBrakeRamp();
                mancheCommandRef.current = null;
                setActiveBtn(null);
                sendPtz('move', { direction: 'stop' });
            } else {
                const stepCmd = {
                    panDir: curPan > 0 ? initialCmd.panDir : 0x03,
                    tiltDir: curTilt > 0 ? initialCmd.tiltDir : 0x03,
                    panSpeed: Math.max(1, curPan),
                    tiltSpeed: Math.max(1, curTilt)
                };
                mancheCommandRef.current = stepCmd;
                sendPtz('move', stepCmd);
            }
        }, STEP_INTERVAL_MS);
    }, [sendPtz, brakeMs, clearBrakeRamp]);

    const updateMancheMovement = useCallback((dx: number, dy: number, maxRadius = 40, overrideSuper?: boolean) => {
        manchePuckOffsetRef.current = { dx, dy, maxRadius };
        const dist = Math.hypot(dx, dy);
        const clampedDist = Math.min(dist, maxRadius);
        const angle = Math.atan2(dy, dx);
        const puckX = dist > 0 ? Math.cos(angle) * clampedDist : 0;
        const puckY = dist > 0 ? Math.sin(angle) * clampedDist : 0;
        setManchePos({ x: puckX, y: puckY });

        const deadzone = 4;
        if (dist < deadzone) {
            if (mancheCommandRef.current) {
                mancheCommandRef.current = null;
                sendPtz('move', { direction: 'stop' });
            }
            setActiveBtn(null);
            return;
        }

        const normX = puckX / maxRadius; // -1 .. +1
        const normY = puckY / maxRadius; // -1 .. +1
        const absX = Math.abs(normX);
        const absY = Math.abs(normY);

        // Thresholds for pan / tilt axis
        const axisThreshold = 0.12;
        const panDir = absX < axisThreshold ? 0x03 : (normX < 0 ? 0x01 : 0x02); // 1=Left, 2=Right, 3=Stop
        const tiltDir = absY < axisThreshold ? 0x03 : (normY < 0 ? 0x01 : 0x02); // 1=Up, 2=Down, 3=Stop

        const isSuper = overrideSuper !== undefined ? overrideSuper : isAltKeyHeldRef.current;
        const effectivePanMax = isSuper ? 24 : speedRef.current;
        const effectiveTiltMax = isSuper ? 20 : (speedRef.current * (20 / 24));

        const panSpeed = Math.max(1, Math.min(24, Math.round(absX * effectivePanMax)));
        const tiltSpeed = Math.max(1, Math.min(20, Math.round(absY * effectiveTiltMax)));

        const cmd = { panDir, tiltDir, panSpeed, tiltSpeed };
        mancheCommandRef.current = cmd;

        // Feedback active direction name
        let activeDirName = 'manche';
        if (tiltDir === 0x01) activeDirName = panDir === 0x01 ? 'up-left' : panDir === 0x02 ? 'up-right' : 'up';
        else if (tiltDir === 0x02) activeDirName = panDir === 0x01 ? 'down-left' : panDir === 0x02 ? 'down-right' : 'down';
        else if (panDir === 0x01) activeDirName = 'left';
        else if (panDir === 0x02) activeDirName = 'right';
        setActiveBtn(activeDirName);

        sendPtz('move', cmd);

        if (!mancheIntervalRef.current) {
            mancheIntervalRef.current = setInterval(() => {
                if (mancheCommandRef.current) {
                    sendPtz('move', mancheCommandRef.current);
                }
            }, 85);
        }
    }, [sendPtz]);

    const handleManchePointerDown = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
        e.preventDefault();
        e.stopPropagation();
        triggerSafetyOverride('Joystick Manual');
        clearBrakeRamp();
        clearRamp();
        try { (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); } catch {}
        setIsDraggingManche(true);

        if (!mancheContainerRef.current) return;
        const rect = mancheContainerRef.current.getBoundingClientRect();
        const centerX = rect.left + rect.width / 2;
        const centerY = rect.top + rect.height / 2;
        const dx = e.clientX - centerX;
        const dy = e.clientY - centerY;
        updateMancheMovement(dx, dy, Math.min(rect.width, rect.height) * 0.45);
    }, [clearBrakeRamp, updateMancheMovement, triggerSafetyOverride]);

    const handleManchePointerMove = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
        if (!isDraggingManche || !mancheContainerRef.current) return;
        e.preventDefault();
        const rect = mancheContainerRef.current.getBoundingClientRect();
        const centerX = rect.left + rect.width / 2;
        const centerY = rect.top + rect.height / 2;
        const dx = e.clientX - centerX;
        const dy = e.clientY - centerY;
        updateMancheMovement(dx, dy, Math.min(rect.width, rect.height) * 0.45);
    }, [isDraggingManche, updateMancheMovement]);

    const handleManchePointerUp = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
        try { (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId); } catch {}
        stopManche();
    }, [stopManche]);

    const dirPuckMap: Record<string, { x: number; y: number }> = {
        'up': { x: 0, y: -30 },
        'down': { x: 0, y: 30 },
        'left': { x: -30, y: 0 },
        'right': { x: 30, y: 0 },
        'up-left': { x: -22, y: -22 },
        'up-right': { x: 22, y: -22 },
        'down-left': { x: -22, y: 22 },
        'down-right': { x: 22, y: 22 },
        'home': { x: 0, y: 0 },
    };

    // ========== EASE-IN / EASE-OUT RAMP for PAN/TILT ==========
    const clearRamp = useCallback(() => {
        if (rampRef.current.interval) { clearInterval(rampRef.current.interval); rampRef.current.interval = null; }
    }, []);

    const handleMoveDown = useCallback((dir: string) => {
        triggerSafetyOverride('Teclado/D-Pad');
        clearRamp();
        clearBrakeRamp();
        setActiveBtn(dir);
        if (dirPuckMap[dir]) {
            setManchePos(dirPuckMap[dir]);
        }
        const isSuper = isAltKeyHeldRef.current;
        const target = isSuper ? 24 : (menuMode ? 1 : speedRef.current);
        rampRef.current.dir = dir;

        if (isSuper) {
            rampRef.current.curSpeed = 24;
            sendPtz('move', { direction: dir, speed: 24 });
        } else {
            let step = 0;
            // Send first command immediately at speed 1
            sendPtz('move', { direction: dir, speed: 1 });
            rampRef.current.curSpeed = 1;

            rampRef.current.interval = setInterval(() => {
                step++;
                const t = Math.min(step / RAMP_STEPS, 1);
                const eased = t * t; // quadratic ease-in: slow start, fast end
                const s = Math.max(1, Math.round(1 + eased * (target - 1)));
                rampRef.current.curSpeed = s;
                sendPtz('move', { direction: dir, speed: s });
                if (step >= RAMP_STEPS) {
                    clearRamp();
                    // Final at exact target
                    sendPtz('move', { direction: dir, speed: target });
                    rampRef.current.curSpeed = target;
                }
            }, STEP_MS);
        }
    }, [clearRamp, clearBrakeRamp, menuMode, sendPtz, triggerSafetyOverride]);

    const handleMoveUp = useCallback(() => {
        clearRamp();
        clearBrakeRamp();
        setManchePos({ x: 0, y: 0 });
        const fromSpeed = rampRef.current.curSpeed || 1;
        const dir = rampRef.current.dir;
        if (!dir || brakeMs <= 0) {
            sendPtz('move', { direction: 'stop' });
            rampRef.current.dir = null;
            rampRef.current.curSpeed = 0;
            setActiveBtn(null);
            return;
        }

        const STEP_INTERVAL_MS = 45;
        const totalSteps = Math.max(2, Math.round(brakeMs / STEP_INTERVAL_MS));
        let step = 0;

        brakeRampRef.current = setInterval(() => {
            step++;
            const t = Math.min(step / totalSteps, 1);
            const factor = (1 - t) * (1 - t) * (1 - t); // cubic ease-out
            const s = Math.round(fromSpeed * factor);
            rampRef.current.curSpeed = s;
            if (s <= 0 || step >= totalSteps) {
                clearBrakeRamp();
                sendPtz('move', { direction: 'stop' });
                rampRef.current.dir = null;
                rampRef.current.curSpeed = 0;
                setActiveBtn(null);
            } else {
                sendPtz('move', { direction: dir, speed: Math.max(1, s) });
            }
        }, STEP_INTERVAL_MS);
    }, [clearRamp, clearBrakeRamp, brakeMs, sendPtz]);

    // ========== EASE-IN / EASE-OUT for ZOOM ==========
    const clearZoomRamp = useCallback(() => {
        if (zoomRampRef.current.interval) { clearInterval(zoomRampRef.current.interval); zoomRampRef.current.interval = null; }
    }, []);

    const handleZoomDown = useCallback((dir: string) => {
        triggerSafetyOverride('Zoom Manual');
        clearZoomRamp();
        setActiveBtn(`zoom-${dir}`);
        const isSuper = isAltKeyHeldRef.current;
        const target = isSuper ? 7 : Math.min(7, Math.ceil(speedRef.current / 3));
        zoomRampRef.current.dir = dir;

        if (isSuper) {
            zoomRampRef.current.curSpeed = 7;
            sendPtz('zoom', { direction: dir, speed: 7 });
        } else {
            let step = 0;
            sendPtz('zoom', { direction: dir, speed: 1 });
            zoomRampRef.current.curSpeed = 1;

            zoomRampRef.current.interval = setInterval(() => {
                step++;
                const t = Math.min(step / RAMP_STEPS, 1);
                const s = Math.max(1, Math.round(1 + t * t * (target - 1)));
                zoomRampRef.current.curSpeed = s;
                sendPtz('zoom', { direction: dir, speed: s });
                if (step >= RAMP_STEPS) { clearZoomRamp(); zoomRampRef.current.curSpeed = target; }
            }, STEP_MS);
        }
    }, [clearZoomRamp, sendPtz, triggerSafetyOverride]);

    const handleZoomUp = useCallback(() => {
        clearZoomRamp();
        const fromSpeed = zoomRampRef.current.curSpeed || 1;
        const dir = zoomRampRef.current.dir;
        if (!dir) { sendPtz('zoom', { direction: 'stop' }); setActiveBtn(null); return; }
        let step = 0;

        zoomRampRef.current.interval = setInterval(() => {
            step++;
            const t = Math.min(step / RAMP_STEPS, 1);
            const s = Math.max(0, Math.round(fromSpeed * (1 - t * (2 - t))));
            if (s <= 0 || step >= RAMP_STEPS) {
                clearZoomRamp();
                sendPtz('zoom', { direction: 'stop' });
                zoomRampRef.current.dir = null;
                zoomRampRef.current.curSpeed = 0;
                setActiveBtn(null);
            } else {
                sendPtz('zoom', { direction: dir, speed: s });
            }
        }, STEP_MS);
    }, [clearZoomRamp, sendPtz]);

    const handleHome = useCallback(() => {
        triggerSafetyOverride('Centralização Home');
        clearRamp();
        clearBrakeRamp();
        setActiveBtn('home');
        setManchePos({ x: 0, y: 0 });
        sendPtz('home');
        showToast('🎯 Centralizando Câmera (Home)', 'info');
        setTimeout(() => setActiveBtn(null), 600);
    }, [clearRamp, clearBrakeRamp, sendPtz, showToast, triggerSafetyOverride]);

    const handlePresetCall = useCallback((num: number) => {
        triggerSafetyOverride(`Preset ${num}`);
        sendPtz('preset', { id: num, speed: presetSpeed });
        setActivePresetPill({ id: num, mode: 'call' });
        setTimeout(() => setActivePresetPill(null), 800);
        showToast(`📍 Chamando Posição ${num}`, 'info');
    }, [sendPtz, presetSpeed, showToast, triggerSafetyOverride]);

    const handlePresetStore = useCallback((num: number) => {
        triggerSafetyOverride(`Salvar Preset ${num}`);
        sendPtz('store-preset', { id: num });
        setActivePresetPill({ id: num, mode: 'store' });
        setTimeout(() => setActivePresetPill(null), 1200);
        showToast(`💾 Posição ${num} Salva!`, 'success');
    }, [sendPtz, showToast, triggerSafetyOverride]);

    const handlePreset = (i: number) => {
        if (saveMode) {
            if (window.confirm(`SALVAR (Sobrescrever) Posição ${i}?`)) {
                handlePresetStore(i);
                setSaveMode(false);
            }
        } else {
            handlePresetCall(i);
        }
    };

    // Helper: Direction resolution from active keys set
    const resolveDirectionFromKeys = useCallback((keys: Set<string>): string | null => {
        if (keys.has('Numpad7') || keys.has('NumpadHome')) return 'up-left';
        if (keys.has('Numpad9') || keys.has('NumpadPageUp')) return 'up-right';
        if (keys.has('Numpad1') || keys.has('NumpadEnd')) return 'down-left';
        if (keys.has('Numpad3') || keys.has('NumpadPageDown')) return 'down-right';

        const hasUp = keys.has('Numpad8') || keys.has('NumpadUp');
        const hasDown = keys.has('Numpad2') || keys.has('NumpadDown');
        const hasLeft = keys.has('Numpad4') || keys.has('NumpadLeft');
        const hasRight = keys.has('Numpad6') || keys.has('NumpadRight');

        if (hasUp && hasLeft) return 'up-left';
        if (hasUp && hasRight) return 'up-right';
        if (hasDown && hasLeft) return 'down-left';
        if (hasDown && hasRight) return 'down-right';

        if (hasUp) return 'up';
        if (hasDown) return 'down';
        if (hasLeft) return 'left';
        if (hasRight) return 'right';

        return null;
    }, []);

    // Helper: Dynamic speed switcher during ongoing movement (Super-Speed Turbo on/off)
    const applySpeedChange = useCallback((isSuper: boolean) => {
        // 1. Directional movement in progress (Pan/Tilt via Numpad or UI button)
        const activeDir = rampRef.current.dir || resolveDirectionFromKeys(activePtzKeysRef.current);
        if (activeDir) {
            clearRamp();
            const targetSpeed = isSuper ? 24 : (menuMode ? 1 : speedRef.current);
            rampRef.current.curSpeed = targetSpeed;
            rampRef.current.dir = activeDir;
            sendPtz('move', { direction: activeDir, speed: targetSpeed });
        }

        // 2. Zoom movement in progress (Zoom In/Out via Numpad or UI button)
        const activeZoomDir = zoomRampRef.current.dir || (activePtzKeysRef.current.has('zoom-in') ? 'in' : activePtzKeysRef.current.has('zoom-out') ? 'out' : null);
        if (activeZoomDir) {
            clearZoomRamp();
            const targetZoomSpeed = isSuper ? 7 : Math.min(7, Math.ceil(speedRef.current / 3));
            zoomRampRef.current.curSpeed = targetZoomSpeed;
            zoomRampRef.current.dir = activeZoomDir;
            sendPtz('zoom', { direction: activeZoomDir, speed: targetZoomSpeed });
        }

        // 3. Virtual Joystick ("Manche") currently being dragged
        if (isDraggingManche && manchePuckOffsetRef.current) {
            const { dx, dy, maxRadius } = manchePuckOffsetRef.current;
            updateMancheMovement(dx, dy, maxRadius, isSuper);
        }
    }, [clearRamp, clearZoomRamp, resolveDirectionFromKeys, menuMode, sendPtz, isDraggingManche, updateMancheMovement]);

    // Helper: Extract numeric slot from key event (handles Numpad, Digits, shifted Numpad keys & symbols)
    const extractNumberFromKey = useCallback((e: KeyboardEvent): number | null => {
        const codeMap: Record<string, number> = {
            'Numpad1': 1, 'Digit1': 1, 'NumpadEnd': 1,
            'Numpad2': 2, 'Digit2': 2, 'NumpadDown': 2,
            'Numpad3': 3, 'Digit3': 3, 'NumpadPageDown': 3,
            'Numpad4': 4, 'Digit4': 4, 'NumpadLeft': 4,
            'Numpad5': 5, 'Digit5': 5, 'NumpadClear': 5,
            'Numpad6': 6, 'Digit6': 6, 'NumpadRight': 6,
            'Numpad7': 7, 'Digit7': 7, 'NumpadHome': 7,
            'Numpad8': 8, 'Digit8': 8, 'NumpadUp': 8,
            'Numpad9': 9, 'Digit9': 9, 'NumpadPageUp': 9,
            'Numpad0': 10, 'Digit0': 10, 'NumpadInsert': 10,
        };
        if (codeMap[e.code] !== undefined) return codeMap[e.code];

        const keyMap: Record<string, number> = {
            '1': 1, 'End': 1, '!': 1,
            '2': 2, 'ArrowDown': 2, '@': 2, '"': 2,
            '3': 3, 'PageDown': 3, '#': 3, '§': 3,
            '4': 4, 'ArrowLeft': 4, '$': 4,
            '5': 5, 'Clear': 5, '%': 5,
            '6': 6, 'ArrowRight': 6, '¨': 6, '^': 6, '&': 6,
            '7': 7, 'Home': 7, '/': 7,
            '8': 8, 'ArrowUp': 8, '*': 8, '(': 8,
            '9': 9, 'PageUp': 9, ')': 9,
            '0': 10, 'Insert': 10, '=': 10,
        };
        if (keyMap[e.key] !== undefined) return keyMap[e.key];

        return null;
    }, []);

    // Global Keypad & PTZ Shortcuts Listener
    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Control' || e.ctrlKey || e.metaKey) {
                setIsCtrlKeyHeld(true);
            }

            const target = e.target as HTMLElement;
            const activeEl = document.activeElement as HTMLElement;
            const isInput = (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable)) ||
                            (activeEl && (activeEl.tagName === 'INPUT' || activeEl.tagName === 'TEXTAREA' || activeEl.tagName === 'SELECT' || activeEl.isContentEditable));
            if (isInput) return;

            // Handle Alt keydown for Super-Speed (Turbo Max 24)
            if (e.key === 'Alt' || e.code === 'AltLeft' || e.code === 'AltRight') {
                e.preventDefault();
                if (!isAltKeyHeldRef.current) {
                    isAltKeyHeldRef.current = true;
                    setIsAltKeyHeld(true);
                    applySpeedChange(true);
                }
                return;
            }

            const isCtrl = e.ctrlKey || e.metaKey;
            const isShift = e.shiftKey;

            // 1. PRESETS:
            // - Store (Salvar): Shift + Number OR Ctrl + Shift + Number
            // - Recall (Chamar): Ctrl + Number (without Shift)
            const isSave = isShift || (isCtrl && isShift);
            const isRecall = isCtrl && !isShift;

            if (isSave || isRecall) {
                const num = extractNumberFromKey(e);
                if (num !== null) {
                    e.preventDefault();
                    e.stopPropagation();
                    if (isSave) {
                        handlePresetStore(num);
                    } else {
                        handlePresetCall(num);
                    }
                    return;
                }
            }

            // 2. DIRECTIONAL & ZOOM KEYPAD (Only when not holding Ctrl or Shift - Alt is allowed for super-speed)
            if (isCtrl || isShift) return;

            // Zoom In: NumpadAdd or '+'
            if (e.code === 'NumpadAdd' || e.key === '+') {
                e.preventDefault();
                e.stopPropagation();
                if (!e.repeat && !activePtzKeysRef.current.has('zoom-in')) {
                    activePtzKeysRef.current.add('zoom-in');
                    handleZoomDown('in');
                }
                return;
            }

            // Zoom Out: NumpadSubtract or '-'
            if (e.code === 'NumpadSubtract' || e.key === '-') {
                e.preventDefault();
                e.stopPropagation();
                if (!e.repeat && !activePtzKeysRef.current.has('zoom-out')) {
                    activePtzKeysRef.current.add('zoom-out');
                    handleZoomDown('out');
                }
                return;
            }

            // Center / Home: Numpad5 or '5' (when not holding Shift/Ctrl)
            if (e.code === 'Numpad5' || e.code === 'NumpadClear' || (!isShift && e.key === '5')) {
                e.preventDefault();
                e.stopPropagation();
                if (!e.repeat) {
                    handleHome();
                }
                return;
            }

            // Numpad Directional Keys (8, 2, 4, 6, 7, 9, 1, 3)
            const isDirKey = [
                'Numpad8', 'Numpad2', 'Numpad4', 'Numpad6',
                'Numpad7', 'Numpad9', 'Numpad1', 'Numpad3',
                'NumpadUp', 'NumpadDown', 'NumpadLeft', 'NumpadRight',
                'NumpadHome', 'NumpadPageUp', 'NumpadEnd', 'NumpadPageDown'
            ].includes(e.code) || (!isShift && ['8', '2', '4', '6', '7', '9', '1', '3'].includes(e.key));

            if (isDirKey) {
                e.preventDefault();
                e.stopPropagation();
                const keyIdentifier = e.code.startsWith('Numpad') ? e.code : `Numpad${e.key}`;
                if (!activePtzKeysRef.current.has(keyIdentifier)) {
                    activePtzKeysRef.current.add(keyIdentifier);
                    const targetDir = resolveDirectionFromKeys(activePtzKeysRef.current);
                    if (targetDir) {
                        handleMoveDown(targetDir);
                    }
                }
            }
        };

        const handleKeyUp = (e: KeyboardEvent) => {
            if (e.key === 'Control' || (!e.ctrlKey && !e.metaKey)) {
                setIsCtrlKeyHeld(false);
            }

            // Handle Alt keyup (Release Super-Speed and resume at marked speed)
            if (e.key === 'Alt' || e.code === 'AltLeft' || e.code === 'AltRight') {
                e.preventDefault();
                if (isAltKeyHeldRef.current) {
                    isAltKeyHeldRef.current = false;
                    setIsAltKeyHeld(false);
                    applySpeedChange(false);
                }
                return;
            }

            // Zoom In release
            if (e.code === 'NumpadAdd' || e.key === '+') {
                activePtzKeysRef.current.delete('zoom-in');
                if (!activePtzKeysRef.current.has('zoom-out')) {
                    handleZoomUp();
                }
                return;
            }

            // Zoom Out release
            if (e.code === 'NumpadSubtract' || e.key === '-') {
                activePtzKeysRef.current.delete('zoom-out');
                if (!activePtzKeysRef.current.has('zoom-in')) {
                    handleZoomUp();
                }
                return;
            }

            // Directional keys release
            const keyIdentifier = e.code.startsWith('Numpad') ? e.code : `Numpad${e.key}`;
            if (activePtzKeysRef.current.has(keyIdentifier)) {
                activePtzKeysRef.current.delete(keyIdentifier);
                const nextDir = resolveDirectionFromKeys(activePtzKeysRef.current);
                if (nextDir) {
                    handleMoveDown(nextDir);
                } else {
                    handleMoveUp();
                }
            }
        };

        const handleBlur = () => {
            setIsCtrlKeyHeld(false);
            isAltKeyHeldRef.current = false;
            setIsAltKeyHeld(false);
            if (activePtzKeysRef.current.size > 0) {
                activePtzKeysRef.current.clear();
                handleMoveUp();
                handleZoomUp();
            }
        };

        window.addEventListener('keydown', handleKeyDown);
        window.addEventListener('keyup', handleKeyUp);
        window.addEventListener('blur', handleBlur);
        return () => {
            window.removeEventListener('keydown', handleKeyDown);
            window.removeEventListener('keyup', handleKeyUp);
            window.removeEventListener('blur', handleBlur);
        };
    }, [handleMoveDown, handleMoveUp, handleZoomDown, handleZoomUp, handleHome, handlePresetCall, handlePresetStore, extractNumberFromKey, resolveDirectionFromKeys, applySpeedChange]);

    const handleMenu = (action: string) => sendPtz('menu', { action });
    const handleFocus = (mode: string, direction?: string) => sendPtz('focus', { mode, direction, speed: Math.min(7, Math.ceil(speed / 3)) });
    const handleExposure = (mode: string, action?: string) => sendPtz('exposure', { mode, action });
    const handleWB = (mode: string, action?: string) => sendPtz('wb', { mode, action });
    const handleReset = () => { if (confirm("Resetar conexão VISCA?")) sendPtz('reset'); };

    const ptzStyle = (btnId: string, base: any = {}): React.CSSProperties => {
        const alpha = btnOpacity / 100;
        const isActive = activeBtn === btnId;
        const blurAmount = Math.min(4, Math.round(alpha * 4));
        return {
            ...base,
            background: isActive
                ? `rgba(33, 150, 243, ${Math.max(0.8, alpha)})`
                : (base.background ? base.background : (alpha > 0 ? `rgba(36, 36, 36, ${alpha})` : 'transparent')),
            color: '#ffffff',
            border: isActive
                ? '1px solid rgba(100, 181, 246, 0.9)'
                : (alpha > 0 ? `1px solid rgba(255, 255, 255, ${alpha * 0.25 + 0.12})` : '1px solid transparent'),
            borderRadius: '6px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer',
            backdropFilter: blurAmount > 0 ? `blur(${blurAmount}px)` : 'none',
            boxShadow: isActive
                ? '0 0 14px rgba(33, 150, 243, 0.7)'
                : (alpha > 0 ? `0 2px 5px rgba(0, 0, 0, ${alpha * 0.4})` : 'none'),
            filter: 'drop-shadow(0 1px 2px rgba(0, 0, 0, 0.85))',
            transition: 'background 0.15s ease, box-shadow 0.3s ease, transform 0.15s ease, border-color 0.15s ease, opacity 0.3s ease',
            transform: isActive ? 'scale(0.95)' : 'scale(1)',
        };
    };

    return (
        <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', background: '#111', color: '#fff', position: 'relative', overflow: 'hidden' }}>
            {/* Live Video Preview (WebSocket H.264) */}
            {!vmixInputKey && (
                <video ref={videoRef} autoPlay muted playsInline
                    style={{
                        position: 'absolute', top: 0, left: 0, width: '100%', height: '100%',
                        objectFit: videoFit as any,
                        opacity: previewOpacity / 100,
                        filter: `brightness(${previewBrightness}%) contrast(${previewContrast}%)`,
                        zIndex: 0,
                        pointerEvents: 'none'
                    }}
                />
            )}
            {/* vMix Snapshot Preview */}
            {imageUrl && (
                <div style={{
                    position: 'absolute', top: 0, left: 0, right: 0, bottom: 0,
                    backgroundImage: `url(${imageUrl})`,
                    backgroundSize: 'cover',
                    backgroundPosition: 'center',
                    opacity: previewOpacity / 100,
                    filter: `brightness(${previewBrightness}%) contrast(${previewContrast}%)`,
                    zIndex: 0,
                    pointerEvents: 'none'
                }} />
            )}

            {/* Interactive ROI Selection & Framing Layer (Ativa ao segurar CTRL ou em desenho) */}
            {isAltKeyHeld && (
                <div style={{
                    position: 'absolute',
                    top: 42,
                    left: '50%',
                    transform: 'translateX(-50%)',
                    background: 'linear-gradient(135deg, #ff9100, #ff3d00)',
                    color: '#fff',
                    padding: '4px 14px',
                    borderRadius: '20px',
                    fontSize: '11px',
                    fontWeight: '900',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px',
                    boxShadow: '0 0 20px rgba(255, 61, 0, 0.9), 0 2px 8px rgba(0,0,0,0.8)',
                    border: '1px solid rgba(255, 255, 255, 0.4)',
                    zIndex: 35,
                    pointerEvents: 'none',
                    letterSpacing: '0.5px',
                    animation: 'pulse 0.8s infinite'
                }}>
                    <span>⚡ SUPER-VELOCIDADE (MAX 24)</span>
                </div>
            )}
            {toastMsg && !isAltKeyHeld && (
                <div style={{
                    position: 'absolute',
                    top: 42,
                    left: '50%',
                    transform: 'translateX(-50%)',
                    background: toastMsg.type === 'success' ? 'rgba(46, 125, 50, 0.95)' : (toastMsg.type === 'warn' ? 'rgba(230, 81, 0, 0.95)' : 'rgba(21, 101, 192, 0.95)'),
                    color: '#fff',
                    padding: '4px 14px',
                    borderRadius: '20px',
                    fontSize: '11px',
                    fontWeight: 'bold',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px',
                    boxShadow: '0 4px 15px rgba(0,0,0,0.8), 0 0 10px rgba(33, 150, 243, 0.5)',
                    zIndex: 30,
                    pointerEvents: 'none',
                    backdropFilter: 'blur(4px)',
                    border: '1px solid rgba(255,255,255,0.3)',
                    whiteSpace: 'nowrap',
                    animation: 'pulse 0.3s ease-out'
                }}>
                    {toastMsg.text}
                </div>
            )}
            {/* Interactive Framing & Auto-Tracking Layer */}
            <div
                ref={previewContainerRef}
                onPointerDown={handleRoiPointerDown}
                onPointerMove={handleRoiPointerMove}
                onPointerUp={handleRoiPointerUp}
                onPointerCancel={handleRoiPointerUp}
                style={{
                    position: 'absolute',
                    inset: 0,
                    zIndex: (isCtrlKeyHeld || isDrawingRoi) ? 15 : 2,
                    pointerEvents: (isCtrlKeyHeld || isDrawingRoi) ? 'auto' : 'none',
                    cursor: (isCtrlKeyHeld || isDrawingRoi) ? 'crosshair' : 'default',
                    touchAction: 'none',
                    userSelect: 'none'
                }}
            >
                {/* ========== AUTO-TRACKING VISUAL HUD OVERLAY ========== */}
                {(isTrackingActive || showTrackingGuides) && (
                    <>
                        {/* Deadzone Guide Box */}
                        {showTrackingGuides && (
                            <div
                                style={{
                                    position: 'absolute',
                                    left: `${(0.50 - trackingConfig.deadzoneX / 2) * 100}%`,
                                    top: `${(trackingConfig.headroomRatio - trackingConfig.deadzoneY / 2) * 100}%`,
                                    width: `${trackingConfig.deadzoneX * 100}%`,
                                    height: `${trackingConfig.deadzoneY * 100}%`,
                                    border: '1px dashed rgba(0, 229, 255, 0.6)',
                                    background: 'rgba(0, 229, 255, 0.04)',
                                    pointerEvents: 'none',
                                    borderRadius: '4px',
                                    zIndex: 2
                                }}
                            >
                                <span style={{ position: 'absolute', top: 2, left: 4, fontSize: '8px', color: '#00e5ff', fontWeight: 'bold' }}>DEADZONE</span>
                            </div>
                        )}

                        {/* Headroom Target Line */}
                        {showTrackingGuides && (
                            <div
                                style={{
                                    position: 'absolute',
                                    left: 0,
                                    right: 0,
                                    top: `${trackingConfig.headroomRatio * 100}%`,
                                    borderTop: '1px dashed rgba(255, 235, 59, 0.6)',
                                    pointerEvents: 'none',
                                    zIndex: 2
                                }}
                            >
                                <span style={{ position: 'absolute', right: 6, top: -14, fontSize: '8px', color: '#ffeb3b', fontWeight: 'bold', background: 'rgba(0,0,0,0.6)', padding: '1px 4px', borderRadius: '2px' }}>
                                    HEADROOM: {Math.round(trackingConfig.headroomRatio * 100)}%
                                </span>
                            </div>
                        )}

                        {/* Tracked Persons Bounding Boxes */}
                        {trackedPersons.map(person => {
                            const isTarget = activeTarget && activeTarget.id === person.id;
                            const isLocked = lockedTargetId === person.id;
                            const strokeColor = isTarget ? (isLocked ? '#00e676' : '#00e5ff') : '#ffeb3b';
                            const bgColor = isTarget ? (isLocked ? 'rgba(0, 230, 118, 0.12)' : 'rgba(0, 229, 255, 0.08)') : 'rgba(255, 235, 59, 0.05)';

                            return (
                                <div
                                    key={person.id}
                                    onClick={(e) => {
                                        e.stopPropagation();
                                        if (lockedTargetId === person.id) {
                                            setLockedTargetId(null);
                                            showToast('🔓 Alvo Destravado (Modo Automático)', 'info');
                                        } else {
                                            setLockedTargetId(person.id);
                                            showToast(`🔒 Alvo ${person.id} Travado!`, 'success');
                                        }
                                    }}
                                    style={{
                                        position: 'absolute',
                                        left: `${person.bbox.x * 100}%`,
                                        top: `${person.bbox.y * 100}%`,
                                        width: `${person.bbox.width * 100}%`,
                                        height: `${person.bbox.height * 100}%`,
                                        border: `2px solid ${strokeColor}`,
                                        background: bgColor,
                                        borderRadius: '6px',
                                        cursor: 'pointer',
                                        pointerEvents: 'auto',
                                        zIndex: isTarget ? 6 : 4,
                                        boxShadow: isTarget ? `0 0 14px ${strokeColor}66` : 'none',
                                        transition: 'all 0.1s ease-out'
                                    }}
                                    title="Clique para travar / destravar este apresentador"
                                >
                                    {/* Corner Accents */}
                                    <div style={{ position: 'absolute', top: -2, left: -2, width: 6, height: 6, borderTop: `2px solid #fff`, borderLeft: `2px solid #fff` }} />
                                    <div style={{ position: 'absolute', top: -2, right: -2, width: 6, height: 6, borderTop: `2px solid #fff`, borderRight: `2px solid #fff` }} />
                                    <div style={{ position: 'absolute', bottom: -2, left: -2, width: 6, height: 6, borderBottom: `2px solid #fff`, borderLeft: `2px solid #fff` }} />
                                    <div style={{ position: 'absolute', bottom: -2, right: -2, width: 6, height: 6, borderBottom: `2px solid #fff`, borderRight: `2px solid #fff` }} />

                                    {/* Head / Chest Anchor Point Indicator */}
                                    {person.headPoint && (
                                        <div
                                            style={{
                                                position: 'absolute',
                                                left: `${((person.headPoint.x - person.bbox.x) / person.bbox.width) * 100}%`,
                                                top: `${((person.headPoint.y - person.bbox.y) / person.bbox.height) * 100}%`,
                                                transform: 'translate(-50%, -50%)',
                                                width: 8,
                                                height: 8,
                                                borderRadius: '50%',
                                                background: strokeColor,
                                                boxShadow: `0 0 8px ${strokeColor}`,
                                                pointerEvents: 'none'
                                            }}
                                        />
                                    )}

                                    {/* Status Badge */}
                                    <div
                                        style={{
                                            position: 'absolute',
                                            top: -20,
                                            left: '50%',
                                            transform: 'translateX(-50%)',
                                            background: strokeColor,
                                            color: '#000',
                                            padding: '1px 6px',
                                            borderRadius: '3px',
                                            fontSize: '9px',
                                            fontWeight: '900',
                                            whiteSpace: 'nowrap',
                                            boxShadow: '0 2px 6px rgba(0,0,0,0.7)',
                                            display: 'flex',
                                            alignItems: 'center',
                                            gap: '3px'
                                        }}
                                    >
                                        {isLocked ? <UserCheck size={10} strokeWidth={3} /> : <User size={10} strokeWidth={3} />}
                                        {isTarget ? (isLocked ? `ALVO [TRAVADO #${person.id}]` : `ALVO ATIVO #${person.id}`) : `PESSOA #${person.id}`}
                                    </div>
                                </div>
                            );
                        })}
                    </>
                )}

                {/* Helper Hint Badge when holding CTRL and idle */}
                {isCtrlKeyHeld && !roiBox && !isDrawingRoi && (
                    <div style={{
                        position: 'absolute',
                        top: 40,
                        left: '50%',
                        transform: 'translateX(-50%)',
                        background: 'rgba(0, 229, 255, 0.9)',
                        color: '#000',
                        padding: '4px 12px',
                        borderRadius: '20px',
                        fontSize: '11px',
                        fontWeight: '900',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '6px',
                        boxShadow: '0 0 15px rgba(0, 229, 255, 0.8), 0 2px 8px rgba(0,0,0,0.8)',
                        pointerEvents: 'none',
                        animation: 'pulse 1.5s infinite'
                    }}>
                        <Target size={13} strokeWidth={3} />
                        <span>🎯 CTRL ATIVO: ARRASTE NO VÍDEO PARA ENQUADRAR</span>
                    </div>
                )}

                {/* Active Selection Box */}
                {roiBox && (
                    <div style={{
                        position: 'absolute',
                        left: roiBox.x,
                        top: roiBox.y,
                        width: roiBox.width,
                        height: roiBox.height,
                        border: framingFlash ? '2px solid #4caf50' : '2px solid #00e5ff',
                        boxShadow: framingFlash
                            ? '0 0 20px rgba(76, 175, 80, 0.9), inset 0 0 15px rgba(76, 175, 80, 0.3)'
                            : '0 0 15px rgba(0, 229, 255, 0.7), inset 0 0 10px rgba(0, 229, 255, 0.2)',
                        background: 'rgba(0, 229, 255, 0.1)',
                        borderRadius: '4px',
                        pointerEvents: 'none',
                        transition: 'border-color 0.2s ease, box-shadow 0.2s ease'
                    }}>
                        {/* Rule of Thirds Guides */}
                        <div style={{ position: 'absolute', top: '33.33%', left: 0, right: 0, height: '1px', background: 'rgba(255,255,255,0.25)', borderTop: '1px dashed rgba(0,229,255,0.4)' }} />
                        <div style={{ position: 'absolute', top: '66.66%', left: 0, right: 0, height: '1px', background: 'rgba(255,255,255,0.25)', borderTop: '1px dashed rgba(0,229,255,0.4)' }} />
                        <div style={{ position: 'absolute', left: '33.33%', top: 0, bottom: 0, width: '1px', background: 'rgba(255,255,255,0.25)', borderLeft: '1px dashed rgba(0,229,255,0.4)' }} />
                        <div style={{ position: 'absolute', left: '66.66%', top: 0, bottom: 0, width: '1px', background: 'rgba(255,255,255,0.25)', borderLeft: '1px dashed rgba(0,229,255,0.4)' }} />

                        {/* Center Crosshair */}
                        <div style={{
                            position: 'absolute',
                            top: '50%',
                            left: '50%',
                            transform: 'translate(-50%, -50%)',
                            color: '#00e5ff',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            filter: 'drop-shadow(0 0 4px rgba(0,0,0,0.9))'
                        }}>
                            <Crosshair size={18} strokeWidth={2.5} />
                        </div>

                        {/* Corner Markers */}
                        <div style={{ position: 'absolute', top: -3, left: -3, width: 8, height: 8, borderTop: '2px solid #fff', borderLeft: '2px solid #fff' }} />
                        <div style={{ position: 'absolute', top: -3, right: -3, width: 8, height: 8, borderTop: '2px solid #fff', borderRight: '2px solid #fff' }} />
                        <div style={{ position: 'absolute', bottom: -3, left: -3, width: 8, height: 8, borderBottom: '2px solid #fff', borderLeft: '2px solid #fff' }} />
                        <div style={{ position: 'absolute', bottom: -3, right: -3, width: 8, height: 8, borderBottom: '2px solid #fff', borderRight: '2px solid #fff' }} />

                        {/* Floating HUD Info Pill */}
                        {framingCalc && (
                            <div style={{
                                position: 'absolute',
                                bottom: roiBox.height > 50 ? '6px' : '-26px',
                                left: '50%',
                                transform: 'translateX(-50%)',
                                background: 'rgba(10, 15, 25, 0.9)',
                                color: '#fff',
                                padding: '2px 8px',
                                borderRadius: '4px',
                                fontSize: '9px',
                                fontWeight: 'bold',
                                display: 'flex',
                                alignItems: 'center',
                                gap: '6px',
                                whiteSpace: 'nowrap',
                                border: '1px solid rgba(0, 229, 255, 0.5)',
                                backdropFilter: 'blur(4px)',
                                boxShadow: '0 2px 6px rgba(0,0,0,0.6)'
                            }}>
                                <span style={{ background: '#00e5ff', color: '#000', padding: '1px 4px', borderRadius: '2px', fontSize: '8px', fontWeight: '900' }}>16:9</span>
                                <span style={{ color: framingCalc.isMaxZoomClamped ? '#ff9800' : '#00e5ff' }}>
                                    🔍 {framingCalc.targetMagnification.toFixed(1)}x{framingCalc.isMaxZoomClamped ? ' (Máx)' : ''}
                                </span>
                                <span style={{ color: '#aaa' }}>|</span>
                                <span style={{ color: '#ffca28' }}>P: {framingCalc.deltaPanDeg >= 0 ? `+${framingCalc.deltaPanDeg.toFixed(1)}` : framingCalc.deltaPanDeg.toFixed(1)}°</span>
                                <span style={{ color: '#ffca28' }}>T: {framingCalc.deltaTiltDeg >= 0 ? `+${framingCalc.deltaTiltDeg.toFixed(1)}` : framingCalc.deltaTiltDeg.toFixed(1)}°</span>
                                <span style={{ color: '#aaa' }}>|</span>
                                <span style={{ color: '#64b5f6' }} title={`Velocidade Sincronizada: Pan=${framingCalc.panSpeed}, Tilt=${framingCalc.tiltSpeed}${framingCalc.zoomDelayMs > 0 ? `, Zoom Delay=${framingCalc.zoomDelayMs}ms` : ''}`}>
                                    🏃 P:{framingCalc.panSpeed} T:{framingCalc.tiltSpeed}
                                </span>
                            </div>
                        )}
                    </div>
                )}

                {/* Confirmation Floating Pill if mode is 'confirm' */}
                {roiMode === 'confirm' && roiBox && framingCalc && !isDrawingRoi && (
                    <div
                        className="no-roi-drag"
                        style={{
                            position: 'absolute',
                            top: Math.max(35, roiBox.y - 36),
                            left: Math.max(10, Math.min(roiBox.x + roiBox.width / 2, (previewContainerRef.current?.clientWidth || 300) - 90)),
                            transform: 'translateX(-50%)',
                            zIndex: 10,
                            display: 'flex',
                            gap: '4px',
                            pointerEvents: 'auto'
                        }}
                    >
                        <button
                            onClick={(e) => {
                                e.stopPropagation();
                                executeFramingMove(framingCalc);
                            }}
                            disabled={isFramingExecuting}
                            style={{
                                background: isFramingExecuting ? '#ff9800' : '#4caf50',
                                color: '#fff',
                                border: '1px solid rgba(255,255,255,0.4)',
                                borderRadius: '4px',
                                padding: '4px 10px',
                                fontSize: '11px',
                                fontWeight: 'bold',
                                display: 'flex',
                                alignItems: 'center',
                                gap: '4px',
                                cursor: 'pointer',
                                boxShadow: '0 2px 10px rgba(0,0,0,0.8), 0 0 10px rgba(76,175,80,0.5)',
                                transition: 'all 0.15s ease',
                                animation: isFramingExecuting ? 'none' : 'pulse 1s infinite'
                            }}
                            title="Executar Enquadramento PTZ"
                        >
                            <Check size={13} strokeWidth={3} />
                            {isFramingExecuting ? 'ENQUADRANDO...' : 'ENQUADRAR'}
                        </button>
                        <button
                            onClick={(e) => {
                                e.stopPropagation();
                                setRoiBox(null);
                                setFramingCalc(null);
                            }}
                            style={{
                                background: '#d32f2f',
                                color: '#fff',
                                border: '1px solid rgba(255,255,255,0.3)',
                                borderRadius: '4px',
                                padding: '4px 6px',
                                fontSize: '11px',
                                cursor: 'pointer',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                boxShadow: '0 2px 6px rgba(0,0,0,0.6)'
                            }}
                            title="Cancelar Seleção"
                        >
                            <X size={13} strokeWidth={2.5} />
                        </button>
                    </div>
                )}
            </div>

            {/* Top Bar */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '4px 8px', background: `rgba(10,10,10,${Math.min(0.75, (btnOpacity / 100) * 0.8 + 0.2)})`, backdropFilter: btnOpacity > 0 ? 'blur(4px)' : 'none', zIndex: 50, borderBottom: '1px solid rgba(255,255,255,0.1)', position: 'relative' }}>
                <div style={{ fontSize: '10px', display: 'flex', alignItems: 'center', gap: '4px', color: connected ? '#4caf50' : '#f44336', fontWeight: 'bold' }}>
                    <Activity size={11} /> {connected ? 'ONLINE' : 'OFFLINE'}
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>

                    {/* Auto-Tracking Button & Status Indicator */}
                    <button
                        onClick={toggleAutoTracking}
                        disabled={trackingStatus === 'loading'}
                        style={{
                            background: isTrackingActive
                                ? (trackingStatus === 'paused' ? '#ff9800' : '#00e676')
                                : (trackingStatus === 'loading' ? '#ff9800' : '#2a2a2a'),
                            color: isTrackingActive ? '#000' : '#fff',
                            border: isTrackingActive ? '1px solid #fff' : '1px solid rgba(255,255,255,0.25)',
                            fontSize: '9px',
                            padding: '2px 8px',
                            borderRadius: '3px',
                            cursor: 'pointer',
                            fontWeight: '900',
                            display: 'flex',
                            alignItems: 'center',
                            gap: '4px',
                            boxShadow: isTrackingActive ? (trackingStatus === 'paused' ? '0 0 10px rgba(255,152,0,0.8)' : '0 0 12px rgba(0,230,118,0.9)') : 'none',
                            transition: 'all 0.2s ease',
                            animation: (isTrackingActive && trackingStatus === 'tracking') ? 'pulse 1.2s infinite' : 'none'
                        }}
                        title={isTrackingActive ? "Desativar Auto-Tracking de Apresentador" : "Ativar Rastreamento Inteligente de Pessoas (IA Browser/CPU)"}
                    >
                        {isTrackingActive ? (
                            trackingStatus === 'paused' ? (
                                <><ShieldAlert size={11} strokeWidth={3} /> PAUSADO</>
                            ) : (
                                <><Sparkles size={11} strokeWidth={3} /> TRACK: ON</>
                            )
                        ) : (
                            <><Target size={11} /> AUTO-TRACK</>
                        )}
                    </button>

                    <button
                        onClick={() => {
                            sendPtz('zoom-direct', { zoom: 0 });
                            setLiveZoomVisca(0);
                        }}
                        style={{
                            background: '#2196f3',
                            color: '#fff',
                            border: '1px solid rgba(255,255,255,0.3)',
                            fontSize: '9px',
                            padding: '2px 6px',
                            borderRadius: '3px',
                            cursor: 'pointer',
                            fontWeight: 'bold',
                            display: 'flex',
                            alignItems: 'center',
                            gap: '3px',
                            transition: 'all 0.15s ease'
                        }}
                        title="Abrir todo o zoom da câmera (1x Wide)"
                    >
                        <Maximize2 size={11} /> 1x WIDE
                    </button>

                    <div
                        style={{
                            fontSize: '9px',
                            color: isAltKeyHeld ? '#ffca28' : '#90caf9',
                            display: 'flex',
                            alignItems: 'center',
                            gap: '3px',
                            padding: '2px 6px',
                            borderRadius: '3px',
                            background: isAltKeyHeld ? 'rgba(255, 152, 0, 0.25)' : 'rgba(33, 150, 243, 0.15)',
                            border: isAltKeyHeld ? '1px solid rgba(255, 152, 0, 0.6)' : '1px solid rgba(33, 150, 243, 0.3)',
                            fontWeight: 'bold',
                            cursor: 'help',
                            transition: 'all 0.2s ease'
                        }}
                        title="⌨️ Atalhos Teclado Numérico (Numpad):&#10;• 8/2/4/6: Manche Cima/Baixo/Esq/Dir&#10;• 7/9/1/3: Manche Diagonais&#10;• 5: Centralizar Câmera (Home)&#10;• + / -: Zoom In / Zoom Out&#10;• ALT: Super-Velocidade Turbo (Segure Alt para acelerar a Max 24)&#10;• Ctrl + 1..9: Chamar Posição (Preset)&#10;• Shift + 1..9: Salvar Posição (Preset)"
                    >
                        {isAltKeyHeld ? '⚡ TURBO' : '⌨️ NUMPAD'}
                    </div>

                    <AnimatedEye open={showIcons} onClick={() => setShowIcons(!showIcons)} />
                    <button onClick={handleReset} style={{ background: '#d32f2f', border: 'none', color: '#fff', fontSize: '9px', padding: '2px 6px', borderRadius: '3px', cursor: 'pointer', opacity: 0.9, fontWeight: 'bold' }} title="Fix frozen connection">RESET VISCA</button>
                </div>
            </div>

            {/* Tabs */}
            <div style={{ display: 'flex', borderBottom: '1px solid rgba(255,255,255,0.1)', background: `rgba(20,20,20,${Math.min(0.85, (btnOpacity / 100) * 0.9 + 0.1)})`, backdropFilter: btnOpacity > 0 ? 'blur(4px)' : 'none', zIndex: 45, position: 'relative' }}>
                <TabButton active={activeTab === 'move'} onClick={() => setActiveTab('move')} icon={<Crosshair size={16} />} label="PTZ" />
                <TabButton active={activeTab === 'image'} onClick={() => setActiveTab('image')} icon={<Aperture size={16} />} label="IMG" />
                <TabButton active={activeTab === 'settings'} onClick={() => setActiveTab('settings')} icon={<Settings size={16} />} label="CFG" />
            </div>

            {/* === MOVE TAB === */}
            {activeTab === 'move' && (
                <div style={{ flex: 1, display: 'flex', flexDirection: 'column', padding: '5px', zIndex: 40, gap: '5px', overflowY: 'auto', position: 'relative' }}>
                    {/* Controls Container with smooth show/hide transitions for line icons */}
                    <div style={{
                        flex: 1, display: 'flex', flexDirection: 'column', gap: '5px',
                        opacity: showIcons ? 1 : 0,
                        pointerEvents: showIcons ? 'auto' : 'none',
                        transform: showIcons ? 'scale(1)' : 'scale(0.97)',
                        transition: 'opacity 0.25s ease, transform 0.25s ease'
                    }}>
                        <div style={{ flex: 1, display: 'flex', minHeight: '110px' }}>
                            <div style={{ flex: 2, display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gridTemplateRows: '1fr 1fr 1fr', gap: '4px' }}>
                                <div />
                                <button
                                    style={ptzStyle('up')}
                                    onPointerDown={() => handleMoveDown('up')}
                                    onPointerUp={handleMoveUp}
                                    onPointerLeave={handleMoveUp}
                                    onPointerCancel={handleMoveUp}
                                    title="Mover Câmera para Cima"
                                >
                                    <ChevronUp size={22} strokeWidth={2.5} />
                                </button>
                                <div />
                                <button
                                    style={ptzStyle('left')}
                                    onPointerDown={() => handleMoveDown('left')}
                                    onPointerUp={handleMoveUp}
                                    onPointerLeave={handleMoveUp}
                                    onPointerCancel={handleMoveUp}
                                    title="Mover Câmera para Esquerda"
                                >
                                    <ChevronLeft size={22} strokeWidth={2.5} />
                                </button>
                                {menuMode ? (
                                    <button style={ptzStyle('enter', { background: `rgba(21, 101, 192, ${Math.max(0.8, btnOpacity / 100)})` })} onClick={() => handleMenu('enter')}><span style={{ fontWeight: 'bold' }}>OK</span></button>
                                ) : (
                                    <div
                                        ref={mancheContainerRef}
                                        onPointerDown={handleManchePointerDown}
                                        onPointerMove={handleManchePointerMove}
                                        onPointerUp={handleManchePointerUp}
                                        onPointerCancel={handleManchePointerUp}
                                        onDoubleClick={handleHome}
                                        style={{
                                            ...ptzStyle('manche', {
                                                background: isDraggingManche
                                                    ? `rgba(33, 150, 243, ${Math.max(0.25, btnOpacity / 100)})`
                                                    : (btnOpacity > 0 ? `rgba(255, 255, 255, ${Math.min(0.08, (btnOpacity / 100) * 0.1)})` : 'transparent'),
                                                border: isDraggingManche
                                                    ? '1px solid rgba(100, 181, 246, 0.9)'
                                                    : (btnOpacity > 0 ? `1px dashed rgba(255, 255, 255, ${Math.max(0.18, (btnOpacity / 100) * 0.35)})` : '1px dashed rgba(255,255,255,0.2)'),
                                                borderRadius: '50%',
                                                position: 'relative',
                                                touchAction: 'none',
                                                userSelect: 'none',
                                                cursor: isDraggingManche ? 'grabbing' : 'grab',
                                                overflow: 'visible',
                                                boxShadow: isDraggingManche
                                                    ? '0 0 15px rgba(33, 150, 243, 0.5), inset 0 0 10px rgba(33, 150, 243, 0.2)'
                                                    : (btnOpacity > 0 ? `0 2px 5px rgba(0,0,0,${(btnOpacity / 100) * 0.3})` : 'none')
                                            }),
                                        }}
                                        title="Manche PTZ: Clique e arraste em 360° ou use teclado numérico (8,2,4,6,7,9,1,3). Duplo clique ou tecla 5 para Centralizar."
                                    >
                                        {/* Subtle Center Guide Dot / Home Indicator */}
                                        <div style={{
                                            position: 'absolute',
                                            width: activeBtn === 'home' ? '12px' : '6px',
                                            height: activeBtn === 'home' ? '12px' : '6px',
                                            borderRadius: '50%',
                                            background: activeBtn === 'home' ? '#00e5ff' : (isDraggingManche ? 'rgba(100,181,246,0.6)' : 'rgba(255,255,255,0.3)'),
                                            boxShadow: activeBtn === 'home' ? '0 0 12px #00e5ff, 0 0 20px #00e5ff' : 'none',
                                            transition: 'all 0.2s ease',
                                            pointerEvents: 'none'
                                        }} />

                                        {/* Draggable Manche Puck */}
                                        <div style={{
                                            transform: `translate3d(${manchePos.x}px, ${manchePos.y}px, 0)`,
                                            transition: isDraggingManche
                                                ? 'none'
                                                : `transform ${Math.max(0.15, Math.min(1.0, (brakeMs / 1000) * 0.65 + 0.15))}s cubic-bezier(0.175, 0.885, 0.32, 1.275)`,
                                            display: 'flex',
                                            alignItems: 'center',
                                            justifyContent: 'center',
                                            width: '32px',
                                            height: '32px',
                                            borderRadius: '50%',
                                            background: isDraggingManche
                                                ? '#2196f3'
                                                : (btnOpacity > 0 ? `rgba(45,45,45,${Math.max(0.85, btnOpacity / 100)})` : 'rgba(30,30,30,0.9)'),
                                            border: isDraggingManche ? '2px solid #ffffff' : '1px solid rgba(255,255,255,0.4)',
                                            boxShadow: isDraggingManche
                                                ? '0 0 14px rgba(33, 150, 243, 0.9), 0 2px 6px rgba(0,0,0,0.8)'
                                                : '0 2px 6px rgba(0,0,0,0.6)',
                                            color: '#ffffff',
                                            filter: 'drop-shadow(0 1px 2px rgba(0,0,0,0.85))',
                                            pointerEvents: 'none'
                                        }}>
                                            <Crosshair size={18} strokeWidth={isDraggingManche ? 2.8 : 2.2} />
                                        </div>
                                    </div>
                                )}
                                <button
                                    style={ptzStyle('right')}
                                    onPointerDown={() => handleMoveDown('right')}
                                    onPointerUp={handleMoveUp}
                                    onPointerLeave={handleMoveUp}
                                    onPointerCancel={handleMoveUp}
                                    title="Mover Câmera para Direita"
                                >
                                    <ChevronRight size={22} strokeWidth={2.5} />
                                </button>
                                <div />
                                <button
                                    style={ptzStyle('down')}
                                    onPointerDown={() => handleMoveDown('down')}
                                    onPointerUp={handleMoveUp}
                                    onPointerLeave={handleMoveUp}
                                    onPointerCancel={handleMoveUp}
                                    title="Mover Câmera para Baixo"
                                >
                                    <ChevronDown size={22} strokeWidth={2.5} />
                                </button>
                                <div />
                            </div>
                            <div style={{ flex: 1, display: 'flex', flexDirection: 'column', padding: '0 4px', gap: '4px' }}>
                                <button
                                    style={{ ...ptzStyle('zoom-in'), flex: 1 }}
                                    onPointerDown={() => handleZoomDown('in')}
                                    onPointerUp={handleZoomUp}
                                    onPointerLeave={handleZoomUp}
                                    onPointerCancel={handleZoomUp}
                                    title="Zoom In (Aproximar)"
                                >
                                    <ZoomIn size={16} strokeWidth={2.5} /> In
                                </button>
                                <button
                                    style={{ ...ptzStyle('zoom-out'), flex: 1 }}
                                    onPointerDown={() => handleZoomDown('out')}
                                    onPointerUp={handleZoomUp}
                                    onPointerLeave={handleZoomUp}
                                    onPointerCancel={handleZoomUp}
                                    title="Zoom Out (Afastar)"
                                >
                                    <ZoomOut size={16} strokeWidth={2.5} /> Out
                                </button>
                            </div>
                        </div>

                        {/* Dynamics: Speed & Brake (Freio / Desaceleração) */}
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '4px' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '4px', padding: '3px 6px', background: btnOpacity > 0 ? `rgba(0,0,0,${Math.min(0.6, (btnOpacity / 100) * 0.7)})` : 'transparent', borderRadius: '4px', backdropFilter: btnOpacity > 0 ? 'blur(3px)' : 'none' }}>
                                <span style={{ fontSize: '9px', color: isAltKeyHeld ? '#ff9100' : '#ccc', width: '34px', fontWeight: 'bold', filter: 'drop-shadow(0 1px 2px rgba(0,0,0,0.8))' }}>
                                    {isAltKeyHeld ? '⚡ 24' : `🏃 ${speed}`}
                                </span>
                                <input type="range" min="1" max="24" step="1" title={`Velocidade Movimento: ${speed}`} value={speed} onChange={e => setSpeed(parseInt(e.target.value))} style={{ flex: 1, height: '3px', accentColor: isAltKeyHeld ? '#ff9100' : '#2196f3', cursor: 'pointer' }} />
                            </div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '4px', padding: '3px 6px', background: btnOpacity > 0 ? `rgba(0,0,0,${Math.min(0.6, (btnOpacity / 100) * 0.7)})` : 'transparent', borderRadius: '4px', backdropFilter: btnOpacity > 0 ? 'blur(3px)' : 'none' }}>
                                <Disc size={10} style={{ color: '#00e5ff', filter: 'drop-shadow(0 1px 2px rgba(0,0,0,0.8))' }} />
                                <span style={{ fontSize: '9px', color: '#00e5ff', width: '30px', fontWeight: 'bold', filter: 'drop-shadow(0 1px 2px rgba(0,0,0,0.8))' }}>{(brakeMs / 1000).toFixed(1)}s</span>
                                <input type="range" min="0" max="3000" step="100" title={`Freio / Desaceleração: ${(brakeMs / 1000).toFixed(1)}s (0s = parada seca, 3s = ultra suave)`} value={brakeMs} onChange={e => setBrakeMs(parseInt(e.target.value))} style={{ flex: 1, height: '3px', accentColor: '#00e5ff', cursor: 'pointer' }} />
                            </div>
                        </div>

                        {/* Presets Speed & Button Opacity */}
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '4px' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '4px', padding: '3px 6px', background: btnOpacity > 0 ? `rgba(0,0,0,${Math.min(0.6, (btnOpacity / 100) * 0.7)})` : 'transparent', borderRadius: '4px', backdropFilter: btnOpacity > 0 ? 'blur(3px)' : 'none' }}>
                                <Clock size={10} style={{ color: '#ff9800', filter: 'drop-shadow(0 1px 2px rgba(0,0,0,0.8))' }} />
                                <span style={{ fontSize: '9px', color: '#ff9800', width: '20px', fontWeight: 'bold', filter: 'drop-shadow(0 1px 2px rgba(0,0,0,0.8))' }}>{presetSpeed}</span>
                                <input type="range" min="1" max="24" step="1" title={`Velocidade Preset: ${presetSpeed}`} value={presetSpeed} onChange={e => setPresetSpeed(parseInt(e.target.value))} style={{ flex: 1, height: '3px', accentColor: '#ff9800', cursor: 'pointer' }} />
                            </div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '4px', padding: '3px 6px', background: btnOpacity > 0 ? `rgba(0,0,0,${Math.min(0.6, (btnOpacity / 100) * 0.7)})` : 'transparent', borderRadius: '4px', backdropFilter: btnOpacity > 0 ? 'blur(3px)' : 'none' }}>
                                <Layers size={10} style={{ color: '#64b5f6', filter: 'drop-shadow(0 1px 2px rgba(0,0,0,0.8))' }} />
                                <span style={{ fontSize: '9px', color: '#64b5f6', width: '30px', fontWeight: 'bold', filter: 'drop-shadow(0 1px 2px rgba(0,0,0,0.8))' }}>{btnOpacity}%</span>
                                <input type="range" min="0" max="100" step="5" title={`Opacidade dos Botões: ${btnOpacity}% (0% = apenas ícones)`} value={btnOpacity} onChange={e => setBtnOpacity(parseInt(e.target.value))} style={{ flex: 1, height: '3px', accentColor: '#64b5f6', cursor: 'pointer' }} />
                            </div>
                        </div>

                        {/* Preview Quick Adjustments */}
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '4px' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '4px', padding: '3px 6px', background: btnOpacity > 0 ? `rgba(0,0,0,${Math.min(0.6, (btnOpacity / 100) * 0.7)})` : 'transparent', borderRadius: '4px', backdropFilter: btnOpacity > 0 ? 'blur(3px)' : 'none' }}>
                                <Sun size={10} style={{ color: '#ffca28', filter: 'drop-shadow(0 1px 2px rgba(0,0,0,0.8))' }} />
                                <span style={{ fontSize: '9px', color: '#ffca28', width: '30px', fontWeight: 'bold', filter: 'drop-shadow(0 1px 2px rgba(0,0,0,0.8))' }}>{previewBrightness}%</span>
                                <input type="range" min="30" max="200" step="5" title={`Claridade do Preview: ${previewBrightness}%`} value={previewBrightness} onChange={e => setPreviewBrightness(parseInt(e.target.value))} style={{ flex: 1, height: '3px', accentColor: '#ffca28', cursor: 'pointer' }} />
                            </div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '4px', padding: '3px 6px', background: btnOpacity > 0 ? `rgba(0,0,0,${Math.min(0.6, (btnOpacity / 100) * 0.7)})` : 'transparent', borderRadius: '4px', backdropFilter: btnOpacity > 0 ? 'blur(3px)' : 'none' }}>
                                <Eye size={10} style={{ color: '#4caf50', filter: 'drop-shadow(0 1px 2px rgba(0,0,0,0.8))' }} />
                                <span style={{ fontSize: '9px', color: '#4caf50', width: '30px', fontWeight: 'bold', filter: 'drop-shadow(0 1px 2px rgba(0,0,0,0.8))' }}>{previewOpacity}%</span>
                                <input type="range" min="10" max="100" step="5" title={`Opacidade do Vídeo: ${previewOpacity}%`} value={previewOpacity} onChange={e => setPreviewOpacity(parseInt(e.target.value))} style={{ flex: 1, height: '3px', accentColor: '#4caf50', cursor: 'pointer' }} />
                            </div>
                        </div>

                        {/* Presets Row */}
                        <div style={{ display: 'flex', gap: '4px', alignItems: 'center', background: btnOpacity > 0 ? `rgba(0,0,0,${Math.min(0.6, (btnOpacity / 100) * 0.7)})` : 'transparent', padding: '4px 6px', borderRadius: '4px', backdropFilter: btnOpacity > 0 ? 'blur(3px)' : 'none' }}>
                            <button
                                onClick={() => setSaveMode(!saveMode)}
                                style={{
                                    background: saveMode ? '#e53935' : (btnOpacity > 0 ? `rgba(60, 60, 60, ${btnOpacity / 100})` : 'transparent'),
                                    color: '#ffffff',
                                    border: btnOpacity > 0 ? `1px solid rgba(255, 255, 255, ${(btnOpacity / 100) * 0.25 + 0.12})` : '1px solid transparent',
                                    padding: '6px',
                                    borderRadius: '4px',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    backdropFilter: btnOpacity > 0 ? 'blur(3px)' : 'none',
                                    filter: 'drop-shadow(0 1px 2px rgba(0, 0, 0, 0.85))',
                                    transition: 'all 0.2s ease',
                                    boxShadow: saveMode ? '0 0 10px rgba(229,57,53,0.6)' : 'none',
                                    animation: saveMode ? 'pulse 1s infinite' : 'none',
                                    cursor: 'pointer'
                                }}
                                title={saveMode ? "SALVAR Ativo! (Ou use Shift+1..9)" : "Salvar Posição (Ou use Shift+1..9)"}
                            >
                                <Save size={14} strokeWidth={2.5} />
                            </button>
                            <div style={{ flex: 1, display: 'grid', gridTemplateColumns: 'repeat(8, 1fr)', gap: '3px' }}>
                                {[1, 2, 3, 4, 5, 6, 7, 8].map(i => (
                                    <PresetBtn
                                        key={i}
                                        num={i}
                                        saveMode={saveMode}
                                        opacity={btnOpacity}
                                        isHotActive={activePresetPill?.id === i}
                                        hotMode={activePresetPill?.id === i ? activePresetPill.mode : null}
                                        onClick={() => handlePreset(i)}
                                    />
                                ))}
                            </div>
                        </div>
                    </div>

                    {/* Subtle Overlay Hint when icons are hidden */}
                    {!showIcons && (
                        <div
                            onClick={() => setShowIcons(true)}
                            style={{
                                position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center',
                                cursor: 'pointer', zIndex: 2
                            }}
                            title="Clique para reexibir os Line Icons"
                        >
                            <div style={{
                                background: 'rgba(0,0,0,0.6)', padding: '6px 12px', borderRadius: '20px',
                                display: 'flex', alignItems: 'center', gap: '6px', color: '#64b5f6', fontSize: '11px',
                                backdropFilter: 'blur(4px)', border: '1px solid rgba(100, 181, 246, 0.3)',
                                filter: 'drop-shadow(0 2px 8px rgba(0,0,0,0.5))'
                            }}>
                                <Eye size={14} /> <span>Clique para exibir ícones</span>
                            </div>
                        </div>
                    )}
                </div>
            )}

            {/* === IMAGE TAB === */}
            {activeTab === 'image' && (
                <div style={{ flex: 1, display: 'flex', flexDirection: 'column', padding: '10px', gap: '15px', overflowY: 'auto', zIndex: 1, background: 'rgba(5,5,5,0.95)' }}>
                    <ControlGroup label="FOCO" icon={<Eye size={12} />}>
                        <div className="ccu-row">
                            <OptionBtn label="Auto" onClick={() => handleFocus('auto')} tooltip="Foco Automático" />
                            <OptionBtn label="Manual" onClick={() => handleFocus('manual')} tooltip="Controle Manual" />
                            <OptionBtn label="Push" onClick={() => handleFocus('onePush')} tooltip="Focar uma vez" />
                        </div>
                        <div className="ccu-row">
                            <DriveBtn label="◀ NEAR" onDown={() => handleFocus('', 'near')} onUp={() => handleFocus('', 'stop')} color="#1565c0" />
                            <DriveBtn label="FAR ▶" onDown={() => handleFocus('', 'far')} onUp={() => handleFocus('', 'stop')} color="#1565c0" />
                        </div>
                    </ControlGroup>
                    <ControlGroup label="EXPOSIÇÃO" icon={<Sun size={12} />}>
                        <div className="ccu-row">
                            <OptionBtn label="Auto" onClick={() => handleExposure('auto')} tooltip="Auto" />
                            <OptionBtn label="Manual" onClick={() => handleExposure('manual')} tooltip="Manual" />
                            <OptionBtn label="Shutter" onClick={() => handleExposure('shutter')} tooltip="Prioridade Shutter" />
                        </div>
                        <div style={{ display: 'flex', gap: '8px', marginTop: '5px' }}>
                            <StepControl label="IRIS" onUp={() => handleExposure('', 'irisUp')} onDown={() => handleExposure('', 'irisDown')} />
                            <StepControl label="GAIN" onUp={() => handleExposure('', 'gainUp')} onDown={() => handleExposure('', 'gainDown')} />
                        </div>
                    </ControlGroup>
                    <ControlGroup label="WHITE BALANCE" icon={<Aperture size={12} />}>
                        <div className="ccu-row">
                            <OptionBtn label="Auto" onClick={() => handleWB('auto')} />
                            <OptionBtn label="Indoor 💡" onClick={() => handleWB('indoor')} />
                            <OptionBtn label="Outdoor ☀️" onClick={() => handleWB('outdoor')} />
                        </div>
                        <div className="ccu-row" style={{ marginTop: '5px' }}>
                            <OptionBtn label="Set Manual" onClick={() => handleWB('onePush')} />
                            <OptionBtn label="⚡ TRIGGER WB" onClick={() => handleWB('', 'trigger')} />
                        </div>
                    </ControlGroup>
                </div>
            )}

            {/* === SETTINGS TAB === */}
            {activeTab === 'settings' && (
                <div style={{ flex: 1, padding: '10px', zIndex: 1, background: 'rgba(5,5,5,0.95)', display: 'flex', flexDirection: 'column', gap: '15px', overflowY: 'auto' }}>
                    <ControlGroup label="OPACIDADE DOS BOTÕES (TRANSPARÊNCIA E DESFOQUE)" icon={<Layers size={12} />}>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '11px' }}>
                                <span style={{ color: '#bbb' }}>Opacidade de fundo dos botões:</span>
                                <span style={{ color: '#64b5f6', fontWeight: 'bold' }}>{btnOpacity}%</span>
                            </div>
                            <input
                                type="range"
                                min="0"
                                max="100"
                                step="5"
                                value={btnOpacity}
                                onChange={e => setBtnOpacity(parseInt(e.target.value))}
                                style={{ width: '100%', height: '5px', accentColor: '#2196f3', cursor: 'pointer' }}
                            />
                            <div className="ccu-row" style={{ marginTop: '2px' }}>
                                <OptionBtn label="0% (Apenas Ícones)" onClick={() => setBtnOpacity(0)} tooltip="Fundo e desfoque a zero" />
                                <OptionBtn label="25%" onClick={() => setBtnOpacity(25)} tooltip="Muito Transparente" />
                                <OptionBtn label="50% (Padrão)" onClick={() => setBtnOpacity(50)} tooltip="Padrão Recomendado" />
                                <OptionBtn label="75%" onClick={() => setBtnOpacity(75)} tooltip="Semi-opaco" />
                                <OptionBtn label="100%" onClick={() => setBtnOpacity(100)} tooltip="Totalmente Opaco" />
                            </div>
                            <span style={{ fontSize: '9px', color: '#888', fontStyle: 'italic' }}>* Em 0%, fundos, bordas e desfoques chegam a zero, mantendo apenas os line icons 100% visíveis sobre o vídeo.</span>
                        </div>
                    </ControlGroup>

                    <ControlGroup label="FREIO & DESACELERAÇÃO DO MANCHE (SUAVIDADE AO SOLTAR)" icon={<Disc size={12} />}>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '11px' }}>
                                <span style={{ color: '#bbb' }}>Tempo de Freio (Rampa de Desaceleração):</span>
                                <span style={{ color: '#00e5ff', fontWeight: 'bold' }}>{(brakeMs / 1000).toFixed(1)}s ({brakeMs === 0 ? 'Parada Seca' : brakeMs >= 2000 ? 'Ultra Suave' : brakeMs >= 1000 ? 'Suave' : 'Rápido'})</span>
                            </div>
                            <input
                                type="range"
                                min="0"
                                max="3000"
                                step="100"
                                value={brakeMs}
                                onChange={e => setBrakeMs(parseInt(e.target.value))}
                                style={{ width: '100%', height: '5px', accentColor: '#00e5ff', cursor: 'pointer' }}
                            />
                            <div className="ccu-row" style={{ marginTop: '2px' }}>
                                <OptionBtn label="0s (Seco)" onClick={() => setBrakeMs(0)} tooltip="Parada instantânea sem freio" />
                                <OptionBtn label="0.4s (Rápido)" onClick={() => setBrakeMs(400)} tooltip="Desaceleração curta e ágil" />
                                <OptionBtn label="0.8s (Padrão)" onClick={() => setBrakeMs(800)} tooltip="Padrão equilibrado" />
                                <OptionBtn label="1.5s (Suave)" onClick={() => setBrakeMs(1500)} tooltip="Desaceleração suave para transmissões" />
                                <OptionBtn label="2.5s (Cinemático)" onClick={() => setBrakeMs(2500)} tooltip="Rampa ultra suave para movimentos fluidos de câmera" />
                            </div>
                            <span style={{ fontSize: '9px', color: '#888', fontStyle: 'italic' }}>
                                * Controla a rampa de desaceleração suave ao soltar o manche ou os botões. Em 0s, a câmera para no mesmo instante. Com valores maiores, a velocidade reduz progressivamente até o repouso total de forma cinematográfica.
                            </span>
                        </div>
                    </ControlGroup>

                    <ControlGroup label="VISIBILIDADE DOS LINE ICONS" icon={<Eye size={12} />}>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', background: '#222', padding: '8px', borderRadius: '4px' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                <AnimatedEye open={showIcons} onClick={() => setShowIcons(!showIcons)} />
                                <span style={{ fontSize: '11px', color: showIcons ? '#64b5f6' : '#bbb', fontWeight: 'bold' }}>
                                    {showIcons ? "Line Icons Ativos (Exibindo)" : "Line Icons Desligados (Ocultos)"}
                                </span>
                            </div>
                            <button
                                onClick={() => setShowIcons(!showIcons)}
                                style={{
                                    background: showIcons ? '#1565c0' : '#444',
                                    color: '#fff',
                                    border: 'none',
                                    borderRadius: '3px',
                                    padding: '4px 10px',
                                    fontSize: '10px',
                                    cursor: 'pointer',
                                    fontWeight: 'bold',
                                    transition: 'all 0.2s ease'
                                }}
                            >
                                {showIcons ? "DESLIGAR" : "LIGAR"}
                            </button>
                        </div>
                    </ControlGroup>

                    <ControlGroup label="CLARIDADE & AJUSTE DO PREVIEW DE VÍDEO" icon={<Sun size={12} />}>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
                                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '10px' }}>
                                    <span style={{ color: '#bbb' }}>☀️ Claridade / Brilho:</span>
                                    <span style={{ color: '#ffca28', fontWeight: 'bold' }}>{previewBrightness}%</span>
                                </div>
                                <input
                                    type="range"
                                    min="30"
                                    max="200"
                                    step="5"
                                    value={previewBrightness}
                                    onChange={e => setPreviewBrightness(parseInt(e.target.value))}
                                    style={{ width: '100%', height: '4px', accentColor: '#ffca28', cursor: 'pointer' }}
                                />
                            </div>

                            <div style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
                                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '10px' }}>
                                    <span style={{ color: '#bbb' }}>👁️ Opacidade do Vídeo:</span>
                                    <span style={{ color: '#4caf50', fontWeight: 'bold' }}>{previewOpacity}%</span>
                                </div>
                                <input
                                    type="range"
                                    min="10"
                                    max="100"
                                    step="5"
                                    value={previewOpacity}
                                    onChange={e => setPreviewOpacity(parseInt(e.target.value))}
                                    style={{ width: '100%', height: '4px', accentColor: '#4caf50', cursor: 'pointer' }}
                                />
                            </div>

                            <div style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
                                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '10px' }}>
                                    <span style={{ color: '#bbb' }}>◐ Contraste:</span>
                                    <span style={{ color: '#ab47bc', fontWeight: 'bold' }}>{previewContrast}%</span>
                                </div>
                                <input
                                    type="range"
                                    min="50"
                                    max="150"
                                    step="5"
                                    value={previewContrast}
                                    onChange={e => setPreviewContrast(parseInt(e.target.value))}
                                    style={{ width: '100%', height: '4px', accentColor: '#ab47bc', cursor: 'pointer' }}
                                />
                            </div>

                            <button
                                onClick={() => {
                                    setPreviewBrightness(100);
                                    setPreviewOpacity(100);
                                    setPreviewContrast(100);
                                }}
                                style={{
                                    padding: '6px',
                                    background: '#333',
                                    color: '#eee',
                                    border: '1px solid #555',
                                    borderRadius: '4px',
                                    fontSize: '10px',
                                    cursor: 'pointer',
                                    marginTop: '4px',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    gap: '6px'
                                }}
                            >
                                <RefreshCw size={11} /> Redefinir Preview para Padrão (100%)
                            </button>
                        </div>
                    </ControlGroup>

                    <ControlGroup label="CAMERA IP (VISCA / WS)" icon={<Crosshair size={12} />}>
                        <input type="text" placeholder="IP da Câmera (ex: 192.168.5.163)" value={cameraIp} onChange={e => setCameraIp(e.target.value)} style={{ padding: '8px', background: '#333', color: '#fff', border: '1px solid #555', borderRadius: '4px' }} />
                    </ControlGroup>

                    <ControlGroup label="🎯 AUTO-TRACKING DE PESSOAS & PALESTRANTE (IA)" icon={<UserCheck size={12} />}>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                            {/* Toggle Master */}
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', background: '#222', padding: '8px 10px', borderRadius: '4px' }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                    <div style={{
                                        width: 10,
                                        height: 10,
                                        borderRadius: '50%',
                                        background: isTrackingActive ? '#00e676' : '#666',
                                        boxShadow: isTrackingActive ? '0 0 8px #00e676' : 'none'
                                    }} />
                                    <span style={{ fontSize: '11px', fontWeight: 'bold', color: isTrackingActive ? '#00e676' : '#bbb' }}>
                                        {isTrackingActive ? `RASTREAMENTO ATIVO (${trackingStatus.toUpperCase()})` : 'RASTREAMENTO DESLIGADO'}
                                    </span>
                                </div>
                                <button
                                    onClick={toggleAutoTracking}
                                    style={{
                                        padding: '4px 12px',
                                        background: isTrackingActive ? '#d32f2f' : '#2e7d32',
                                        color: '#fff',
                                        border: 'none',
                                        borderRadius: '3px',
                                        fontSize: '10px',
                                        fontWeight: 'bold',
                                        cursor: 'pointer',
                                        transition: 'all 0.2s ease'
                                    }}
                                >
                                    {isTrackingActive ? 'DESLIGAR' : 'ATIVAR RASTREAMENTO'}
                                </button>
                            </div>

                            {/* Tracking Mode */}
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
                                <span style={{ fontSize: '10px', color: '#bbb' }}>🎥 Modo de Rastreamento PTZ:</span>
                                <div className="ccu-row">
                                    <OptionBtn
                                        label="↔️ Pan Horizontal (Seguro / Solo)"
                                        onClick={() => setTrackingConfig(c => ({ ...c, mode: 'pan_only' }))}
                                        tooltip="Segue o apresentador para esquerda/direita mantendo o tilt travado (Evita olhar pro teto ou chão)"
                                    />
                                    <OptionBtn
                                        label="🔄 Pan + Tilt Suave"
                                        onClick={() => setTrackingConfig(c => ({ ...c, mode: 'pan_tilt' }))}
                                        tooltip="Rastreamento bidirecional completo com tilt ultra-suave"
                                    />
                                </div>
                            </div>

                            {/* Anchor Point Mode */}
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
                                <span style={{ fontSize: '10px', color: '#bbb' }}>🎯 Ponto Âncora de Enquadramento:</span>
                                <div className="ccu-row">
                                    <OptionBtn
                                        label="👤 Peito/Tronco (Estável)"
                                        onClick={() => setTrackingConfig(c => ({ ...c, anchorMode: 'chest', headroomRatio: 0.42 }))}
                                        tooltip="Enquadra na altura do peito. Mantém corpo e cabeça estáveis sem olhar pro teto"
                                    />
                                    <OptionBtn
                                        label="👁️ Rosto/Olhos"
                                        onClick={() => setTrackingConfig(c => ({ ...c, anchorMode: 'head', headroomRatio: 0.28 }))}
                                        tooltip="Enquadra diretamente no nariz/olhos do apresentador"
                                    />
                                    <OptionBtn
                                        label="📏 Centro do Corpo"
                                        onClick={() => setTrackingConfig(c => ({ ...c, anchorMode: 'center', headroomRatio: 0.50 }))}
                                        tooltip="Centraliza a caixa inteira do corpo no meio exato da tela (50%)"
                                    />
                                </div>
                            </div>

                            {/* Invert Axis Switches */}
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', background: '#1c1c1c', padding: '6px 8px', borderRadius: '4px' }}>
                                <span style={{ fontSize: '10px', color: '#bbb' }}>Inversão de Direção dos Motores:</span>
                                <div style={{ display: 'flex', gap: '6px' }}>
                                    <button
                                        onClick={() => setTrackingConfig(c => ({ ...c, tiltInvert: !c.tiltInvert }))}
                                        style={{
                                            padding: '4px 8px',
                                            background: trackingConfig.tiltInvert ? '#ff9800' : '#333',
                                            color: '#fff',
                                            border: '1px solid rgba(255,255,255,0.2)',
                                            borderRadius: '3px',
                                            fontSize: '9px',
                                            fontWeight: 'bold',
                                            cursor: 'pointer'
                                        }}
                                        title="Inverte a direção de subida e descida (Tilt)"
                                    >
                                        {trackingConfig.tiltInvert ? '↕️ TILT INVERTIDO' : '↕️ TILT NORMAL'}
                                    </button>
                                    <button
                                        onClick={() => setTrackingConfig(c => ({ ...c, panInvert: !c.panInvert }))}
                                        style={{
                                            padding: '4px 8px',
                                            background: trackingConfig.panInvert ? '#ff9800' : '#333',
                                            color: '#fff',
                                            border: '1px solid rgba(255,255,255,0.2)',
                                            borderRadius: '3px',
                                            fontSize: '9px',
                                            fontWeight: 'bold',
                                            cursor: 'pointer'
                                        }}
                                        title="Inverte a direção de esquerda e direita (Pan)"
                                    >
                                        {trackingConfig.panInvert ? '↔️ PAN INVERTIDO' : '↔️ PAN NORMAL'}
                                    </button>
                                </div>
                            </div>

                            {/* Deadzone */}
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
                                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '10px' }}>
                                    <span style={{ color: '#bbb' }}>↔️ Zona Morta (Tolerância sem Movimento):</span>
                                    <span style={{ color: '#00e5ff', fontWeight: 'bold' }}>{Math.round(trackingConfig.deadzoneX * 100)}%</span>
                                </div>
                                <input
                                    type="range"
                                    min="6"
                                    max="35"
                                    step="1"
                                    value={Math.round(trackingConfig.deadzoneX * 100)}
                                    onChange={e => setTrackingConfig(c => ({ ...c, deadzoneX: parseInt(e.target.value) / 100, deadzoneY: parseInt(e.target.value) / 100 }))}
                                    style={{ width: '100%', height: '4px', accentColor: '#00e5ff', cursor: 'pointer' }}
                                />
                                <div className="ccu-row" style={{ marginTop: '2px' }}>
                                    <OptionBtn label="8% (Sensível)" onClick={() => setTrackingConfig(c => ({ ...c, deadzoneX: 0.08, deadzoneY: 0.08 }))} />
                                    <OptionBtn label="14% (Padrão TV)" onClick={() => setTrackingConfig(c => ({ ...c, deadzoneX: 0.14, deadzoneY: 0.14 }))} />
                                    <OptionBtn label="20% (Estável)" onClick={() => setTrackingConfig(c => ({ ...c, deadzoneX: 0.20, deadzoneY: 0.20 }))} />
                                    <OptionBtn label="28% (Firme)" onClick={() => setTrackingConfig(c => ({ ...c, deadzoneX: 0.28, deadzoneY: 0.28 }))} />
                                </div>
                            </div>

                            {/* Altura Vertical / Headroom */}
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
                                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '10px' }}>
                                    <span style={{ color: '#bbb' }}>📏 Posição Vertical do Enquadramento:</span>
                                    <span style={{ color: '#ffeb3b', fontWeight: 'bold' }}>{Math.round(trackingConfig.headroomRatio * 100)}% da tela</span>
                                </div>
                                <input
                                    type="range"
                                    min="20"
                                    max="60"
                                    step="1"
                                    value={Math.round(trackingConfig.headroomRatio * 100)}
                                    onChange={e => setTrackingConfig(c => ({ ...c, headroomRatio: parseInt(e.target.value) / 100 }))}
                                    style={{ width: '100%', height: '4px', accentColor: '#ffeb3b', cursor: 'pointer' }}
                                />
                                <div className="ccu-row" style={{ marginTop: '2px' }}>
                                    <OptionBtn label="28% (Close Rosto)" onClick={() => setTrackingConfig(c => ({ ...c, headroomRatio: 0.28 }))} />
                                    <OptionBtn label="42% (Padrão Americano)" onClick={() => setTrackingConfig(c => ({ ...c, headroomRatio: 0.42 }))} />
                                    <OptionBtn label="50% (Centro Morto)" onClick={() => setTrackingConfig(c => ({ ...c, headroomRatio: 0.50 }))} />
                                </div>
                            </div>

                            {/* Sensibilidade Pan/Tilt */}
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
                                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '10px' }}>
                                    <span style={{ color: '#bbb' }}>⚡ Sensibilidade de Movimento (Velocidade):</span>
                                    <span style={{ color: '#00e676', fontWeight: 'bold' }}>Nível {trackingConfig.panSensitivity} / 10</span>
                                </div>
                                <input
                                    type="range"
                                    min="1"
                                    max="10"
                                    step="1"
                                    value={trackingConfig.panSensitivity}
                                    onChange={e => setTrackingConfig(c => ({ ...c, panSensitivity: parseInt(e.target.value), tiltSensitivity: parseInt(e.target.value) }))}
                                    style={{ width: '100%', height: '4px', accentColor: '#00e676', cursor: 'pointer' }}
                                />
                            </div>

                            {/* Suavização Cinemática */}
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
                                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '10px' }}>
                                    <span style={{ color: '#bbb' }}>🌊 Amortecimento / Suavização (Cinemático):</span>
                                    <span style={{ color: '#ab47bc', fontWeight: 'bold' }}>{Math.round(trackingConfig.smoothing * 100)}%</span>
                                </div>
                                <input
                                    type="range"
                                    min="10"
                                    max="90"
                                    step="5"
                                    value={Math.round(trackingConfig.smoothing * 100)}
                                    onChange={e => setTrackingConfig(c => ({ ...c, smoothing: parseInt(e.target.value) / 100 }))}
                                    style={{ width: '100%', height: '4px', accentColor: '#ab47bc', cursor: 'pointer' }}
                                />
                            </div>

                            {/* Guias Visuais Overlay */}
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', background: '#222', padding: '6px 8px', borderRadius: '4px', marginTop: '2px' }}>
                                <span style={{ fontSize: '10px', color: '#bbb' }}>Exibir Linhas de Guia no Preview:</span>
                                <button
                                    onClick={() => setShowTrackingGuides(!showTrackingGuides)}
                                    style={{
                                        padding: '4px 8px',
                                        background: showTrackingGuides ? '#00e5ff' : '#444',
                                        color: showTrackingGuides ? '#000' : '#fff',
                                        border: 'none',
                                        borderRadius: '3px',
                                        fontSize: '9px',
                                        fontWeight: 'bold',
                                        cursor: 'pointer'
                                    }}
                                >
                                    {showTrackingGuides ? '✓ GUIAS VISÍVEIS' : 'OCULTAR GUIAS'}
                                </button>
                            </div>
                        </div>
                    </ControlGroup>

                    <ControlGroup label="CALIBRAÇÃO DE LENTE & ENQUADRAMENTO INTELIGENTE" icon={<Target size={12} />}>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
                                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '10px' }}>
                                    <span style={{ color: '#bbb' }}>📐 Campo de Visão Horizontal (HFOV Wide):</span>
                                    <span style={{ color: '#00e5ff', fontWeight: 'bold' }}>{lensHfov.toFixed(0)}°</span>
                                </div>
                                <input
                                    type="range"
                                    min="30"
                                    max="120"
                                    step="1"
                                    value={lensHfov}
                                    onChange={e => setLensHfov(parseFloat(e.target.value))}
                                    style={{ width: '100%', height: '4px', accentColor: '#00e5ff', cursor: 'pointer' }}
                                />
                                <div className="ccu-row" style={{ marginTop: '2px' }}>
                                    <OptionBtn label="45° (Tele)" onClick={() => setLensHfov(45)} tooltip="Lentes mais fechadas" />
                                    <OptionBtn label="60° (Padrão)" onClick={() => setLensHfov(60)} tooltip="Padrão câmeras 20x/30x" />
                                    <OptionBtn label="72° (Wide)" onClick={() => setLensHfov(72)} tooltip="Lentes angulares" />
                                    <OptionBtn label="90° (Ultra)" onClick={() => setLensHfov(90)} tooltip="Lentes abertas" />
                                </div>
                            </div>

                            <div style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
                                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '10px' }}>
                                    <span style={{ color: '#bbb' }}>🔍 Zoom Óptico Máximo da Lente:</span>
                                    <span style={{ color: '#ff9800', fontWeight: 'bold' }}>{lensMaxZoom.toFixed(0)}x</span>
                                </div>
                                <input
                                    type="range"
                                    min="5"
                                    max="40"
                                    step="1"
                                    value={lensMaxZoom}
                                    onChange={e => setLensMaxZoom(parseFloat(e.target.value))}
                                    style={{ width: '100%', height: '4px', accentColor: '#ff9800', cursor: 'pointer' }}
                                />
                                <div className="ccu-row" style={{ marginTop: '2px' }}>
                                    <OptionBtn label="12x" onClick={() => setLensMaxZoom(12)} />
                                    <OptionBtn label="20x (Padrão)" onClick={() => setLensMaxZoom(20)} />
                                    <OptionBtn label="30x" onClick={() => setLensMaxZoom(30)} />
                                </div>
                            </div>

                            <div style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
                                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '10px' }}>
                                    <span style={{ color: '#bbb' }}>⚙️ Resolução VISCA (Ticks por Grau de Pan/Tilt):</span>
                                    <span style={{ color: '#64b5f6', fontWeight: 'bold' }}>{ticksPerDeg.toFixed(1)}</span>
                                </div>
                                <input
                                    type="range"
                                    min="6"
                                    max="60"
                                    step="0.2"
                                    value={ticksPerDeg}
                                    onChange={e => setTicksPerDeg(parseFloat(e.target.value))}
                                    style={{ width: '100%', height: '4px', accentColor: '#64b5f6', cursor: 'pointer' }}
                                />
                                <div className="ccu-row" style={{ marginTop: '2px' }}>
                                    <OptionBtn label="14.4 (Sony)" onClick={() => setTicksPerDeg(14.4)} tooltip="Padrão Sony VISCA clássico" />
                                    <OptionBtn label="20.0 (PTZOptics)" onClick={() => setTicksPerDeg(20.0)} tooltip="Padrão PTZOptics / NDI" />
                                    <OptionBtn label="28.0 (Minrray)" onClick={() => setTicksPerDeg(28.0)} tooltip="Câmeras Minrray / AVIPas" />
                                    <OptionBtn label="35.0 (High Sens)" onClick={() => setTicksPerDeg(35.0)} tooltip="Câmeras de alta sensibilidade" />
                                </div>
                            </div>

                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', background: '#222', padding: '6px 8px', borderRadius: '4px', marginTop: '2px' }}>
                                <span style={{ fontSize: '10px', color: '#bbb' }}>Modo de Execução Padrão:</span>
                                <div style={{ display: 'flex', gap: '4px' }}>
                                    <button
                                        onClick={() => setRoiMode('confirm')}
                                        style={{
                                            padding: '4px 8px',
                                            background: roiMode === 'confirm' ? '#ff9800' : '#333',
                                            color: '#fff',
                                            border: 'none',
                                            borderRadius: '3px',
                                            fontSize: '9px',
                                            fontWeight: 'bold',
                                            cursor: 'pointer'
                                        }}
                                        title="Exibe botão para confirmar antes de mover"
                                    >
                                        ✓ CONFIRMAR
                                    </button>
                                    <button
                                        onClick={() => setRoiMode('direct')}
                                        style={{
                                            padding: '4px 8px',
                                            background: roiMode === 'direct' ? '#4caf50' : '#333',
                                            color: '#fff',
                                            border: 'none',
                                            borderRadius: '3px',
                                            fontSize: '9px',
                                            fontWeight: 'bold',
                                            cursor: 'pointer'
                                        }}
                                        title="Move a câmera imediatamente ao soltar o clique"
                                    >
                                        ⚡ DIRETO
                                    </button>
                                </div>
                            </div>
                        </div>
                    </ControlGroup>

                    <ControlGroup label="AJUSTE FINO DE GANHO & TRIMS AO VIVO" icon={<Sliders size={12} />}>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
                                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '10px' }}>
                                    <span style={{ color: '#bbb' }}>↔️ Trim Horizontal (Pan Gain):</span>
                                    <span style={{ color: panTrim >= 0 ? '#4caf50' : '#ff9800', fontWeight: 'bold' }}>{panTrim > 0 ? `+${panTrim}%` : `${panTrim}%`}</span>
                                </div>
                                <input
                                    type="range" min="-50" max="50" step="1"
                                    value={panTrim}
                                    onChange={e => setPanTrim(parseFloat(e.target.value))}
                                    style={{ width: '100%', height: '4px', accentColor: '#00e5ff', cursor: 'pointer' }}
                                />
                                <div className="ccu-row" style={{ marginTop: '2px' }}>
                                    <OptionBtn label="-45%" onClick={() => setPanTrim(-45)} />
                                    <OptionBtn label="-35% (Calibrado)" onClick={() => setPanTrim(-35)} />
                                    <OptionBtn label="-20%" onClick={() => setPanTrim(-20)} />
                                    <OptionBtn label="0% (Neutro)" onClick={() => setPanTrim(0)} />
                                </div>
                            </div>

                            <div style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
                                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '10px' }}>
                                    <span style={{ color: '#bbb' }}>↕️ Trim Vertical (Tilt Gain):</span>
                                    <span style={{ color: tiltTrim >= 0 ? '#4caf50' : '#ff9800', fontWeight: 'bold' }}>{tiltTrim > 0 ? `+${tiltTrim}%` : `${tiltTrim}%`}</span>
                                </div>
                                <input
                                    type="range" min="-50" max="50" step="1"
                                    value={tiltTrim}
                                    onChange={e => setTiltTrim(parseFloat(e.target.value))}
                                    style={{ width: '100%', height: '4px', accentColor: '#00e5ff', cursor: 'pointer' }}
                                />
                                <div className="ccu-row" style={{ marginTop: '2px' }}>
                                    <OptionBtn label="0% (Neutro)" onClick={() => setTiltTrim(0)} />
                                    <OptionBtn label="+20%" onClick={() => setTiltTrim(20)} />
                                    <OptionBtn label="+25% (Perfeito)" onClick={() => setTiltTrim(25)} />
                                    <OptionBtn label="+35%" onClick={() => setTiltTrim(35)} />
                                </div>
                            </div>

                            <div style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
                                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '10px' }}>
                                    <span style={{ color: '#bbb' }}>🔍 Trim de Zoom (Ganho de Aproximação):</span>
                                    <span style={{ color: zoomTrim >= 0 ? '#4caf50' : '#ff9800', fontWeight: 'bold' }}>{zoomTrim > 0 ? `+${zoomTrim}%` : `${zoomTrim}%`}</span>
                                </div>
                                <input
                                    type="range" min="-50" max="150" step="5"
                                    value={zoomTrim}
                                    onChange={e => setZoomTrim(parseFloat(e.target.value))}
                                    style={{ width: '100%', height: '4px', accentColor: '#ff9800', cursor: 'pointer' }}
                                />
                                <div className="ccu-row" style={{ marginTop: '2px' }}>
                                    <OptionBtn label="0% (Neutro)" onClick={() => setZoomTrim(0)} />
                                    <OptionBtn label="+50%" onClick={() => setZoomTrim(50)} />
                                    <OptionBtn label="+75% (Calibrado)" onClick={() => setZoomTrim(75)} />
                                    <OptionBtn label="+100%" onClick={() => setZoomTrim(100)} />
                                </div>
                            </div>
                        </div>
                    </ControlGroup>

                    <ControlGroup label="PROPORÇÃO DO VÍDEO (ASPECT RATIO)" icon={<Aperture size={12} />}>
                        <div className="ccu-row">
                            <OptionBtn label="16:9 Real (Contain)" onClick={() => setVideoFit('contain')} tooltip="Exibe imagem 16:9 completa sem cortes" />
                            <OptionBtn label="Preencher (Cover)" onClick={() => setVideoFit('cover')} tooltip="Preenche todo o widget cortando bordas" />
                            <OptionBtn label="Esticar (Fill)" onClick={() => setVideoFit('fill')} tooltip="Força esticar 16:9 em todo o espaço" />
                        </div>
                    </ControlGroup>
                    <ControlGroup label="VMIX" icon={<Video size={12} />}>
                        <input type="text" placeholder="Input Key" value={vmixInputKey || ''} onChange={e => setVmixInputKey(e.target.value)} style={{ padding: '8px', background: '#333', color: '#fff', border: '1px solid #555', borderRadius: '4px' }} />
                    </ControlGroup>
                    <ControlGroup label="CAMERA OSD" icon={<Menu size={12} />}>
                        <button onClick={() => setMenuMode(!menuMode)} style={{ padding: '10px', background: menuMode ? '#2196f3' : '#333', color: '#fff', border: 'none', borderRadius: '4px', cursor: 'pointer', transition: 'all 0.2s ease' }}>
                            {menuMode ? '🟢 CONTROLE REMOTO ATIVO' : 'ATIVAR CONTROLE REMOTO'}
                        </button>
                        {menuMode && <div className="ccu-row"><OptionBtn label="Toggle Menu" onClick={() => handleMenu('toggle')} /><OptionBtn label="Back" onClick={() => handleMenu('back')} /></div>}
                    </ControlGroup>
                </div>
            )}

            <style>{`
                @keyframes pulse { 0%,100%{opacity:1} 50%{opacity:0.6} }
                @keyframes eyeBlink {
                    0% { transform: scaleY(1); }
                    50% { transform: scaleY(0.1); }
                    100% { transform: scaleY(1); }
                }
                @keyframes eyeOpenAnim {
                    0% { transform: scale(0.7) rotate(-15deg); opacity: 0.4; }
                    50% { transform: scale(1.2) rotate(5deg); opacity: 0.9; }
                    100% { transform: scale(1) rotate(0deg); opacity: 1; }
                }
                @keyframes eyeCloseAnim {
                    0% { transform: scale(1) rotate(0deg); }
                    50% { transform: scale(0.75) rotate(-10deg); opacity: 0.5; }
                    100% { transform: scale(1) rotate(0deg); opacity: 0.85; }
                }
                .eye-anim-wrapper {
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
                }
                .eye-blink {
                    animation: eyeBlink 0.35s ease-in-out;
                }
                .eye-open .eye-icon-svg {
                    animation: eyeOpenAnim 0.35s cubic-bezier(0.4, 0, 0.2, 1);
                    color: #64b5f6;
                    filter: drop-shadow(0 0 5px rgba(100, 181, 246, 0.7));
                }
                .eye-closed .eye-icon-svg {
                    animation: eyeCloseAnim 0.35s cubic-bezier(0.4, 0, 0.2, 1);
                    color: #ff7043;
                    filter: drop-shadow(0 0 3px rgba(255, 112, 67, 0.5));
                }
                .ccu-row { display: flex; gap: 8px; width: 100%; }
            `}</style>
        </div>
    );
};

// --- Sub-components ---
const AnimatedEye = ({ open, onClick, title }: { open: boolean; onClick: () => void; title?: string }) => {
    const [blinking, setBlinking] = useState(false);

    const handleClick = (e: React.MouseEvent) => {
        e.stopPropagation();
        setBlinking(true);
        setTimeout(() => setBlinking(false), 350);
        onClick();
    };

    return (
        <button
            onClick={handleClick}
            title={title || (open ? "Desligar Line Icons (Ocultar)" : "Ligar Line Icons (Exibir)")}
            style={{
                background: 'transparent',
                border: 'none',
                color: open ? '#64b5f6' : '#9e9e9e',
                cursor: 'pointer',
                padding: '2px 4px',
                borderRadius: '4px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                transition: 'all 0.2s ease',
                transform: blinking ? 'scale(0.85)' : 'scale(1)',
            }}
        >
            <div className={`eye-anim-wrapper ${open ? 'eye-open' : 'eye-closed'} ${blinking ? 'eye-blink' : ''}`}>
                {open ? (
                    <Eye size={15} strokeWidth={2.3} className="eye-icon-svg" />
                ) : (
                    <EyeOff size={15} strokeWidth={2.3} className="eye-icon-svg" />
                )}
            </div>
        </button>
    );
};

const TabButton = ({ active, onClick, icon, label }: any) => (
    <button onClick={onClick} style={{ flex: 1, padding: '10px 0', background: active ? '#222' : 'transparent', border: 'none', borderBottom: active ? '2px solid #2196f3' : '2px solid transparent', color: active ? '#fff' : '#666', cursor: 'pointer', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '2px', fontSize: '9px', transition: 'all 0.2s ease' }}>
        {icon} {label}
    </button>
);

const ControlGroup = ({ label, icon, children }: any) => (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', paddingBottom: '10px', borderBottom: '1px solid #222' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '5px', fontSize: '10px', fontWeight: 'bold', color: '#888', textTransform: 'uppercase' as const }}>{icon} {label}</div>
        {children}
    </div>
);

const OptionBtn = ({ label, onClick, tooltip }: any) => {
    const [p, setP] = useState(false);
    return (
        <button onClick={onClick} onMouseDown={() => setP(true)} onMouseUp={() => setTimeout(() => setP(false), 250)} onMouseLeave={() => setP(false)} title={tooltip}
            style={{ flex: 1, padding: '8px 4px', background: p ? '#2196f3' : '#333', color: p ? '#fff' : '#ccc', border: 'none', borderRadius: '4px', fontSize: '10px', cursor: 'pointer', transition: 'all 0.15s ease', transform: p ? 'scale(0.95)' : 'scale(1)', boxShadow: p ? '0 0 8px rgba(33,150,243,0.5)' : 'none' }}>
            {label}
        </button>
    );
};

const DriveBtn = ({ label, onDown, onUp, color }: any) => {
    const [p, setP] = useState(false);
    return (
        <button onMouseDown={() => { setP(true); onDown(); }} onMouseUp={() => { setP(false); onUp(); }} onMouseLeave={() => { setP(false); onUp(); }}
            style={{ flex: 1, padding: '10px', background: p ? (color || '#2196f3') : '#444', color: '#fff', border: p ? '1px solid #64b5f6' : '1px solid #555', borderRadius: '4px', fontSize: '10px', cursor: 'pointer', fontWeight: 'bold', transition: 'all 0.15s ease', transform: p ? 'scale(0.97)' : 'scale(1)', boxShadow: p ? `0 0 10px ${color || '#2196f3'}60` : 'none' }}>
            {label}
        </button>
    );
};

const StepControl = ({ label, onUp, onDown }: any) => {
    const [a, setA] = useState<string | null>(null);
    const flash = (d: string, fn: () => void) => { setA(d); fn(); setTimeout(() => setA(null), 250); };
    return (
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', background: '#222', padding: '6px', borderRadius: '4px', gap: '4px' }}>
            <span style={{ fontSize: '8px', textAlign: 'center', color: '#888', fontWeight: 'bold' }}>{label}</span>
            <div style={{ display: 'flex', gap: '4px' }}>
                <button onClick={() => flash('d', onDown)} style={{ flex: 1, padding: '8px 0', background: a === 'd' ? '#f44336' : '#333', border: 'none', color: '#fff', cursor: 'pointer', borderRadius: '3px', fontSize: '14px', fontWeight: 'bold', transition: 'all 0.15s ease', transform: a === 'd' ? 'scale(0.93)' : 'scale(1)' }}>−</button>
                <button onClick={() => flash('u', onUp)} style={{ flex: 1, padding: '8px 0', background: a === 'u' ? '#4caf50' : '#333', border: 'none', color: '#fff', cursor: 'pointer', borderRadius: '3px', fontSize: '14px', fontWeight: 'bold', transition: 'all 0.15s ease', transform: a === 'u' ? 'scale(0.93)' : 'scale(1)' }}>+</button>
            </div>
        </div>
    );
};

const PresetBtn = ({ num, saveMode, onClick, opacity = 50, isHotActive = false, hotMode = null }: any) => {
    const [p, setP] = useState(false);
    const alpha = opacity / 100;
    const blurAmount = Math.min(4, Math.round(alpha * 4));
    const isLit = p || isHotActive;
    const isStore = saveMode || hotMode === 'store';

    return (
        <button onClick={() => { setP(true); onClick(); setTimeout(() => setP(false), 400); }}
            style={{
                background: isLit
                    ? (isStore ? '#e53935' : '#ffffff')
                    : (saveMode ? `rgba(211, 47, 47, ${Math.max(0.8, alpha)})` : (alpha > 0 ? `rgba(45, 45, 45, ${alpha})` : 'transparent')),
                color: isLit ? (isStore ? '#ffffff' : '#000000') : '#ffffff',
                border: isLit
                    ? `1px solid ${isStore ? '#ff8a80' : '#ffffff'}`
                    : (alpha > 0 ? `1px solid rgba(255, 255, 255, ${alpha * 0.25 + 0.12})` : '1px solid transparent'),
                borderRadius: '3px',
                padding: '7px 0',
                fontSize: '11px',
                cursor: 'pointer',
                fontWeight: 'bold',
                backdropFilter: blurAmount > 0 ? `blur(${blurAmount}px)` : 'none',
                filter: 'drop-shadow(0 1px 2px rgba(0, 0, 0, 0.85))',
                transition: 'all 0.15s ease',
                transform: isLit ? 'scale(0.93)' : 'scale(1)',
                boxShadow: isLit
                    ? (isStore ? '0 0 12px rgba(229,57,53,0.9)' : '0 0 12px rgba(255,255,255,0.7)')
                    : (alpha > 0 ? `0 2px 4px rgba(0,0,0,${alpha * 0.3})` : 'none')
            }}
            title={saveMode ? `GRAVAR ${num} (Shift+${num})` : `Posição ${num} (Ctrl+${num})`}>
            {num}
        </button>
    );
};

export default PTZWidget;
