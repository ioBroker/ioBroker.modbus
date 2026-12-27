/** Pause after a timeout. RTU has no transaction ID: an answer that comes late is dropped in this time */
const PAUSE_MS = 100;

/** Private parts of the master of `@iobroker/modbus` used here */
interface SerialMaster {
    keepConnectionOnTimeout: boolean;
    modbusClient?: {
        keepConnectionOnTimeout: boolean;
        silentUnits: Set<number>;
        on(event: 'requestTimeout' | 'connect', listener: () => void): unknown;
        inState(state: string): boolean;
        setState(state: string): void;
    };
}

/**
 * A device that does not answer must not block the other devices on the serial bus (issue #432): a timeout fails
 * only its request and the port stays open. The library offers this only over TCP, SSL and UDP. Over serial it
 * reconnects and starts again at the first device, so the devices behind a silent one are never polled.
 *
 * @param master the master of `@iobroker/modbus` with a serial connection
 */
export function keepSerialConnection(master: unknown): void {
    const serialMaster = master as SerialMaster;
    const client = serialMaster.modbusClient;
    if (!client) {
        return;
    }
    serialMaster.keepConnectionOnTimeout = true;
    client.keepConnectionOnTimeout = true;
    client.on('requestTimeout', () => {
        // no request is sent in this state; a reconnect in the meantime changes it
        client.setState('init');
        setTimeout(() => client.inState('init') && client.setState('ready'), PAUSE_MS);
    });
    // If no device answers, the master reconnects. Then every device gets a new chance: otherwise the first timeout
    // would reconnect again, and a device that is back would not be polled
    client.on('connect', () => client.silentUnits.clear());
}
