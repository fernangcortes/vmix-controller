
import http from 'http';

function get(url) {
    return new Promise((resolve, reject) => {
        http.get(url, (res) => {
            let data = '';
            res.on('data', chunk => data += chunk);
            res.on('end', () => resolve({ status: res.statusCode, data }));
        }).on('error', reject);
    });
}

async function run() {
    console.log("1. Testing Python Server (Direct)...");
    try {
        const res = await get('http://127.0.0.1:8000/inputs');
        console.log(`Status: ${res.status}`);
        console.log(`Body: ${res.data.substring(0, 200)}...`); // truncate
    } catch (e) {
        console.error("Python Server Unreachable:", e.message);
    }

    console.log("\n2. Testing Node Proxy...");
    try {
        const res = await get('http://127.0.0.1:3001/api/atem/inputs');
        console.log(`Status: ${res.status}`);
        console.log(`Body: ${res.data.substring(0, 200)}...`);
    } catch (e) {
        console.error("Node Proxy Unreachable:", e.message);
    }
}

run();
