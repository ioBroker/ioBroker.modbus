import React from 'react';
import { ThemeProvider, StyledEngineProvider } from '@mui/material/styles';

import { AppBar, Tabs, Tab, CssBaseline, Tooltip, Box } from '@mui/material';

import { AiOutlineFieldBinary as BinaryIcon } from 'react-icons/ai';
import { TiSortNumerically as DigitsIcon } from 'react-icons/ti';

import {
    Loader,
    I18n,
    IconConnectionState,
    IconStatusLed,
    GenericApp,
    ScrollbarStyles,
    type IobTheme,
    type GenericAppProps,
    type GenericAppState,
    AdminConnection,
} from '@iobroker/gui-components';

import TabSettings from './Tabs/Settings';
import TabInputRegisters from './Tabs/InputRegisters';
import TabHoldingRegisters from './Tabs/HoldingRegisters';
import TabDiscreteInputs from './Tabs/DiscreteInputs';
import TabCoils from './Tabs/Coils';
import TabConnection from './Tabs/Connection';
import TemplatesDialog, { type TemplateImportResult } from './Components/TemplatesDialog';

import enLang from './i18n/en.json';
import deLang from './i18n/de.json';
import ruLang from './i18n/ru.json';
import ptLang from './i18n/pt.json';
import nlLang from './i18n/nl.json';
import frLang from './i18n/fr.json';
import itLang from './i18n/it.json';
import esLang from './i18n/es.json';
import plLang from './i18n/pl.json';
import ukLang from './i18n/uk.json';
import zhCnLang from './i18n/zh-cn.json';
import type { Modbus } from '@iobroker/modbus';

function isModernTheme(theme: IobTheme): boolean {
    return theme.name === 'modernLight' || theme.name === 'modernDark';
}

const styles: Record<string, any> = {
    tabContent: {
        padding: 10,
        height: 'calc(100% - 64px - 48px - 20px)',
        overflow: 'auto',
    },
    tabContentIFrame: {
        padding: 10,
        height: 'calc(100% - 64px - 48px - 20px - 38px)',
        overflow: 'auto',
    },
    // The modern themes have a white (paper) AppBar and color the active tab themselves.
    selected: (theme: IobTheme): React.CSSProperties =>
        isModernTheme(theme) ? {} : { color: theme.palette.mode === 'dark' ? undefined : '#FFF !important' },
    indicator: (theme: IobTheme): React.CSSProperties =>
        isModernTheme(theme)
            ? {}
            : { backgroundColor: theme.palette.mode === 'dark' ? theme.palette.secondary.main : '#FFF' },
};

const tabIconStyle: React.CSSProperties = { width: 18, height: 18, marginRight: 4, display: 'inline-block' };

const tabs: {
    name: string;
    title: string;
    icon?: React.JSX.Element;
    tooltip?: string;
}[] = [
    {
        name: 'connection',
        title: 'Connection',
    },
    {
        name: 'settings',
        title: 'Settings',
    },
    {
        name: 'discrete-inputs',
        title: 'Discrete inputs',
        icon: (
            <BinaryIcon
                className="modbus-tab-icon"
                style={tabIconStyle}
            />
        ),
        tooltip: 'Binary inputs (read-only)',
    },
    {
        name: 'coils',
        title: 'Coils',
        icon: (
            <BinaryIcon
                className="modbus-tab-icon"
                style={tabIconStyle}
            />
        ),
        tooltip: 'Binary inputs and outputs',
    },
    {
        name: 'input-registers',
        title: 'Input Registers',
        icon: (
            <DigitsIcon
                className="modbus-tab-icon"
                style={tabIconStyle}
            />
        ),
        tooltip: 'Input registers (8-64 bit values, read-only)',
    },
    {
        name: 'holding-registers',
        title: 'Holding Registers',
        icon: (
            <DigitsIcon
                className="modbus-tab-icon"
                style={tabIconStyle}
            />
        ),
        tooltip: 'Input/output registers (8-64 bit values)',
    },
];

function sort(data: Modbus.Register[]): void {
    data.sort((item1, item2) => {
        // 0 is a valid device ID (issue #326): only a missing one becomes 1
        const deviceId1 = parseInt(item1.deviceId as string, 10);
        const deviceId2 = parseInt(item2.deviceId as string, 10);
        item1.deviceId = Number.isNaN(deviceId1) ? 1 : deviceId1;
        item2.deviceId = Number.isNaN(deviceId2) ? 1 : deviceId2;
        item1._address = parseInt(item1._address as string, 10) || 0;
        item2._address = parseInt(item2._address as string, 10) || 0;
        const sort1 = (item1.deviceId << 16) | item1._address;
        const sort2 = (item2.deviceId << 16) | item2._address;
        return sort1 < sort2 ? -1 : sort1 > sort2 ? 1 : 0;
    });
}

interface AppState extends GenericAppState {
    moreLoaded: boolean;
    rooms: Record<string, ioBroker.EnumObject> | null;
    alive: boolean;
    /** time of the last update of the alive state: every update lets the status LED pulse */
    aliveTs: number;
    /** info.connection: master - connected to the slave (boolean), slave - the connected masters (string) */
    connection: boolean | string;
    systemConfig: ioBroker.SystemConfigObject | null;
    templatesDialog: boolean;
}

/** register type -> tab name */
const TAB_OF_REGISTER_TYPE: Record<Modbus.RegisterType, string> = {
    disInputs: 'discrete-inputs',
    coils: 'coils',
    inputRegs: 'input-registers',
    holdingRegs: 'holding-registers',
};

export default class App extends GenericApp<GenericAppProps, AppState> {
    constructor(props: GenericAppProps) {
        const extendedProps = { ...props };
        extendedProps.encryptedFields = ['pass'];

        extendedProps.translations = {
            en: enLang,
            de: deLang,
            ru: ruLang,
            pt: ptLang,
            nl: nlLang,
            fr: frLang,
            it: itLang,
            es: esLang,
            pl: plLang,
            uk: ukLang,
            'zh-cn': zhCnLang,
        };

        // @ts-expect-error tbd
        extendedProps.Connection = AdminConnection;

        extendedProps.sentryDSN = window.sentryDSN;

        super(props, extendedProps);
        this.state = {
            ...this.state,
            moreLoaded: false,
            rooms: null,
            alive: false,
            aliveTs: 0,
            connection: false,
            systemConfig: null,
            templatesDialog: false,
        };
    }

    onOpenTemplates = (): void => this.setState({ templatesDialog: true });

    onTemplateImport = (result: TemplateImportResult): void => {
        const native: Modbus.ModbusAdapterConfig = JSON.parse(JSON.stringify(this.state.native));
        const types = Object.keys(result.registers) as Modbus.RegisterType[];
        for (const regType of types) {
            native[regType] = result.registers[regType]!;
        }
        if (result.params) {
            native.params = { ...native.params, ...result.params };
        }
        // show the imported registers, if the current tab got nothing
        const tabs = types.map(t => TAB_OF_REGISTER_TYPE[t]);
        const selectedTab = tabs.includes(this.state.selectedTab) ? this.state.selectedTab : tabs[0];
        if (selectedTab) {
            window.localStorage.setItem(`modbus.${this.instance}.selectedTab`, selectedTab);
        }
        this.setState({
            native: native as unknown as ioBroker.AdapterConfig,
            changed: this.getIsChanged(native as unknown as ioBroker.AdapterConfig),
            templatesDialog: false,
            selectedTab: selectedTab || this.state.selectedTab,
        });
    };

    renderTemplatesDialog(): React.JSX.Element | null {
        if (!this.state.templatesDialog) {
            return null;
        }
        return (
            <TemplatesDialog
                native={this.state.native as Modbus.ModbusAdapterConfig}
                onImport={this.onTemplateImport}
                onClose={() => this.setState({ templatesDialog: false })}
                socket={this.socket}
                adapterName={this.adapterName}
                instance={this.instance}
                alive={this.state.alive}
            />
        );
    }

    // eslint-disable-next-line class-methods-use-this
    onPrepareSave(native: Modbus.ModbusAdapterConfig): boolean {
        // sort all arrays by device:address
        native.disInputs && sort(native.disInputs);
        native.coils && sort(native.coils);
        native.inputRegs && sort(native.inputRegs);
        native.holdingRegs && sort(native.holdingRegs);

        return true;
    }

    async onConnectionReady(): Promise<void> {
        super.onConnectionReady();
        const selectedTab = window.localStorage.getItem(`modbus.${this.instance}.selectedTab`) || 'connection';

        void this.socket.getEnums('rooms').then(rooms => this.setState({ moreLoaded: true, rooms }));

        const systemConfig = await this.socket.getSystemConfig();
        const aliveState = await this.socket.getState(`system.adapter.modbus.${this.instance}.alive`);
        const connectionState = await this.socket.getState(`modbus.${this.instance}.info.connection`);
        this.setState({
            alive: !!aliveState?.val,
            aliveTs: aliveState?.ts || 0,
            connection: (connectionState?.val as boolean | string) || false,
            selectedTab,
            systemConfig,
        });
        await this.socket.subscribeState(`system.adapter.modbus.${this.instance}.alive`, this.onAliveChanged);
        await this.socket.subscribeState(`modbus.${this.instance}.info.connection`, this.onConnectionChanged);
    }

    componentWillUnmount(): void {
        this.socket.unsubscribeState(`system.adapter.modbus.${this.instance}.alive`, this.onAliveChanged);
        this.socket.unsubscribeState(`modbus.${this.instance}.info.connection`, this.onConnectionChanged);
        super.componentWillUnmount();
    }

    onAliveChanged = (_id: string, state: ioBroker.State | null | undefined): void => {
        this.setState({ alive: !!state?.val, aliveTs: state?.ts || 0 });
    };

    onConnectionChanged = (_id: string, state: ioBroker.State | null | undefined): void => {
        const connection = (state?.val as boolean | string) || false;
        if (connection !== this.state.connection) {
            this.setState({ connection });
        }
    };

    /** Status of the instance and of the connection, shown on the right side of the tabs */
    renderStatus(): React.JSX.Element {
        const isSlave = this.state.native.params.slave === '1' || this.state.native.params.slave === 1;
        const connected = !!this.state.connection;
        let state: 'connected' | 'connecting' | 'disconnected';
        let title: string;
        if (!this.state.alive) {
            state = 'disconnected';
            title = I18n.t('Instance is not running');
        } else if (connected) {
            state = 'connected';
            title =
                isSlave && typeof this.state.connection === 'string'
                    ? I18n.t('Connected masters: %s', this.state.connection)
                    : I18n.t('Connected to the device');
        } else {
            // the master retries the connection, the slave waits for masters
            state = 'connecting';
            title = I18n.t(isSlave ? 'Waiting for masters' : 'Connecting to the device...');
        }

        return (
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, px: 2, flexShrink: 0 }}>
                <Tooltip title={I18n.t(this.state.alive ? 'Instance is running' : 'Instance is not running')}>
                    <span style={{ display: 'inline-flex' }}>
                        <IconStatusLed
                            color={this.state.alive ? 'green' : 'grey'}
                            beat={this.state.alive ? this.state.aliveTs : null}
                            ariaLabel={I18n.t(this.state.alive ? 'Instance is running' : 'Instance is not running')}
                        />
                    </span>
                </Tooltip>
                <Tooltip title={title}>
                    <span style={{ display: 'inline-flex' }}>
                        <IconConnectionState
                            state={state}
                            ariaLabel={title}
                        />
                    </span>
                </Tooltip>
            </Box>
        );
    }

    renderConnection(): React.JSX.Element {
        if (!this.state.systemConfig) {
            return <div>{I18n.t('Loading...')}</div>;
        }
        return (
            <TabConnection
                common={this.common || ({} as ioBroker.InstanceCommon)}
                socket={this.socket}
                native={this.state.native as Modbus.ModbusAdapterConfig}
                instance={this.instance}
                adapterName={this.adapterName}
                changeNative={(native: ioBroker.AdapterConfig): void =>
                    this.setState({ native, changed: this.getIsChanged(native) })
                }
                themeType={this.state.themeType}
                theme={this.state.theme}
                themeName={this.state.themeName}
                systemConfig={this.state.systemConfig}
            />
        );
    }

    renderSettings(): React.JSX.Element {
        if (!this.state.systemConfig) {
            return <div>{I18n.t('Loading...')}</div>;
        }
        return (
            <TabSettings
                common={this.common || ({} as ioBroker.InstanceCommon)}
                socket={this.socket}
                native={this.state.native as Modbus.ModbusAdapterConfig}
                instance={this.instance}
                adapterName={this.adapterName}
                changeNative={(native: ioBroker.AdapterConfig): void =>
                    this.setState({ native, changed: this.getIsChanged(native) })
                }
                themeType={this.state.themeType}
                theme={this.state.theme}
                themeName={this.state.themeName}
                systemConfig={this.state.systemConfig}
            />
        );
    }

    renderDiscreteInputs(): React.JSX.Element {
        return (
            <TabDiscreteInputs
                alive={this.state.alive}
                formulaDisabled={this.state.native.params.slave === '1' || this.state.native.params.slave === 1}
                socket={this.socket}
                native={this.state.native as Modbus.ModbusAdapterConfig}
                instance={this.instance}
                adapterName={this.adapterName}
                changed={this.state.changed}
                onChange={(attr: keyof Modbus.ModbusAdapterConfig, value: any, cb?: () => void): void =>
                    this.updateNativeValue(attr, value, cb)
                }
                rooms={this.state.rooms || {}}
                themeType={this.state.themeType}
                onOpenTemplates={this.onOpenTemplates}
            />
        );
    }

    renderCoils(): React.JSX.Element {
        return (
            <TabCoils
                alive={this.state.alive}
                formulaDisabled={this.state.native.params.slave === '1' || this.state.native.params.slave === 1}
                socket={this.socket}
                native={this.state.native as Modbus.ModbusAdapterConfig}
                instance={this.instance}
                adapterName={this.adapterName}
                changed={this.state.changed}
                onChange={(attr: keyof Modbus.ModbusAdapterConfig, value: any, cb?: () => void): void =>
                    this.updateNativeValue(attr, value, cb)
                }
                rooms={this.state.rooms || {}}
                themeType={this.state.themeType}
                onOpenTemplates={this.onOpenTemplates}
            />
        );
    }

    renderInputRegisters(): React.JSX.Element {
        return (
            <TabInputRegisters
                alive={this.state.alive}
                formulaDisabled={this.state.native.params.slave === '1' || this.state.native.params.slave === 1}
                socket={this.socket}
                native={this.state.native as Modbus.ModbusAdapterConfig}
                instance={this.instance}
                adapterName={this.adapterName}
                changed={this.state.changed}
                onChange={(attr: keyof Modbus.ModbusAdapterConfig, value: any, cb?: () => void): void =>
                    this.updateNativeValue(attr, value, cb)
                }
                rooms={this.state.rooms || {}}
                themeType={this.state.themeType}
                onOpenTemplates={this.onOpenTemplates}
            />
        );
    }

    renderHoldingRegisters(): React.JSX.Element {
        return (
            <TabHoldingRegisters
                alive={this.state.alive}
                formulaDisabled={this.state.native.params.slave === '1' || this.state.native.params.slave === 1}
                socket={this.socket}
                native={this.state.native as Modbus.ModbusAdapterConfig}
                instance={this.instance}
                adapterName={this.adapterName}
                changed={this.state.changed}
                onChange={(attr: keyof Modbus.ModbusAdapterConfig, value: any, cb?: () => void): void =>
                    this.updateNativeValue(attr, value, cb)
                }
                rooms={this.state.rooms || {}}
                themeType={this.state.themeType}
                onOpenTemplates={this.onOpenTemplates}
            />
        );
    }

    renderTab(): React.JSX.Element {
        if (this.state.selectedTab === 'connection' || !this.state.selectedTab) {
            return this.renderConnection();
        }
        if (this.state.selectedTab === 'settings') {
            return this.renderSettings();
        }
        if (this.state.selectedTab === 'discrete-inputs') {
            return this.renderDiscreteInputs();
        }
        if (this.state.selectedTab === 'coils') {
            return this.renderCoils();
        }
        if (this.state.selectedTab === 'input-registers') {
            return this.renderInputRegisters();
        }
        if (this.state.selectedTab === 'holding-registers') {
            return this.renderHoldingRegisters();
        }
        return <div>{I18n.t('Unknown tab')}</div>;
    }

    render(): React.JSX.Element {
        if (!this.state.loaded || !this.state.moreLoaded) {
            return (
                <StyledEngineProvider injectFirst>
                    <ThemeProvider theme={this.state.theme}>
                        <CssBaseline />
                        <Loader
                            themeType={this.state.themeType}
                            backgroundColor={this.state.theme.palette.background.default}
                        />
                    </ThemeProvider>
                </StyledEngineProvider>
            );
        }

        return (
            <StyledEngineProvider injectFirst>
                <ThemeProvider theme={this.state.theme}>
                    <CssBaseline />
                    <ScrollbarStyles theme={this.state.theme} />
                    <div
                        className="App"
                        style={{
                            background: this.state.theme.palette.background.default,
                            color: this.state.theme.palette.text.primary,
                        }}
                    >
                        <AppBar
                            position="static"
                            sx={{ flexDirection: 'row', alignItems: 'center' }}
                        >
                            <Tabs
                                sx={{ flexGrow: 1, minWidth: 0, '&.Mui-indicator': styles.indicator }}
                                indicatorColor="secondary"
                                value={this.state.selectedTab || tabs[0].name}
                                onChange={(_e, value) => {
                                    this.setState({ selectedTab: value });
                                    window.localStorage.setItem(`modbus.${this.instance}.selectedTab`, value);
                                }}
                                variant="scrollable"
                                scrollButtons="auto"
                            >
                                {tabs.map(tab => (
                                    <Tab
                                        value={tab.name}
                                        sx={{ '&.Mui-selected': styles.selected }}
                                        label={
                                            tab.icon ? (
                                                <>
                                                    {tab.icon}
                                                    {I18n.t(tab.title)}
                                                </>
                                            ) : (
                                                I18n.t(tab.title)
                                            )
                                        }
                                        data-name={tab.name}
                                        key={tab.name}
                                        title={tab.tooltip ? I18n.t(tab.tooltip) : undefined}
                                    />
                                ))}
                            </Tabs>
                            {this.renderStatus()}
                        </AppBar>
                        <div style={this.isIFrame ? styles.tabContentIFrame : styles.tabContent}>
                            <div
                                // a new key on every tab change plays the animation again
                                key={this.state.selectedTab || tabs[0].name}
                                className="modbus-tab-enter"
                            >
                                {this.renderTab()}
                            </div>
                        </div>
                        {this.renderTemplatesDialog()}
                        {this.renderError()}
                        {this.renderSaveCloseButtons()}
                    </div>
                </ThemeProvider>
            </StyledEngineProvider>
        );
    }
}
