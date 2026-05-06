import fetch from 'node-fetch';

async function test() {
    try {
        console.log("Testing Direct Python Server (8000)...");
        const res1 = await fetch('http://127.0.0.1:8000/inputs');
        const txt1 = await res1.text();
        console.log("Status:", res1.status);
        console.log("Body:", txt1);

        console.log("\nTesting Node Proxy (3001)...");
        const res2 = await fetch('http://127.0.0.1:3001/api/atem/inputs');
        const txt2 = await res2.text();
        console.log("Status:", res2.status);
        console.log("Body:", txt2);
    } catch (e) {
        console.error("Error:", e);
    }
}

test();
