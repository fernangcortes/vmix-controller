import axios from 'axios';

const API = 'http://localhost:3001/api/ptz';

async function testPTZ() {
    console.log("Testing PTZ...");
    try {
        // Move Up
        console.log("Moving UP...");
        await axios.post(`${API}/move`, { direction: 'up', speed: 5 });
        await new Promise(r => setTimeout(r, 1000));

        // Stop
        console.log("Stopping...");
        await axios.post(`${API}/move`, { direction: 'stop' });

        // Move Down
        console.log("Moving DOWN...");
        await axios.post(`${API}/move`, { direction: 'down', speed: 5 });
        await new Promise(r => setTimeout(r, 1000));

        // Stop
        console.log("Stopping...");
        await axios.post(`${API}/move`, { direction: 'stop' });

        console.log("PTZ Test Complete.");
    } catch (e) {
        console.error("PTZ Test Failed:", e.message);
    }
}

testPTZ();
