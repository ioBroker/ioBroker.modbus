import type { Modbus } from '@iobroker/modbus';

export interface RegisterField {
    name: keyof Modbus.Register;
    title: string;
    type: string;
    width?: number | string;
    expert?: boolean;
    formulaDisabled?: boolean;
    sorted?: boolean;
    tooltip?: string;
    options?: Array<{ value: string; title: string }>;
    /** A select value that is not in `options` is accepted (e.g. a role from a template or an older version) */
    freeValue?: boolean;
    /** If true, this field belongs to the sanitization group and is toggled separately */
    sanitize?: boolean;
    /** The column was added later: exports of older versions do not have it and can be imported without it */
    optional?: boolean;
}
