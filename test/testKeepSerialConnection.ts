/*
 * A silent device on a serial bus must not block the others (issue #432).
 * The real master and serial client of the library with a fake port: no serial port, no js-controller.
 */
import assert from 'node:assert';
import { Master } from '@iobroker/modbus/build/lib/Master';
import { keepSerialConnection } from '../src/lib/keepSerialConnection';

const TIMEOUT = 60;

/** Start a master with the devices 1 and 2. `answer` returns the delay of an answer in ms, `undefined`: silent */
async function startMaster(
    answer: (unit: number, address: number) => number | undefined,
    cyclicWrite = false,
): Promise<{ master: Master; client: any; requests: number[][]; closed: () => boolean }> {
    const noLog = (): void => {};
    const objects: Record<string, unknown> = {};
    const devices: Record<number, unknown> = {};
    for (const deviceId of [1, 2]) {
        const register = { id: `dev${deviceId}`, deviceId, address: 0, len: 1, type: 'uint16be', factor: 1, offset: 0 };
        const fullId = `modbus.0.dev${deviceId}`;
        objects[fullId] = { native: { ...register, regType: 'holdingRegs', poll: true } };
        const none = { deviceId, config: [], blocks: [] };
        devices[deviceId] = {
            disInputs: none,
            coils: none,
            inputRegs: none,
            holdingRegs: {
                deviceId,
                config: [{ ...register, fullId }],
                blocks: [{ start: 0, count: 1, startIndex: 0, endIndex: 1 }],
                cyclicWrite: cyclicWrite && deviceId === 1 ? [fullId] : [],
            },
        };
    }
    const adapter = {
        log: { silly: noLog, debug: noLog, info: noLog, warn: noLog, error: noLog },
        namespace: 'modbus.0',
        setTimeout,
        clearTimeout,
        getStatesAsync: () => Promise.resolve({}),
        getStateAsync: () => Promise.resolve({ val: 1 }),
        setState: () => Promise.resolve(),
    };
    const config = {
        type: 'serial',
        serial: { comName: '/dev/fake' },
        multiDeviceId: true,
        timeout: TIMEOUT,
        poll: 50,
        recon: 100,
        maxBlock: 100,
        keepAliveInterval: 0,
    };
    const master = new Master({ objects, devices, config } as any, adapter as any);
    keepSerialConnection(master);

    const client = (master as any).modbusClient;
    const requests: number[][] = [];
    let isClosed = false;
    client.serialPort = {
        write: (frame: Buffer): void => {
            const [unit, fc, , address] = frame;
            requests.push([unit, fc]);
            const delay = answer(unit, address);
            if (delay !== undefined) {
                // the value of a register is its address
                setTimeout(() => client.emit('data', Buffer.from([fc, 2, 0, address]), unit), delay);
            }
        },
        close: () => (isClosed = true),
    };
    await client.ready;
    client.emit('connect');
    client.setState('ready');
    return { master, client, requests, closed: () => isClosed };
}

const sleep = (ms: number): Promise<void> => new Promise(resolve => setTimeout(resolve, ms));

describe('silent device on a serial bus (issue #432)', () => {
    for (const [silent, alive] of [
        [1, 2],
        [2, 1],
    ]) {
        it(`polls device ${alive} while device ${silent} does not answer`, async () => {
            const { master, requests, closed } = await startMaster(unit => (unit === alive ? 1 : undefined));
            await sleep(1400);
            assert.ok(requests.filter(r => r[0] === alive).length >= 4, JSON.stringify(requests));
            assert.strictEqual(closed(), false, 'the port was closed');
            master.close();
        });
    }

    it('polls device 2 while a cyclic write to device 1 times out', async () => {
        const { master, requests, closed } = await startMaster(unit => (unit === 2 ? 1 : undefined), true);
        await sleep(1400);
        assert.ok(requests.some(r => r[0] === 1 && r[1] !== 3), 'nothing was written');
        assert.ok(requests.filter(r => r[0] === 2).length >= 3, JSON.stringify(requests));
        assert.strictEqual(closed(), false, 'the port was closed');
        master.close();
    });

    it('reconnects if no device answers, and then polls every device again', async () => {
        const { master, client, requests, closed } = await startMaster(() => undefined);
        // the master must not open a real port
        client.connect = () => {};
        await sleep(1400);
        assert.strictEqual(closed(), true, 'the port was not closed');
        assert.ok(requests.some(r => r[0] === 2));
        client.emit('connect');
        assert.strictEqual(client.silentUnits.size, 0);
        master.close();
    });

    it('does not take a late answer for the next request to the same device', async () => {
        const { master, client } = await startMaster((_unit, address) => (address === 7 ? TIMEOUT + 30 : 40));
        const late = client.readHoldingRegisters(1, 7, 1);
        const next = client.readHoldingRegisters(1, 8, 1);
        await assert.rejects(late, /timeout/);
        assert.deepStrictEqual(Array.from((await next).register), [8]);
        master.close();
    });
});
