import { SelectionBox, ViewportBounds, RoiFramingResult, LensConfig } from './ptzMath';

export interface CalibrationSessionData {
    initialImage: string;        // Base64 PNG do print inicial (Wide / Pré-movimento)
    selectionImage: string;      // Base64 PNG do print inicial com overlay da seleção
    expectedCropImage: string;   // Base64 PNG do corte exato 16:9 esperado
    finalImage: string;          // Base64 PNG do print da câmera na posição final
    selectionBox: SelectionBox;
    viewport: ViewportBounds;
    framingCalc: RoiFramingResult;
    lensConfig: Partial<LensConfig>;
}

/**
 * Captura o frame atual do elemento de vídeo ou imagem como Base64 PNG.
 */
export async function captureVideoFrame(
    videoElement: HTMLVideoElement | null,
    imageUrl?: string
): Promise<string> {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) return '';

    if (videoElement && videoElement.videoWidth > 0 && videoElement.videoHeight > 0) {
        canvas.width = videoElement.videoWidth;
        canvas.height = videoElement.videoHeight;
        ctx.drawImage(videoElement, 0, 0, canvas.width, canvas.height);
        return canvas.toDataURL('image/png');
    }

    if (imageUrl) {
        return new Promise((resolve) => {
            const img = new Image();
            img.crossOrigin = 'anonymous';
            img.onload = () => {
                canvas.width = img.naturalWidth || 640;
                canvas.height = img.naturalHeight || 360;
                ctx.drawImage(img, 0, 0);
                resolve(canvas.toDataURL('image/png'));
            };
            img.onerror = () => resolve('');
            img.src = imageUrl;
        });
    }

    return '';
}

/**
 * Cria a imagem do snapshot inicial com o retângulo da seleção e marcações desenhadas.
 */
export async function generateSelectionOverlay(
    initialBase64: string,
    box: SelectionBox,
    viewport: ViewportBounds
): Promise<string> {
    if (!initialBase64) return '';

    return new Promise((resolve) => {
        const img = new Image();
        img.onload = () => {
            const canvas = document.createElement('canvas');
            canvas.width = img.naturalWidth;
            canvas.height = img.naturalHeight;
            const ctx = canvas.getContext('2d');
            if (!ctx) return resolve(initialBase64);

            // 1. Desenha a imagem base
            ctx.drawImage(img, 0, 0);

            // 2. Mapeia as coordenadas do preview DOM para a resolução real da imagem
            const scaleX = canvas.width / Math.max(1, viewport.width);
            const scaleY = canvas.height / Math.max(1, viewport.height);

            const relBoxX = (box.x - viewport.x) * scaleX;
            const relBoxY = (box.y - viewport.y) * scaleY;
            const relBoxW = box.width * scaleX;
            const relBoxH = box.height * scaleY;

            // 3. Desenha o retângulo de seleção em Cyan fluorescente
            ctx.strokeStyle = '#00e5ff';
            ctx.lineWidth = Math.max(3, Math.round(canvas.width / 300));
            ctx.strokeRect(relBoxX, relBoxY, relBoxW, relBoxH);

            // 4. Desenha as linhas dos terços
            ctx.strokeStyle = 'rgba(0, 229, 255, 0.4)';
            ctx.lineWidth = 1.5;
            ctx.setLineDash([6, 6]);
            // Verticais
            ctx.beginPath();
            ctx.moveTo(relBoxX + relBoxW / 3, relBoxY);
            ctx.lineTo(relBoxX + relBoxW / 3, relBoxY + relBoxH);
            ctx.moveTo(relBoxX + (2 * relBoxW) / 3, relBoxY);
            ctx.lineTo(relBoxX + (2 * relBoxW) / 3, relBoxY + relBoxH);
            // Horizontais
            ctx.moveTo(relBoxX, relBoxY + relBoxH / 3);
            ctx.lineTo(relBoxX + relBoxW, relBoxY + relBoxH / 3);
            ctx.moveTo(relBoxX, relBoxY + (2 * relBoxH) / 3);
            ctx.lineTo(relBoxX + relBoxW, relBoxY + (2 * relBoxH) / 3);
            ctx.stroke();
            ctx.setLineDash([]);

            // 5. Crosshair Central
            const cx = relBoxX + relBoxW / 2;
            const cy = relBoxY + relBoxH / 2;
            const crossSize = Math.max(8, relBoxW * 0.1);

            ctx.strokeStyle = '#ffca28';
            ctx.lineWidth = 2.5;
            ctx.beginPath();
            ctx.moveTo(cx - crossSize, cy);
            ctx.lineTo(cx + crossSize, cy);
            ctx.moveTo(cx, cy - crossSize);
            ctx.lineTo(cx, cy + crossSize);
            ctx.stroke();

            // Ponto central
            ctx.fillStyle = '#ff1744';
            ctx.beginPath();
            ctx.arc(cx, cy, 4, 0, 2 * Math.PI);
            ctx.fill();

            resolve(canvas.toDataURL('image/png'));
        };
        img.src = initialBase64;
    });
}

/**
 * Gera o recorte (crop) 16:9 exato da área selecionada que a câmera deveria enquadrar.
 */
export async function generateExpectedCrop(
    initialBase64: string,
    box: SelectionBox,
    viewport: ViewportBounds
): Promise<string> {
    if (!initialBase64) return '';

    return new Promise((resolve) => {
        const img = new Image();
        img.onload = () => {
            const canvas = document.createElement('canvas');
            canvas.width = 640;
            canvas.height = 360; // 16:9 padrão de visualização
            const ctx = canvas.getContext('2d');
            if (!ctx) return resolve('');

            const scaleX = img.naturalWidth / Math.max(1, viewport.width);
            const scaleY = img.naturalHeight / Math.max(1, viewport.height);

            const srcX = Math.max(0, (box.x - viewport.x) * scaleX);
            const srcY = Math.max(0, (box.y - viewport.y) * scaleY);
            const srcW = Math.min(img.naturalWidth - srcX, box.width * scaleX);
            const srcH = Math.min(img.naturalHeight - srcY, box.height * scaleY);

            ctx.drawImage(img, srcX, srcY, srcW, srcH, 0, 0, canvas.width, canvas.height);

            // Adiciona marcação sutil de mira central
            ctx.strokeStyle = 'rgba(76, 175, 80, 0.7)';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(canvas.width / 2 - 15, canvas.height / 2);
            ctx.lineTo(canvas.width / 2 + 15, canvas.height / 2);
            ctx.moveTo(canvas.width / 2, canvas.height / 2 - 15);
            ctx.lineTo(canvas.width / 2, canvas.height / 2 + 15);
            ctx.stroke();

            resolve(canvas.toDataURL('image/png'));
        };
        img.src = initialBase64;
    });
}
