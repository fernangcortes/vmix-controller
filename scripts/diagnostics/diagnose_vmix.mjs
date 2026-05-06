
import axios from 'axios';

const VMIX_URL = 'http://127.0.0.1:8088';

const PATHS = [
    '/',
    '/api',
    '/thumbnail',
    '/thumbnail?Key=e97e214b-048f-49d5-b0eb-7949a255ceed', // Use a key known to exist if possible
    '/api/thumbnail',
    '/images',
    '/buttons',
    '/snapshot',
    '/stream',
    '/vmix-web-controller'
];

async function checkPath(path) {
    try {
        const url = `${VMIX_URL}${path}`;
        console.log(`Checking ${url}...`);
        const res = await axios.get(url, {
            timeout: 2000,
            validateStatus: () => true // Resolve promise even if 404/500
        });
        console.log(`[${res.status}] ${path} - Content-Type: ${res.headers['content-type']}`);
        if (res.status === 200 && res.headers['content-type']?.includes('image')) {
            console.log(`>>> POSSIBLE IMAGE ENDPOINT FOUND: ${path}`);
        }
    } catch (e) {
        console.log(`[ERROR] ${path}: ${e.message}`);
    }
}

async function run() {
    console.log('Starting vMix API Diagnosis...');
    for (const p of PATHS) {
        await checkPath(p);
    }
    console.log('Done.');
}

run();
