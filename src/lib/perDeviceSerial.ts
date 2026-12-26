/**
 * Modbus RTU master transport for one serial bus with devices that use different serial settings
 * (baud rate, parity, data bits, stop bits), e.g. a wallbox at 19200 8E1 and a weather station at 4800 8N1.
 *
 * The transport of `@iobroker/modbus` opens the port once with the global settings. This one keeps the same
 * framing and events, but before each request it compares the settings of the addressed unit with the settings
 * the port is open with. If they differ, it reopens the port with the unit's settings and waits the Modbus
 * inter-frame gap (3.5 character times) before it sends.
 *
 * This works because the client core sends one request at a time and waits for its answer or timeout, and because
 * on RS485 only the master starts a transmission. The other devices see a frame at a foreign rate as noise and
 * drop it (wrong CRC or framing).
 *
 * The transport replaces the one of the library only when at least one device has its own serial settings, see
 * `installPerDeviceSerialTransport`. It uses library internals (deep imports), checked by the unit tests.
 */
import ModbusClientCore from '@iobroker/modbus/build/lib/modbus/modbus-client-core';
import crc16modbus from '@iobroker/modbus/build/lib/crc16modbus';
import { logFrame } from '@iobroker/modbus/build/lib/modbus/frameLog';

export type Parity = 'none' | 'even' | 'odd' | 'mark' | 'space';
export type DataBits = 5 | 6 | 7 | 8;
export type StopBits = 1 | 1.5 | 2;

export interface SerialSettings {
    baudRate: number;
    dataBits: DataBits;
    stopBits: StopBits;
    parity: Parity;
}

/** Serial settings of one device; a missing field means: the global setting */
export type SerialOverride = Partial<SerialSettings>;

/** Serial settings per unit ID */
export interface DeviceSerialMap {
    [unitId: number]: SerialOverride;
}

/** The part of a `serialport` SerialPort that this transport uses */
export interface PortLike {
    on(event: 'open' | 'close', listener: () => void): unknown;
    on(event: 'data', listener: (data: Buffer) => void): unknown;
    on(event: 'error', listener: (err: Error) => void): unknown;
    write(data: Buffer, callback?: (err?: Error | null) => void): unknown;
    close(callback?: (err?: Error | null) => void): unknown;
}

/** Opens a port with the given settings, like `new SerialPort(options)` */
export type PortFactory = (options: { path: string } & SerialSettings) => PortLike;

/** Options the master of `@iobroker/modbus` passes to the serial transport */
export interface SerialClientOptions {
    serial: {
        portName: string;
        baudRate?: number;
        dataBits?: DataBits;
        stopBits?: StopBits;
        parity?: Parity;
    };
    unitId?: number;
    logger: ioBroker.Logger;
    timeout?: number;
    deviceTimeouts?: { [unitId: number]: { timeout?: number; waitTime?: number } };
}

const PARITIES: Parity[] = ['none', 'even', 'odd', 'mark', 'space'];
const DATA_BITS: DataBits[] = [5, 6, 7, 8];
const STOP_BITS: StopBits[] = [1, 1.5, 2];

/**
 * Settings of the transports of this process, set by the adapter before the master starts. Keyed by the port:
 * in compact mode several instances share the process, but never a port.
 */
const shared: { byPort: Map<string, DeviceSerialMap>; portFactory?: PortFactory } = { byPort: new Map() };

/**
 * Set the per-device serial settings of one serial port.
 *
 * @param portName the port as the master opens it, e.g. `/dev/ttyUSB0`
 * @param deviceSerial serial settings per unit ID
 */
export function configurePerDeviceSerial(portName: string, deviceSerial: DeviceSerialMap): void {
    shared.byPort.set(portName, deviceSerial);
}

/**
 * For tests: open ports with this factory instead of `serialport`.
 *
 * @param portFactory opens a port; `undefined`: `new SerialPort()` of the `serialport` package
 */
export function setPortFactory(portFactory: PortFactory | undefined): void {
    shared.portFactory = portFactory;
}

/**
 * Read the serial fields of the per-device settings (`native.deviceTimeouts`). Invalid or empty values are left
 * out, so that the global setting applies. Devices without a valid serial field are not in the result.
 *
 * @param raw `native.deviceTimeouts`: `{ [deviceId]: { timeout?, waitTime?, baudRate?, parity?, dataBits?, stopBits? } }`
 */
export function parseDeviceSerial(raw: unknown): DeviceSerialMap {
    const result: DeviceSerialMap = {};
    if (!raw || typeof raw !== 'object') {
        return result;
    }
    for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
        const id = Number(key);
        if (!Number.isInteger(id) || id < 0 || id > 255 || !value || typeof value !== 'object') {
            continue;
        }
        const entry = value as Record<string, unknown>;
        const override: SerialOverride = {};
        const baudRate = Number(entry.baudRate);
        if (entry.baudRate !== '' && entry.baudRate != null && Number.isInteger(baudRate) && baudRate > 0) {
            override.baudRate = baudRate;
        }
        if (PARITIES.includes(entry.parity as Parity)) {
            override.parity = entry.parity as Parity;
        }
        const dataBits = Number(entry.dataBits);
        if (entry.dataBits != null && DATA_BITS.includes(dataBits as DataBits)) {
            override.dataBits = dataBits as DataBits;
        }
        const stopBits = Number(entry.stopBits);
        if (entry.stopBits != null && STOP_BITS.includes(stopBits as StopBits)) {
            override.stopBits = stopBits as StopBits;
        }
        if (Object.keys(override).length) {
            result[id] = override;
        }
    }
    return result;
}

/** Short text of serial settings for the log, e.g. `4800 8N1` */
export function describeSettings(s: SerialSettings): string {
    return `${s.baudRate} ${s.dataBits}${s.parity[0].toUpperCase()}${s.stopBits}`;
}

function sameSettings(a: SerialSettings | null, b: SerialSettings): boolean {
    return (
        !!a &&
        a.baudRate === b.baudRate &&
        a.dataBits === b.dataBits &&
        a.stopBits === b.stopBits &&
        a.parity === b.parity
    );
}

/**
 * The Modbus RTU silent interval between frames: 3.5 character times, fixed 1.75 ms above 19200 baud (spec), plus
 * 1 ms for timer granularity.
 *
 * @param s the serial settings
 */
export function interFrameGapMs(s: SerialSettings): number {
    if (s.baudRate > 19200) {
        return 1.75 + 1;
    }
    const bitsPerChar = 1 + s.dataBits + (s.parity === 'none' ? 0 : 1) + s.stopBits;
    return (3.5 * bitsPerChar * 1000) / s.baudRate + 1;
}

function buildFrame(unitId: number, pdu: Buffer): Buffer {
    const body = Buffer.concat([Buffer.from([unitId & 0xff]), pdu]);
    const crc = Buffer.alloc(2);
    crc.writeUInt16LE(crc16modbus(body), 0);
    return Buffer.concat([body, crc]);
}

const sleep = (ms: number): Promise<void> => new Promise(resolve => setTimeout(resolve, ms));

/** Serial Modbus RTU client that switches the serial settings per addressed unit */
export class PerDeviceSerialClient extends ModbusClientCore {
    private buffer = Buffer.alloc(0);
    /** The open (or opening) port, `null` when closed */
    private port: PortLike | null = null;
    /** The settings `port` is open with */
    private active: SerialSettings | null = null;
    /** Ports closed only to reopen them with other settings: their `close` event is not a lost connection */
    private readonly discarded = new WeakSet<PortLike>();
    /** Ports that reached 'open': only these can be closed, `serialport` refuses to close a port that is opening */
    private readonly openedPorts = new WeakSet<PortLike>();
    /** Resolves when the device is free: the last port that was given up has closed */
    private released: Promise<void> = Promise.resolve();
    /** Sends one after another, also while a port is reopened */
    private sending: Promise<void> = Promise.resolve();
    /**
     * A connection is being opened: the constructor and the master both call `connect()` before `serialport` is
     * loaded, and a second port on the same device would fail with "Cannot lock port"
     */
    private connecting = false;
    /** Counts `close()` calls: a port that is still being opened when `close()` comes is not opened any more */
    private generation = 0;
    private readonly unitId: number;
    private readonly portName: string;
    private readonly defaults: SerialSettings;
    private readonly overrides: DeviceSerialMap;
    private readonly factory: Promise<PortFactory>;

    public constructor(options: SerialClientOptions) {
        super(options);
        this.setState('init');
        // as the transport of the library: without a default unit (several device IDs) unit 1
        this.unitId = options.unitId || 1;
        this.portName = options.serial.portName;
        this.defaults = {
            baudRate: options.serial.baudRate || 9600,
            dataBits: options.serial.dataBits || 8,
            stopBits: options.serial.stopBits || 1,
            parity: options.serial.parity || 'none',
        };
        this.overrides = shared.byPort.get(this.portName) || {};
        this.factory = shared.portFactory
            ? Promise.resolve(shared.portFactory)
            : import('serialport').then(sp => (o: { path: string } & SerialSettings) => new sp.SerialPort(o));
        this.on('send', (pdu: Buffer, unitId?: number) => {
            this.sending = this.sending.then(() => this.send(pdu, unitId));
        });
        // connect once serialport is loaded, unless close() came first
        const generation = this.generation;
        void this.factory.then(() => generation === this.generation && this.connect());
    }

    /** The serial settings for a unit: its own fields over the global settings */
    public settingsFor(unitId: number): SerialSettings {
        return { ...this.defaults, ...(this.overrides[unitId] || {}) };
    }

    /** Open the port with the settings of the default unit, if it is not open */
    public connect(): void {
        if (this.port || this.connecting) {
            return;
        }
        if (!this.portName) {
            throw new Error('No portname.');
        }
        this.setState('connect');
        this.buffer = Buffer.alloc(0);
        const settings = this.settingsFor(this.unitId);
        this.log.debug(`connect to serial ${this.portName} with ${describeSettings(settings)}`);
        this.connecting = true;
        this.openPort(settings)
            .then(
                () => {
                    this.emit('connect');
                    this.setState('ready');
                },
                // reported by the error listener
                () => {},
            )
            .finally(() => (this.connecting = false));
    }

    public reconnect(): void {}

    public close(): void {
        this.generation++;
        const port = this.port;
        this.port = null;
        this.active = null;
        // a port that is still opening is closed by its 'open' handler, as the generation changed
        if (port && this.openedPorts.has(port)) {
            void this.release(port, false);
        }
    }

    /** Close an open port; `quiet`: without reporting a lost connection (a switch or a port nobody wants) */
    private release(port: PortLike, quiet: boolean): Promise<void> {
        if (quiet) {
            this.discarded.add(port);
        }
        this.released = new Promise<void>(resolve => port.close(() => resolve()));
        return this.released;
    }

    /**
     * Open the port. `generation` is the one of the request that wants it: after a `close()` in between, no port
     * is opened, and one that is opening is closed again as soon as it is open.
     */
    private openPort(settings: SerialSettings, generation = this.generation): Promise<void> {
        return this.factory.then(async factory => {
            // a port given up just before may still hold the device ("Cannot lock port")
            await this.released;
            if (generation !== this.generation) {
                throw new Error('closed while connecting');
            }
            return new Promise<void>((resolve, reject) => {
                let opened = false;
                const port = factory({ path: this.portName, ...settings });
                this.port = port;
                this.active = settings;
                port.on('open', () => {
                    opened = true;
                    this.openedPorts.add(port);
                    if (generation !== this.generation) {
                        if (this.port === port) {
                            this.port = null;
                            this.active = null;
                        }
                        void this.release(port, true);
                        reject(new Error('closed while connecting'));
                        return;
                    }
                    resolve();
                });
                port.on('error', (err: Error) => {
                    if (!opened) {
                        // not opened: forget it, so that the next connect() opens a new port
                        this.discarded.add(port);
                        if (this.port === port) {
                            this.port = null;
                            this.active = null;
                        }
                        reject(err);
                        if (generation === this.generation) {
                            this.emit('error', err);
                        }
                        return;
                    }
                    if (!this.discarded.has(port)) {
                        this.emit('error', err);
                    }
                });
                port.on('data', (data: Buffer) => {
                    if (port === this.port) {
                        this.onSerialData(data);
                    }
                });
                port.on('close', () => this.onPortClosed(port));
            });
        });
    }

    private onPortClosed(port: PortLike): void {
        if (this.discarded.has(port)) {
            return;
        }
        if (this.port === port) {
            this.port = null;
            this.active = null;
        }
        // Discard any half-received frame so a reconnect starts clean (issue #594)
        this.buffer = Buffer.alloc(0);
        this.emit('close');
        this.setState('closed');
    }

    /** Close the port without reporting a lost connection, and open it again with other settings */
    private async switchTo(settings: SerialSettings, generation: number): Promise<void> {
        const old = this.port;
        if (old) {
            await this.release(old, true);
        }
        this.buffer = Buffer.alloc(0);
        await this.openPort(settings, generation);
        await sleep(interFrameGapMs(settings));
    }

    private async send(pdu: Buffer, unitId?: number): Promise<void> {
        const unit = (unitId === undefined ? this.unitId : unitId) || 0;
        if (!this.port) {
            // as the transport of the library: start a connection, the request times out
            this.connect();
            return;
        }
        const generation = this.generation;
        const wanted = this.settingsFor(unit);
        if (!sameSettings(this.active, wanted)) {
            this.log.debug(
                `[DevID_${unit}] switch serial ${this.active ? describeSettings(this.active) : '-'} -> ${describeSettings(wanted)}`,
            );
            try {
                await this.switchTo(wanted, generation);
            } catch (err) {
                if (generation !== this.generation) {
                    // closed on purpose while switching: the request times out, the master reconnects
                    return;
                }
                // the port could not be reopened: the master reconnects
                this.port = null;
                this.active = null;
                this.log.error(`Cannot reopen ${this.portName} with ${describeSettings(wanted)}: ${err}`);
                this.emit('close');
                this.setState('closed');
                return;
            }
        }
        const frame = buildFrame(unit, pdu);
        logFrame(this.log, 'req', frame, { rtu: true });
        this.port?.write(frame, err => err && this.emit('error', err));
    }

    /** RTU framing as in the transport of the library: unit, function code, data, CRC */
    private onSerialData(data: Buffer): void {
        this.buffer = Buffer.concat([this.buffer, data]);
        while (this.buffer.length > 4) {
            let pdu: Buffer;
            const fc = this.buffer[1];
            if (fc === 5 || fc === 6 || fc === 15 || fc === 16) {
                // unit + FC + 2 bytes address + 2 bytes value or quantity + CRC
                if (this.buffer.length < 8) {
                    break;
                }
                pdu = this.buffer.subarray(0, 8);
            } else if (fc > 0 && fc < 5) {
                // unit + FC + byte count + data + CRC
                const len = this.buffer[2];
                if (this.buffer.length < len + 5) {
                    break;
                }
                pdu = this.buffer.subarray(0, len + 5);
            } else if (fc & 0x80) {
                // exception: unit + FC | 0x80 + exception code + CRC
                pdu = this.buffer.subarray(0, 5);
            } else {
                this.log.error(`unknown function code: 0x${fc.toString(16)}, 0x${this.buffer[2].toString(16)}`);
                logFrame(this.log, 'rsp', this.buffer, { rtu: true });
                this.buffer = Buffer.alloc(0);
                break;
            }
            logFrame(this.log, 'rsp', pdu, { rtu: true });
            if (!crc16modbus(pdu)) {
                // valid: the CRC over the whole frame is 0
                this.emit('data', pdu.subarray(1, pdu.length - 2), pdu[0]);
            } else {
                this.log.error(`Wrong CRC for frame: ${Array.from(pdu).join(',')}`);
                this.buffer = Buffer.alloc(0);
                break;
            }
            this.buffer = this.buffer.subarray(pdu.length);
        }
    }
}

/**
 * Let the master of `@iobroker/modbus` use `PerDeviceSerialClient` for serial connections. The master looks the
 * transport up on its module export when it connects, so this must run before the master is created.
 */
export function installPerDeviceSerialTransport(): void {
    const transport = require('@iobroker/modbus/build/lib/modbus/transports/modbus-client-serial') as {
        default: unknown;
    };
    transport.default = PerDeviceSerialClient;
}
