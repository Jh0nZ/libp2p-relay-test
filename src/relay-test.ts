import { createLibp2p } from 'libp2p';
import { tcp } from '@libp2p/tcp';
import { circuitRelayTransport } from '@libp2p/circuit-relay-v2';
import { yamux } from '@chainsafe/libp2p-yamux';
import { noise } from '@chainsafe/libp2p-noise';
import { identify } from '@libp2p/identify';
import { multiaddr } from '@multiformats/multiaddr';
import { pipe } from 'it-pipe';
import { toString as uint8ArrayToString } from 'uint8arrays/to-string';
import { fromString as uint8ArrayFromString } from 'uint8arrays/from-string';
import * as readline from 'readline';

async function main() {
    const relayAddr = '/ip4/104.131.131.82/tcp/4001/p2p/QmaCpDMGvV2BGHeYERUEnRQAwe3N8SzbUtfsmvsqQLuvuJ';
    const node = await createLibp2p({
        addresses: { listen: ['/ip4/0.0.0.0/tcp/0'] },
        transports: [
            tcp(),
            circuitRelayTransport()
        ],
        streamMuxers: [yamux()],
        connectionEncrypters: [noise()],
        services: {
            identify: identify()
        }
    });

    await node.start();
    console.log('Nodo iniciado.');
    // Conectar al relay gratuito
    try {
        await node.dial(multiaddr(relayAddr));
        console.log('Conectado al relay gratuito.');
    } catch (err) {
        console.error('Error conectando al relay:', err);
    }

    console.log('Lista de multiaddrs:');
    node.getMultiaddrs().forEach((addr, index) => {
        console.log(`${index + 1}: ${addr.toString()}`);
    });
    // Listener para conexiones
    node.addEventListener('connection:open', (event) => {
        console.log(`Conectado a: ${event.detail.remotePeer.toString()}`);
    });
    node.addEventListener('connection:close', (event) => {
        console.log(`Desconectado de: ${event.detail.remotePeer.toString()}`);
    });

    const protocol = '/test/relay/1.0.0';
    node.handle(protocol, async ({ stream, connection }: any) => {
        console.log(`Conectado a ${connection.remotePeer.toString().slice(0, 8)} vía relay!`);
        await pipe(stream, async function* (source) {
            for await (const msg of source) {
                console.log(`Mensaje recibido: ${uint8ArrayToString(msg.subarray())}`);
            }
        });
    });

    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    rl.question('Ingresa el código (multiaddr) del otro nodo: ', async (code) => {
        try {
            const ma = multiaddr(code);
            const conn = await node.dial(ma);
            const stream = await conn.newStream(protocol);
            await pipe([uint8ArrayFromString('¡Conexión exitosa vía relay!')], stream);
            console.log('Conexión establecida!');
        } catch (err) {
            console.error('Error al conectar:', err);
        }
        rl.close();
    });

    process.on('SIGINT', async () => {
        await node.stop();
        console.log('Nodo detenido');
        process.exit(0);
    });
}

main().catch(console.error);