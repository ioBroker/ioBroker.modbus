import { I18n } from '@iobroker/gui-components';

import BaseRegisters from './BaseRegisters';
import { getRoleOptions, parseAddress } from '../Components/Utils';

import types from '../data/types.json';
import type { RegisterField } from '../types';
import type { Modbus } from '@iobroker/modbus';

export default class HoldingRegisters extends BaseRegisters {
    nativeField: Modbus.RegisterType = 'holdingRegs';
    nativeFieldName: 'inputRegisters' | 'holdingRegisters' | 'coils' | 'discreteInputs' = 'holdingRegisters';
    offsetName: 'inputRegsOffset' | 'holdingRegsOffset' | 'coilsOffset' | 'disInputsOffset' = 'holdingRegsOffset';

    getFields(): RegisterField[] {
        //let rooms = this.getRooms();
        //rooms.unshift({value: '', title: ''});

        const result: RegisterField[] = [
            { name: '_address', title: 'Address', type: 'text', sorted: true, width: 20 },
            { name: 'name', title: 'Name', type: 'text', sorted: true },
            { name: 'description', title: 'Description', type: 'text', sorted: true },
            { name: 'unit', title: 'Unit', type: 'text', width: 30 },
            { name: 'type', title: 'Type', type: 'select', options: types, sorted: true },
            { name: 'len', title: 'Length', type: 'text', width: 20 },
            { name: 'factor', title: 'Factor', type: 'text', width: 20, expert: true },
            { name: 'offset', title: 'Offset', type: 'text', width: 20, expert: true },
            { name: 'formula', title: 'Formula', type: 'text', expert: true, formulaDisabled: true },
            {
                name: 'role',
                title: 'Role',
                type: 'select',
                options: getRoleOptions('number'),
                freeValue: true,
                sorted: true,
            },
            { name: 'room', title: 'Room', type: 'rooms' },
            { name: 'poll', title: 'Poll', type: 'checkbox', tooltip: 'Enable polling of data point' },
            { name: 'wp', title: 'WP', type: 'checkbox', tooltip: 'Write pulses (true → false edge)', expert: true },
            { name: 'cw', title: 'CW', type: 'checkbox', tooltip: 'Cyclic write' },
            {
                name: 'wfc',
                title: 'FC',
                type: 'select',
                // empty = as the instance settings say (issue #811)
                options: [
                    { value: '', title: I18n.t('Default') },
                    { value: '6', title: 'FC6' },
                    { value: '16', title: 'FC16' },
                ],
                width: 30,
                expert: true,
                tooltip: 'Function code for writes',
                optional: true,
            },
            {
                name: 'isScale',
                title: 'SF',
                type: 'checkbox',
                tooltip: 'Store this value as scaling factor',
                expert: true,
                formulaDisabled: true,
            },
            {
                name: 'sanitize',
                title: 'Sanitize',
                type: 'checkbox',
                tooltip: 'Enable value sanitization for invalid values',
                expert: true,
                sanitize: true,
            },
            {
                name: 'sanitizeAction',
                title: 'Sanitize Action',
                type: 'select',
                options: [
                    { value: 'keepLastValid', title: 'Keep Last Valid' },
                    { value: 'replaceWithZero', title: 'Replace with 0' },
                ],
                expert: true,
                sanitize: true,
                tooltip: 'Action to take when invalid value is detected',
            },
            {
                name: 'minValidValue',
                title: 'Min Valid',
                type: 'text',
                width: 30,
                expert: true,
                sanitize: true,
                tooltip: 'Minimum valid value (optional)',
            },
            {
                name: 'maxValidValue',
                title: 'Max Valid',
                type: 'text',
                width: 30,
                expert: true,
                sanitize: true,
                tooltip: 'Maximum valid value (optional)',
            },
        ];

        if (this.props.native.params.multiDeviceId) {
            result.splice(1, 0, { name: 'deviceId', title: 'Slave ID', type: 'number', sorted: true, width: 20 });
        }

        return result;
    }

    addItem = (): void => {
        const data: Modbus.Register[] = JSON.parse(JSON.stringify(this.props.native[this.nativeField]));
        const newItem = {
            _address: '',
            address: 0,
            name: '',
            description: '',
            type: '',
            len: 1,
            factor: 1,
            offset: 0,
            formula: '',
            role: '',
            unit: '',
            room: '',
            poll: false,
            wp: false,
            cw: false,
            wfc: '',
            isScale: false,
            // Extended sanitization fields
            sanitize: false,
            sanitizeAction: 'keepLastValid',
            minValidValue: undefined,
            maxValidValue: undefined,
        } as Modbus.Register;

        if (data.length) {
            const sortedData = this.getSortedData();
            const lastItem = sortedData[sortedData.length - 1].item;
            newItem._address =
                parseAddress(lastItem._address) + (lastItem.len ? parseInt(lastItem.len as string, 10) : 1);
            while (
                sortedData.find(
                    item =>
                        (newItem._address as number) >= parseAddress(item.item._address) &&
                        (newItem._address as number) <
                            parseAddress(item.item._address) + parseInt((item.item.len as string) || '1', 10),
                )
            ) {
                newItem._address++;
            }
            newItem.deviceId = lastItem.deviceId;
            newItem.type = lastItem.type;
            newItem.len = lastItem.len ? parseInt(lastItem.len as string, 10) : 1;
            newItem.factor = lastItem.factor;
            newItem.offset = lastItem.offset;
            newItem.formula = lastItem.formula;
            newItem.role = lastItem.role;
            newItem.poll = lastItem.poll;
            newItem.wp = lastItem.wp;
            newItem.cw = lastItem.cw;
            newItem.wfc = lastItem.wfc || '';
            newItem.isScale = lastItem.isScale;
            newItem.sanitize = lastItem.sanitize || false;
            newItem.sanitizeAction = lastItem.sanitizeAction || 'keepLastValid';
            newItem.minValidValue = lastItem.minValidValue;
            newItem.maxValidValue = lastItem.maxValidValue;
        } else {
            newItem.role = 'level';
            newItem.factor = 1;
            newItem.offset = 0;
            newItem._address = this.props.native.params.showAliases ? 40001 : 0;
        }
        newItem.address = this.addressToCanonical(newItem._address);
        data.push(newItem);
        this.props.onChange(this.nativeField, data);
    };

    getDisable = (index: number, name: keyof Modbus.Register): boolean => {
        return (
            name === 'len' &&
            !['string', 'stringle', 'string16', 'string16le', 'rawhex'].includes(
                this.props.native[this.nativeField][index].type,
            )
        );
    };

    changeParam = (index: number, name: keyof Modbus.Register, value: number | string | boolean): void => {
        const data: Modbus.Register[] = JSON.parse(JSON.stringify(this.props.native[this.nativeField]));

        (data[index] as unknown as Record<string, string | boolean | number>)[name] = value;

        if (name === 'type') {
            if (
                [
                    '',
                    'uint16be',
                    'uint16le',
                    'int16be',
                    'int16le',
                    'uint8be',
                    'uint8le',
                    'int8be',
                    'int8le',
                    'signExtendedInt8be',
                    'signExtendedInt8le',
                ].includes(value as Modbus.RegisterEntryType)
            ) {
                data[index].len = 1;
            } else if (
                [
                    'uint32be',
                    'uint32le',
                    'uint32sw',
                    'uint32sb',
                    'int32be',
                    'int32le',
                    'int32sw',
                    'int32sb',
                    'floatbe',
                    'floatle',
                    'floatsw',
                    'floatsb',
                    'string',
                    'stringle',
                    'string16',
                    'string16le',
                    'rawhex',
                ].includes(value as Modbus.RegisterEntryType)
            ) {
                data[index].len = 2;
            } else if (
                [
                    'uint64be',
                    'uint64le',
                    'int64be',
                    'int64le',
                    'uint64bestr',
                    'uint64lestr',
                    'int64bestr',
                    'int64lestr',
                    'doublebe',
                    'doublele',
                    'doublesw',
                    'doublesb',
                ].includes(value as Modbus.RegisterEntryType)
            ) {
                data[index].len = 4;
            }
        }

        if (name === '_address') {
            data[index].address = this.addressToCanonical(value as string);
        }

        this.props.onChange(this.nativeField, data);
    };
}
