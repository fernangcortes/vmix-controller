/**
 * OmniMix - Motor de Visão Computacional para Navegador (MediaPipe Pose WebAssembly)
 * Rastreia pessoas em tempo real com baixo consumo de CPU.
 * Carregamento dinâmico via ESM/CDN para compatibilidade universal (inclusive Docker).
 */

import { TrackedPerson } from './trackingMath';

let poseLandmarkerInstance: any = null;
let isInitializing = false;
let initError: string | null = null;

const WASM_URL = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.18/wasm';
const MODEL_URL = 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task';
const CDN_ESM_URL = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.18/+esm';

/**
 * Carrega a biblioteca MediaPipe sob demanda via Dynamic ESM Import.
 * Funciona imediatamente em qualquer ambiente (local, container Docker, etc.) sem depender de node_modules.
 */
async function loadMediaPipeLib() {
    try {
        const mp = await import(/* @vite-ignore */ CDN_ESM_URL);
        return {
            FilesetResolver: mp.FilesetResolver,
            PoseLandmarker: mp.PoseLandmarker
        };
    } catch (e1) {
        console.warn('[VisionTracker] Fallback para script tag:', e1);
        if (!(window as any).tasksVision) {
            await new Promise<void>((resolve, reject) => {
                const script = document.createElement('script');
                script.src = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.18/vision_bundle.js';
                script.crossOrigin = 'anonymous';
                script.onload = () => resolve();
                script.onerror = (err) => reject(new Error('Falha ao carregar script do MediaPipe'));
                document.head.appendChild(script);
            });
        }
        const tv = (window as any).tasksVision;
        return {
            FilesetResolver: tv.FilesetResolver,
            PoseLandmarker: tv.PoseLandmarker
        };
    }
}

/**
 * Inicializa o MediaPipe PoseLandmarker sob demanda.
 */
export async function initBrowserVision(): Promise<any> {
    if (poseLandmarkerInstance) return poseLandmarkerInstance;
    if (isInitializing) {
        while (isInitializing) {
            await new Promise(r => setTimeout(r, 100));
        }
        if (poseLandmarkerInstance) return poseLandmarkerInstance;
        if (initError) throw new Error(initError);
    }

    isInitializing = true;
    initError = null;

    try {
        console.log('[VisionTracker] Carregando biblioteca MediaPipe sob demanda...');
        const { FilesetResolver, PoseLandmarker } = await loadMediaPipeLib();
        
        console.log('[VisionTracker] Inicializando WASM Pose...');
        const vision = await FilesetResolver.forVisionTasks(WASM_URL);
        
        poseLandmarkerInstance = await PoseLandmarker.createFromOptions(vision, {
            baseOptions: {
                modelAssetPath: MODEL_URL,
                delegate: 'GPU' // Tenta WebGL; se indisponível, chaveia para CPU WebAssembly
            },
            runningMode: 'VIDEO',
            numPoses: 3,
            minPoseDetectionConfidence: 0.5,
            minPosePresenceConfidence: 0.5,
            minTrackingConfidence: 0.5
        });

        console.log('[VisionTracker] MediaPipe PoseLandmarker carregado com sucesso!');
        return poseLandmarkerInstance;
    } catch (err: any) {
        console.error('[VisionTracker] Erro ao carregar MediaPipe:', err);
        initError = err.message || 'Falha ao inicializar visão computacional';
        throw err;
    } finally {
        isInitializing = false;
    }
}

/**
 * Processa um frame de vídeo ou canvas e retorna as pessoas detectadas normalizadas (0.0 -> 1.0).
 */
export function detectPersonsInFrame(
    videoOrCanvas: HTMLVideoElement | HTMLCanvasElement,
    timestampMs: number
): TrackedPerson[] {
    if (!poseLandmarkerInstance) return [];

    try {
        const result = poseLandmarkerInstance.detectForVideo(videoOrCanvas, timestampMs);
        if (!result || !result.landmarks || result.landmarks.length === 0) {
            return [];
        }

        const persons: TrackedPerson[] = [];

        result.landmarks.forEach((landmarks: any[], index: number) => {
            if (!landmarks || landmarks.length === 0) return;

            let minX = 1.0, maxX = 0.0, minY = 1.0, maxY = 0.0;
            let totalVis = 0;
            let validPoints = 0;

            landmarks.forEach(pt => {
                if (pt.visibility !== undefined && pt.visibility < 0.25) return;
                minX = Math.min(minX, pt.x);
                maxX = Math.max(maxX, pt.x);
                minY = Math.min(minY, pt.y);
                maxY = Math.max(maxY, pt.y);
                totalVis += pt.visibility ?? 1.0;
                validPoints++;
            });

            if (validPoints < 4) return; // Poucos pontos confiáveis

            // Adiciona margem suave (padding) ao Bounding Box
            const padX = (maxX - minX) * 0.15;
            const padY = (maxY - minY) * 0.10;
            const bboxX = Math.max(0, minX - padX);
            const bboxY = Math.max(0, minY - padY);
            const bboxW = Math.min(1.0 - bboxX, (maxX - minX) + padX * 2);
            const bboxH = Math.min(1.0 - bboxY, (maxY - minY) + padY * 2);

            // Ponto da cabeça (Nose: landmark 0)
            const nose = landmarks[0];
            const headPoint = (nose && (nose.visibility ?? 1) > 0.3) ? { x: nose.x, y: nose.y } : undefined;

            // Ponto do peito (média entre Ombro Esquerdo: 11 e Ombro Direito: 12)
            const leftShoulder = landmarks[11];
            const rightShoulder = landmarks[12];
            let chestPoint: { x: number; y: number } | undefined;
            if (leftShoulder && rightShoulder) {
                chestPoint = {
                    x: (leftShoulder.x + rightShoulder.x) / 2,
                    y: (leftShoulder.y + rightShoulder.y) / 2
                };
            }

            const confidence = validPoints > 0 ? totalVis / validPoints : 0.5;

            // Ponto âncora principal
            const centerPoint = headPoint
                ? (chestPoint ? { x: headPoint.x * 0.6 + chestPoint.x * 0.4, y: headPoint.y } : headPoint)
                : { x: bboxX + bboxW / 2, y: bboxY + bboxH * 0.2 };

            persons.push({
                id: index + 1,
                bbox: {
                    x: bboxX,
                    y: bboxY,
                    width: bboxW,
                    height: bboxH
                },
                headPoint,
                chestPoint,
                centerPoint,
                confidence
            });
        });

        return persons;
    } catch (e) {
        console.warn('[VisionTracker] Erro ao detectar pose no frame:', e);
        return [];
    }
}
