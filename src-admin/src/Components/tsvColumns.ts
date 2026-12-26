import type { RegisterField } from '../types';

export interface TsvColumns {
    /** Position of each field in the file, -1 if the file does not have this column */
    positions: number[];
    /** Columns that must be there but are not */
    missing: string[];
    /** Columns between the known ones that do not belong to this table, e.g. "poll" in the input registers */
    unknown: { name: string; position: number }[];
}

/**
 * Finds the columns of a TSV/CSV file by their names, so exports of older versions can be imported too:
 * they do not have the columns that were added later (`wfc`, sanitization).
 * Columns behind the last known one are ignored.
 */
export function findTsvColumns(
    fields: Pick<RegisterField, 'name' | 'optional' | 'sanitize'>[],
    header: (string | boolean)[],
): TsvColumns {
    const names = header.map(name => String(name).trim());
    const positions = fields.map(field => names.indexOf(field.name));
    const last = Math.max(...positions);

    return {
        positions,
        missing: fields
            .filter((field, index) => positions[index] === -1 && !field.optional && !field.sanitize)
            .map(field => field.name),
        unknown: names
            .map((name, position) => ({ name, position }))
            .filter(({ position }) => position < last && !positions.includes(position)),
    };
}
