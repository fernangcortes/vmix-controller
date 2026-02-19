import fs from 'fs';
const path = 'C:\\Users\\FGC\\Pictures\\Screenshots\\Captura de tela 2026-01-13 102834.png';
console.log(`Checking path: "${path}"`);
console.log('Exists:', fs.existsSync(path));
try {
    fs.accessSync(path, fs.constants.R_OK);
    console.log('Readable: true');
} catch (err) {
    console.log('Readable: false', err.message);
}
