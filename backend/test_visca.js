import dgram from 'dgram';

const CAMERA_IP = '10.90.0.159';
const PORT = 52381;

const client = dgram.createSocket('udp4');

client.on('message', (msg, rinfo) => {
    console.log(`Resource RX from ${rinfo.address}:${rinfo.port} -> ${msg.toString('hex')}`);
    client.close();
});

client.on('listening', () => {
    const address = client.address();
    console.log(`Test Listening on ${address.address}:${address.port}`);
});

client.bind();

// VISCA Inquiry: CAM_PowerInq (81 09 04 00 FF)
const payload = Buffer.from([0x81, 0x09, 0x04, 0x00, 0xFF]);

// Wrap in Sony Header (Seq 1)
// Header: 01 00 (Type) | 00 05 (Len) | 00 00 00 01 (Seq)
const header = Buffer.from([0x01, 0x00, 0x00, 0x05, 0x00, 0x00, 0x00, 0x01]);
const packet = Buffer.concat([header, payload]);

console.log(`Sending Test Packet to ${CAMERA_IP}:${PORT}...`);
client.send(packet, PORT, CAMERA_IP, (err) => {
    if (err) console.error(err);
    else console.log("Packet sent.");
});
