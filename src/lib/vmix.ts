export interface VmixState {
    version: string;
    inputs: VmixInput[];
    recording: boolean;
    streaming: boolean;
    external: boolean;
    cputs: boolean;
}

export interface VmixInput {
    key: string;
    number: number;
    type: string;
    title: string;
    shortTitle?: string;
    state: 'Running' | 'Paused' | 'Completed';
    position: number;
    duration: number;
    muted: boolean;
    loop: boolean;
    preview: boolean;
    active: boolean;
    overlays: boolean[]; // [Overlay1, Overlay2, Overlay3, Overlay4] (Program)
    previewOverlays: boolean[]; // [Overlay1, Overlay2, Overlay3, Overlay4] (Preview)
}

export const DEFAULT_VMIX_URL = '/api';

export class VmixController {
    baseUrl: string;

    constructor(baseUrl: string = '') {
        // We default to our local middleware which handles the CORS and file serving
        this.baseUrl = baseUrl || '/api';
    }

    private getApiUrl(): URL {
        let urlStr = this.baseUrl;

        // Route standard local vMix addresses through Vite proxy to avoid CORS
        if (urlStr === 'http://127.0.0.1:8088' || urlStr === 'http://localhost:8088' || urlStr === '127.0.0.1:8088' || urlStr === 'localhost:8088' || urlStr.includes('3001')) {
            urlStr = '/api';
        }

        if (urlStr.startsWith('/')) {
            return new URL(urlStr, window.location.origin);
        }

        if (!urlStr.includes('://')) {
            urlStr = 'http://' + urlStr;
        }

        // Ensure /api
        if (!urlStr.endsWith('/api')) {
            // If it ends with slash, just add api
            if (urlStr.endsWith('/')) urlStr += 'api';
            else urlStr += '/api';
        }

        return new URL(urlStr);
    }

    async send(functionName: string, params: Record<string, string | number | boolean> = {}): Promise<boolean> {
        const url = this.getApiUrl();
        url.searchParams.append('Function', functionName);
        Object.entries(params).forEach(([key, value]) => {
            url.searchParams.append(key, String(value));
        });

        try {
            await fetch(url.toString());
            return true;
        } catch (e) {
            console.error(e);
            return false;
        }
    }

    async getState(): Promise<VmixState | null> {
        try {
            const url = this.getApiUrl();
            const res = await fetch(url.toString());
            if (!res.ok) return null;

            const text = await res.text();

            // Check if we got XML or something else (like vite HTML error page)
            if (!text.trim().startsWith('<')) return null;

            const parser = new DOMParser();
            const xml = parser.parseFromString(text, 'text/xml');

            const version = xml.querySelector('vmix > version')?.textContent || '';

            // Parse Inputs
            const inputs: VmixInput[] = [];
            xml.querySelectorAll('inputs > input').forEach(el => {
                inputs.push({
                    key: el.getAttribute('key') || '',
                    number: Number(el.getAttribute('number')),
                    type: el.getAttribute('type') || '',
                    title: el.getAttribute('title') || el.textContent || 'Unknown',
                    state: (el.getAttribute('state') as any) || 'Completed',
                    position: Number(el.getAttribute('position')),
                    duration: Number(el.getAttribute('duration')),
                    muted: el.getAttribute('muted') === 'true',
                    loop: el.getAttribute('loop') === 'true',
                    preview: false,
                    active: false,
                    overlays: [false, false, false, false],
                    previewOverlays: [false, false, false, false]
                });
            });

            // Mark Active and Preview
            const activeInput = Number(xml.querySelector('active')?.textContent || -1);
            const previewInput = Number(xml.querySelector('preview')?.textContent || -1);

            // Mark Overlays (Program and Preview)
            // Strategy: Iterate ALL overlay elements.
            // Format: <overlay number="1">Input</overlay> OR <overlay number="1" preview="true">Input</overlay>
            // Note: vMix XML might nest them properly or list them flat. querySelectorAll is robust.

            const overlayElements = xml.querySelectorAll('overlays > overlay');
            const pgmOverlays = [-1, -1, -1, -1];
            const pvwOverlays = [-1, -1, -1, -1];

            overlayElements.forEach(el => {
                const numStr = el.getAttribute('number');
                if (!numStr) return;

                const idx = parseInt(numStr);
                if (isNaN(idx) || idx < 1 || idx > 4) return;

                const inputNum = Number(el.textContent);
                const isPreview = el.getAttribute('preview') === 'True' || el.getAttribute('preview') === 'true'; // Check case

                if (isPreview) {
                    pvwOverlays[idx - 1] = inputNum;
                } else {
                    pgmOverlays[idx - 1] = inputNum;
                }
            });

            // Check if older XML format <overlay1> exists as fallback? 
            // Usually newer vMix uses attributes. But if overlayElements.length is 0, maybe check old tag style.
            if (overlayElements.length === 0) {
                for (let i = 1; i <= 4; i++) {
                    const el = xml.querySelector(`overlay${i}`);
                    if (el && el.textContent) {
                        pgmOverlays[i - 1] = Number(el.textContent);
                    }
                }
            }

            inputs.forEach(i => {
                if (i.number === activeInput) i.active = true;
                if (i.number === previewInput) i.preview = true;

                // Map Overlays
                for (let o = 0; o < 4; o++) {
                    if (pgmOverlays[o] === i.number) i.overlays[o] = true;
                    if (pvwOverlays[o] === i.number) i.previewOverlays[o] = true;
                }
            });

            return {
                version,
                inputs,
                recording: xml.querySelector('recording')?.textContent === 'True',
                streaming: xml.querySelector('streaming')?.textContent === 'True',
                external: xml.querySelector('external')?.textContent === 'True',
                cputs: false
            };

        } catch (e) {
            console.error("Failed to get vMix state", e);
            return null;
        }
    }
}
