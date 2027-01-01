/*
 * Redundant pair of js-controller: on the slave the instance is loaded, but it must not connect to a device before its
 * host is the master (`adapter.redundancy.whenActive()`). No js-controller is started: the base class `Adapter` is
 * replaced by a small one, the rest is the real code of the adapter and of `@iobroker/modbus`.
 */
import assert from 'node:assert';
import { EventEmitter } from 'node:events';
import Module from 'node:module';
import { createServer, type AddressInfo, type Server, type Socket } from 'node:net';
import { join } from 'node:path';

interface Redundancy {
    whenActive: () => Promise<void>;
}

interface TestOptions {
    config: Record<string, any>;
    redundancy?: Redundancy;
    ready: () => Promise<void>;
    unload: (callback: () => void) => void;
}

/** The part of the class `Adapter` that is used by a master */
class TestAdapter extends EventEmitter {
    namespace = 'modbus.0';
    common = { loglevel: 'info' };
    config: Record<string, any>;
    redundancy?: Redundancy;
    objects: Record<string, any> = {};
    states: Record<string, any> = {};
    subscribed: string[] = [];
    errors: string[] = [];
    sent: any[] = [];
    log = {
        level: 'info',
        silly: (): void => {},
        debug: (): void => {},
        info: (): void => {},
        warn: (text: string): void => void this.errors.push(text),
        error: (text: string): void => void this.errors.push(text),
    };
    // the real options are the last ones given to the constructor of the library
    constructor(public options: TestOptions) {
        super();
        this.config = options.config;
        this.redundancy = options.redundancy;
    }
    #id(id: string): string {
        return id.startsWith(`${this.namespace}.`) ? id : `${this.namespace}.${id}`;
    }
    getObjectAsync(id: string): Promise<any> {
        return Promise.resolve(this.objects[this.#id(id)] || null);
    }
    getForeignObjectAsync(id: string): Promise<any> {
        return Promise.resolve(this.objects[id] || null);
    }
    getForeignObjects(): Promise<any> {
        return Promise.resolve({ ...this.objects });
    }
    setObject(id: string, obj: any): Promise<void> {
        this.objects[this.#id(id)] = obj;
        return Promise.resolve();
    }
    setObjectAsync = this.setObject;
    setObjectNotExistsAsync = this.setObject;
    extendObjectAsync = this.setObject;
    setForeignObjectAsync(id: string, obj: any): Promise<void> {
        this.objects[id] = obj;
        return Promise.resolve();
    }
    delObjectAsync(id: string): Promise<void> {
        delete this.objects[this.#id(id)];
        return Promise.resolve();
    }
    setState(id: string, val: any, ack?: any, cb?: () => void): Promise<void> {
        this.states[this.#id(id)] = val && typeof val === 'object' ? val.val : val;
        (typeof ack === 'function' ? ack : cb)?.();
        return Promise.resolve();
    }
    setStateAsync = this.setState;
    getStateAsync(): Promise<null> {
        return Promise.resolve(null);
    }
    getStatesAsync(): Promise<Record<string, never>> {
        return Promise.resolve({});
    }
    getForeignStatesAsync = this.getStatesAsync;
    subscribeStates(pattern: string): void {
        this.subscribed.push(pattern);
    }
    sendTo(...args: any[]): void {
        this.sent.push(args);
    }
    setTimeout = (cb: () => void, ms: number): NodeJS.Timeout => setTimeout(cb, ms);
    clearTimeout = (timer: NodeJS.Timeout): void => clearTimeout(timer);
    terminate(): void {}
}

const wait = (ms: number): Promise<void> => new Promise(resolve => setTimeout(resolve, ms));

describe('modbus - redundant pair of js-controller', function () {
    this.timeout(10_000);
    const loader = Module as unknown as { _load: (request: string, ...args: any[]) => any };
    const originalLoad = loader._load;
    let createAdapter: (options: any) => any;
    let server: Server;
    let sockets: Socket[] = [];
    let adapter: any;

    before(function () {
        this.timeout(20_000);
        loader._load = function (request: string, ...args: any[]): any {
            return request === '@iobroker/adapter-core'
                ? { Adapter: TestAdapter, EXIT_CODES: {} }
                : originalLoad.call(this, request, ...args);
        };
        try {
            // eslint-disable-next-line @typescript-eslint/no-require-imports
            createAdapter = require('../src/main');
        } finally {
            loader._load = originalLoad;
        }
    });

    beforeEach(async () => {
        sockets = [];
        server = createServer(socket => {
            sockets.push(socket);
            socket.on('error', () => {});
            socket.on('data', frame => {
                // answer every read with the value 42
                const quantity = frame.readUInt16BE(10);
                const response = Buffer.alloc(9 + quantity * 2);
                frame.copy(response, 0, 0, 8);
                response.writeUInt16BE(3 + quantity * 2, 4);
                response[8] = quantity * 2;
                for (let i = 0; i < quantity; i++) {
                    response.writeUInt16BE(42, 9 + i * 2);
                }
                socket.write(response);
            });
        });
        await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
    });

    afterEach(async () => {
        await new Promise<void>(resolve => adapter.options.unload(resolve));
        sockets.forEach(socket => socket.destroy());
        await new Promise(resolve => server.close(resolve));
    });

    function create(redundancy?: Redundancy): any {
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const params = require(join(__dirname, '../io-package.json')).native.params;
        adapter = createAdapter({
            redundancy,
            config: {
                params: { ...params, host: '127.0.0.1', port: (server.address() as AddressInfo).port, poll: 200 },
                coils: [],
                disInputs: [],
                inputRegs: [],
                holdingRegs: [
                    { _address: 40006, name: 'test', type: 'uint16be', len: 1, factor: 1, offset: 0, poll: true },
                ],
            },
        });
        return adapter;
    }

    async function waitForValue(): Promise<void> {
        for (let i = 0; i < 100 && !Object.values(adapter.states).includes(42); i++) {
            await wait(20);
        }
        assert.ok(Object.values(adapter.states).includes(42), `no value: ${adapter.errors.join('; ')}`);
    }

    it('connects at once without a redundant pair', async () => {
        await create().options.ready();
        await waitForValue();
        assert.strictEqual(sockets.length, 1);
    });

    it('does not connect before the host is the master', async () => {
        let activate!: () => void;
        const active = new Promise<void>(resolve => (activate = resolve));
        const ready = create({ whenActive: () => active }).options.ready();
        await wait(300);
        assert.strictEqual(sockets.length, 0);
        assert.deepStrictEqual(adapter.states, {});
        assert.deepStrictEqual(adapter.objects, {});

        // the device detection of the admin page
        await adapter.processMessage({
            command: 'readRegisters',
            from: 'system.adapter.admin.0',
            callback: {},
            message: { reads: [{ registerType: 'holdingRegs', address: 5, len: 1 }] },
        });
        assert.deepStrictEqual(adapter.sent[0][2], { error: 'Not connected to the device' });

        activate();
        await ready;
        await waitForValue();
        assert.strictEqual(sockets.length, 1);
    });

    it('can be stopped while it waits', async () => {
        void create({ whenActive: () => new Promise<void>(() => {}) }).options.ready();
        await wait(50);
        await new Promise<void>(resolve => adapter.options.unload(resolve));
        assert.strictEqual(sockets.length, 0);
        assert.deepStrictEqual(adapter.errors, []);
    });

    it('allows other settings of the serial port on the second host', () => {
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const { common, native } = require(join(__dirname, '../io-package.json'));
        // "Select device by": the port comes either from `comName` or from `comDeviceId`
        for (const path of ['params.comName', 'params.comDeviceId']) {
            assert.ok(common.redundancy.hostSpecific.includes(path), `${path} is missing`);
            assert.ok(path.split('.')[1] in native.params);
        }
    });
});
