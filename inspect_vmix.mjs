import axios from 'axios';
import { parseStringPromise } from 'xml2js';

const VMIX_URL = 'http://127.0.0.1:8088/api';

async function inspect() {
    try {
        console.log('Fetching vMix State...');
        const response = await axios.get(VMIX_URL);
        const result = await parseStringPromise(response.data, { explicitArray: false, mergeAttrs: true });

        let inputs = result.vmix.inputs.input;
        if (!Array.isArray(inputs)) inputs = [inputs];

        // Find GT inputs
        const gtInputs = inputs.filter(i => i.type === 'GT' || i.type === 'Title' || i.type === 'Xaml');

        console.log(`Found ${gtInputs.length} Title/GT inputs.`);

        gtInputs.forEach(i => {
            console.log('------------------------------------------------');
            console.log(`Input ${i.number}: ${i.title} (${i.type})`);
            console.log(JSON.stringify(i, null, 2));
        });

    } catch (e) {
        console.error(e);
    }
}

inspect();
