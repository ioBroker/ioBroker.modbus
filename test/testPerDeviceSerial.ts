/*
 * Unit tests of the per-device serial transport (src/lib/perDeviceSerial.ts) on a simulated RS485 bus:
 * a fake port answers for a device only while it is open with exactly the serial settings of that device,
 * as real hardware does. No serial port, no js-controller.
 */
import assert from 'node:assert';
import { EventEmitter } from 'node:events';
import crc16modbus from '@iobroker/modbus/build/lib/crc16modbus';
import {
    PerDeviceSerialClient,
    type PortLike,
    type SerialSettings,
    configurePerDeviceSerial,
    installPerDeviceSerialTransport,
    interFrameGapMs,
    parseDeviceSerial,
    setPortFactory,
} from '../src/lib/perDeviceSerial';

interface FakeDevice {
    settings: SerialSettings;
    /** holding registers by address */
    registers: Record<number, number>;
}

const WALLBOX: SerialSettings = { baudRate: 19200, dataBits: 8, stopBits: 1, parity: 'even' };
const STATION: SerialSettings = { baudRate: 4800, dataBits: 8, stopBits: 1, parity: 'none' };

function frameWithCrc(bytes: number[]): Buffer {
    const body = Buffer.from(bytes);
    const crc = Buffer.alloc(2);
    crc.writeUInt16LE(crc16modbus(body), 0);
    return Buffer.concat([body, crc]);
}

/** A simulated bus: records every opened port and answers FC 3 for the devices whose settings match */
class FakeBus {
    public opened: SerialSettings[] = [];
    public writes: { unit: number; settings: SerialSettings }[] = [];
    public open = 0;
    /** called with every new port, before it opens: lets a test close the client at that moment */
    public onCreate?: (count: number) => void;
    /** the next open fails as with a port that another process holds */
    public failNextOpen = false;
    public constructor(private readonly devices: Record<number, FakeDevice>) {}

    public factory = (options: { path: string } & SerialSettings): PortLike => {
        const settings: SerialSettings = {
            baudRate: options.baudRate,
            dataBits: options.dataBits,
            stopBits: options.stopBits,
            parity: options.parity,
        };
        this.opened.push(settings);
        const port = new EventEmitter() as EventEmitter & PortLike;
        // as serialport: the port opens asynchronously, and a second open of the device fails
        let isOpen = false;
        const fail = this.failNextOpen || this.open > 0;
        this.failNextOpen = false;
        setImmediate(() => {
            if (fail) {
                port.emit('error', new Error('Error Resource temporarily unavailable Cannot lock port'));
                return;
            }
            isOpen = true;
            this.open++;
            port.emit('open');
        });
        this.onCreate?.(this.opened.length);
        port.write = (frame: Buffer, cb?: (err?: Error | null) => void): boolean => {
            assert.ok(isOpen, 'write to a closed port');
            assert.strictEqual(crc16modbus(frame), 0, 'request with wrong CRC');
            const unit = frame[0];
            this.writes.push({ unit, settings });
            cb?.(null);
            const device = this.devices[unit];
            const same =
                device &&
                device.settings.baudRate === settings.baudRate &&
                device.settings.parity === settings.parity &&
                device.settings.dataBits === settings.dataBits &&
                device.settings.stopBits === settings.stopBits;
            if (same && frame[1] === 3) {
                const start = frame.readUInt16BE(2);
                const quantity = frame.readUInt16BE(4);
                const data: number[] = [];
                for (let i = 0; i < quantity; i++) {
                    const value = device.registers[start + i] ?? 0;
                    data.push(value >> 8, value & 0xff);
                }
                const answer = frameWithCrc([unit, 3, data.length, ...data]);
                // answer in two pieces, as a serial port delivers it
                setImmediate(() => {
                    port.emit('data', answer.subarray(0, 3));
                    setImmediate(() => port.emit('data', answer.subarray(3)));
                });
            }
            return true;
        };
        port.close = (cb?: (err?: Error | null) => void): boolean => {
            if (!isOpen) {
                // as serialport: closing a port that is still opening fails, and the port opens anyway
                const err = new Error('Port is not open');
                cb ? setImmediate(() => cb(err)) : setImmediate(() => port.emit('error', err));
                return false;
            }
            isOpen = false;
            this.open--;
            setImmediate(() => {
                port.emit('close');
                cb?.(null);
            });
            return true;
        };
        return port;
    };
}

const logger = {
    silly: (): void => {},
    debug: (): void => {},
    info: (): void => {},
    warn: (): void => {},
    error: (): void => {},
    level: 'info',
} as unknown as ioBroker.Logger;

function createClient(bus: FakeBus, portName: string, defaults: SerialSettings): PerDeviceSerialClient {
    setPortFactory(bus.factory);
    return new PerDeviceSerialClient({
        serial: { portName, ...defaults },
        logger,
        timeout: 300,
    });
}

function whenReady(client: PerDeviceSerialClient): Promise<void> {
    return new Promise(resolve => client.once('newState_ready', () => resolve()));
}

describe('per-device serial transport', () => {
    after(() => setPortFactory(undefined));

    describe('parseDeviceSerial', () => {
        it('takes valid serial fields and ignores timeouts and invalid values', () => {
            const map = parseDeviceSerial({
                1: { timeout: 1000, baudRate: 19200, parity: 'even' },
                2: { baudRate: '4800', parity: 'none', dataBits: '8', stopBits: 1 },
                3: { timeout: 500, waitTime: 10 },
                4: { baudRate: 'fast', parity: 'sometimes', dataBits: 9, stopBits: 3 },
                5: { baudRate: '' },
                x: { baudRate: 9600 },
            });
            assert.deepStrictEqual(map, {
                1: { baudRate: 19200, parity: 'even' },
                2: { baudRate: 4800, parity: 'none', dataBits: 8, stopBits: 1 },
            });
        });

        it('returns an empty map without settings', () => {
            assert.deepStrictEqual(parseDeviceSerial(undefined), {});
            assert.deepStrictEqual(parseDeviceSerial('nonsense'), {});
        });
    });

    describe('interFrameGapMs', () => {
        it('is 3.5 character times plus 1 ms, and fixed above 19200 baud', () => {
            // 4800 8N1: 10 bits per character
            assert.strictEqual(interFrameGapMs(STATION).toFixed(3), (35000 / 4800 + 1).toFixed(3));
            // 19200 8E1: 11 bits per character
            assert.strictEqual(interFrameGapMs(WALLBOX).toFixed(3), (38500 / 19200 + 1).toFixed(3));
            assert.strictEqual(interFrameGapMs({ ...STATION, baudRate: 115200 }), 2.75);
        });
    });

    describe('client', () => {
        it('switches the settings per device and reads both devices on one bus', async () => {
            const bus = new FakeBus({
                1: { settings: WALLBOX, registers: { 4: 0x0102 } },
                2: { settings: STATION, registers: { 505: 214, 504: 574 } },
            });
            configurePerDeviceSerial('/dev/fake-mixed', { 2: { baudRate: 4800, parity: 'none' } });
            const client = createClient(bus, '/dev/fake-mixed', WALLBOX);
            const closes: number[] = [];
            client.on('close', () => closes.push(1));
            await whenReady(client);

            for (let round = 0; round < 3; round++) {
                const wallbox = await client.readHoldingRegisters(1, 4, 1);
                assert.deepStrictEqual(Array.from(wallbox.register), [0x0102]);
                const station = await client.readHoldingRegisters(2, 504, 2);
                assert.deepStrictEqual(Array.from(station.register), [574, 214]);
            }

            // every request went out with the settings of its device
            for (const w of bus.writes) {
                assert.deepStrictEqual(w.settings, w.unit === 1 ? WALLBOX : STATION);
            }
            assert.strictEqual(bus.writes.length, 6);
            // a switch is not a lost connection
            assert.deepStrictEqual(closes, []);
            client.close();
        });

        it('does not reopen the port while the settings stay the same', async () => {
            const bus = new FakeBus({
                1: { settings: STATION, registers: { 0: 7 } },
                2: { settings: STATION, registers: { 0: 8 } },
            });
            // device 2 has its own entry, but with the global values
            configurePerDeviceSerial('/dev/fake-same', { 2: { baudRate: 4800 } });
            const client = createClient(bus, '/dev/fake-same', STATION);
            await whenReady(client);
            assert.deepStrictEqual(Array.from((await client.readHoldingRegisters(1, 0, 1)).register), [7]);
            assert.deepStrictEqual(Array.from((await client.readHoldingRegisters(2, 0, 1)).register), [8]);
            assert.strictEqual(bus.opened.length, 1);
            client.close();
        });

        it('uses the global settings on a port without per-device settings', async () => {
            const bus = new FakeBus({ 2: { settings: STATION, registers: { 0: 9 } } });
            const client = createClient(bus, '/dev/fake-other', STATION);
            await whenReady(client);
            assert.deepStrictEqual(Array.from((await client.readHoldingRegisters(2, 0, 1)).register), [9]);
            assert.deepStrictEqual(bus.opened, [STATION]);
            client.close();
        });

        it('opens one port when connect() is called again before serialport is loaded (master + constructor)', async () => {
            const bus = new FakeBus({ 2: { settings: STATION, registers: { 0: 5 } } });
            const client = createClient(bus, '/dev/fake-twice', STATION);
            // the master calls connect() right after creating the client, as the constructor does
            client.connect();
            client.connect();
            await whenReady(client);
            assert.strictEqual(bus.opened.length, 1);
            assert.deepStrictEqual(Array.from((await client.readHoldingRegisters(2, 0, 1)).register), [5]);
            client.close();
        });

        it('does not open a port when close() comes while connecting', async () => {
            const bus = new FakeBus({});
            const client = createClient(bus, '/dev/fake-early-close', STATION);
            client.close();
            await new Promise(resolve => setTimeout(resolve, 20));
            assert.strictEqual(bus.opened.length, 0);
        });

        it('leaves no port open when close() comes while the port is opening', async () => {
            const bus = new FakeBus({ 2: { settings: STATION, registers: { 0: 9 } } });
            const client = createClient(bus, '/dev/fake-close-opening', STATION);
            bus.onCreate = count => count === 1 && client.close();
            await new Promise(resolve => setTimeout(resolve, 30));
            assert.strictEqual(bus.open, 0, 'the port opened after close() stays open');
            client.connect();
            await whenReady(client);
            assert.deepStrictEqual(Array.from((await client.readHoldingRegisters(2, 0, 1)).register), [9]);
            client.close();
            await new Promise(resolve => setTimeout(resolve, 10));
            assert.strictEqual(bus.open, 0);
        });

        it('leaves no port open when close() comes while switching, and reconnects', async () => {
            const bus = new FakeBus({ 2: { settings: STATION, registers: { 0: 7 } } });
            configurePerDeviceSerial('/dev/fake-close-switch', { 2: STATION });
            const client = createClient(bus, '/dev/fake-close-switch', WALLBOX);
            await whenReady(client);
            // the master closes the client while the request to the station reopens the port
            bus.onCreate = count => count === 2 && client.close();
            await assert.rejects(client.readHoldingRegisters(2, 0, 1));
            await new Promise(resolve => setTimeout(resolve, 30));
            assert.strictEqual(bus.open, 0, 'a port stays open after close()');
            bus.onCreate = undefined;
            client.connect();
            await whenReady(client);
            assert.deepStrictEqual(Array.from((await client.readHoldingRegisters(2, 0, 1)).register), [7]);
            client.close();
        });

        it('connects again after the port could not be opened', async () => {
            const bus = new FakeBus({ 2: { settings: STATION, registers: { 0: 3 } } });
            bus.failNextOpen = true;
            const client = createClient(bus, '/dev/fake-locked', STATION);
            const errors: string[] = [];
            client.on('error', (err: Error) => errors.push(err.message));
            await new Promise(resolve => setTimeout(resolve, 20));
            assert.ok(errors.some(e => e.includes('Cannot lock port')));
            // the reconnect of the master
            client.connect();
            await whenReady(client);
            assert.deepStrictEqual(Array.from((await client.readHoldingRegisters(2, 0, 1)).register), [3]);
            client.close();
        });

        it('reports a closed port when the user closes it', async () => {
            const bus = new FakeBus({});
            const client = createClient(bus, '/dev/fake-close', STATION);
            await whenReady(client);
            const closed = new Promise<void>(resolve => client.once('close', () => resolve()));
            client.close();
            await closed;
            assert.ok(client.inState('closed'));
        });
    });

    describe('installPerDeviceSerialTransport', () => {
        it('makes the master of @iobroker/modbus create this transport', () => {
            // eslint-disable-next-line @typescript-eslint/no-require-imports
            const transport = require('@iobroker/modbus/build/lib/modbus/transports/modbus-client-serial');
            const original = transport.default;
            try {
                installPerDeviceSerialTransport();
                assert.strictEqual(transport.default, PerDeviceSerialClient);
            } finally {
                transport.default = original;
            }
        });
    });
});
