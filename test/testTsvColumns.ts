/*
 * Unit test of the TSV/CSV import of the settings: the columns are found by their names.
 *
 * Run:
 *   npx mocha test/testTsvColumns.ts
 */
import assert from 'node:assert';

interface Field {
    name: string;
    optional?: boolean;
    sanitize?: boolean;
}
type FindTsvColumns = (
    fields: Field[],
    header: unknown[],
) => { positions: number[]; missing: string[]; unknown: { name: string; position: number }[] };

/** Holding registers, as the settings show them. `wfc` came with 9.6.0, the sanitization with 8.1.0 */
const FIELDS: Field[] = [
    ...['_address', 'name', 'type', 'poll', 'cw'].map(name => ({ name })),
    { name: 'wfc', optional: true },
    { name: 'isScale' },
    ...['sanitize', 'sanitizeAction'].map(name => ({ name, sanitize: true })),
];
const CURRENT = FIELDS.map(field => field.name);

describe('modbus - columns of the TSV/CSV import', () => {
    let findTsvColumns: FindTsvColumns;

    before(async () => {
        // src-admin is an ES module outside of the rootDir of the tests, so node loads it and not ts-node
        const file = '../src-admin/src/Components/tsvColumns.ts';
        ({ findTsvColumns } = (await import(file)) as { findTsvColumns: FindTsvColumns });
    });

    it('takes an export of the current version', () => {
        assert.deepStrictEqual(findTsvColumns(FIELDS, CURRENT), {
            positions: CURRENT.map((_name, index) => index),
            missing: [],
            unknown: [],
        });
    });

    it('takes an export of 9.5 and older without "wfc"', () => {
        const header = CURRENT.filter(name => name !== 'wfc');
        const { positions, missing, unknown } = findTsvColumns(FIELDS, header);
        assert.deepStrictEqual({ missing, unknown }, { missing: [], unknown: [] });
        assert.strictEqual(positions[CURRENT.indexOf('wfc')], -1);
        // the columns behind the missing one are not shifted
        assert.strictEqual(positions[CURRENT.indexOf('isScale')], header.indexOf('isScale'));
        assert.strictEqual(positions[CURRENT.indexOf('sanitizeAction')], header.indexOf('sanitizeAction'));
    });

    it('takes an export without the sanitization columns', () => {
        const { missing, unknown } = findTsvColumns(FIELDS, ['_address', 'name', 'type', 'poll', 'cw', 'isScale']);
        assert.deepStrictEqual({ missing, unknown }, { missing: [], unknown: [] });
    });

    it('takes the columns in another order and ignores columns behind the last known one', () => {
        const { positions, missing, unknown } = findTsvColumns(FIELDS, [
            'name',
            ' _address ',
            ...CURRENT.slice(2),
            'x',
        ]);
        assert.deepStrictEqual({ missing, unknown }, { missing: [], unknown: [] });
        assert.deepStrictEqual(positions.slice(0, 3), [1, 0, 2]);
    });

    it('refuses the table of another register type', () => {
        // input registers have no "poll"
        assert.deepStrictEqual(
            findTsvColumns(
                FIELDS,
                CURRENT.filter(name => name !== 'poll'),
            ).missing,
            ['poll'],
        );
        assert.deepStrictEqual(
            findTsvColumns(
                FIELDS.filter(field => field.name !== 'poll'),
                CURRENT,
            ).unknown,
            [{ name: 'poll', position: 3 }],
        );
    });

    it('refuses a file with device IDs if the instance has only one, and the other way round', () => {
        const withId = ['_address', 'deviceId', ...CURRENT.slice(1)];
        assert.deepStrictEqual(findTsvColumns(FIELDS, withId).unknown, [{ name: 'deviceId', position: 1 }]);
        assert.deepStrictEqual(findTsvColumns([...FIELDS, { name: 'deviceId' }], CURRENT).missing, ['deviceId']);
    });

    it('refuses a file without a header', () => {
        const { missing } = findTsvColumns(FIELDS, ['40001', 'Power', 'uint16be', 'true', 'false']);
        assert.deepStrictEqual(missing, ['_address', 'name', 'type', 'poll', 'cw', 'isScale']);
    });
});
