# Older changes
## 9.8.1 (2026-12-29)
* (@GermanBluefox) Sentry no longer sends a session on every page load of the settings, only errors are reported

## 9.8.0 (2026-12-19)
* (@GermanBluefox) The selected tab in the settings is visible again with the modern light theme of admin
* (@GermanBluefox, @Schimi1983) A device that does not answer is shown (@iobroker/modbus issue #45): any answer counts, also an exception, but not a timeout or the exceptions 0x0A/0x0B of a gateway whose device is off. With multiple device IDs every device gets the state `info.devices.<id>.connected`. `info.connection` is `false` only if no device answered in the poll cycle, also for a single device behind a gateway that is off. One warning when a device stops answering, one info when it answers again
* (@GermanBluefox) RTU (serial and RTU over TCP): an exception of the device (e.g. "Illegal data address") is reported at once and not after the read timeout
* (@LoPromise, @GermanBluefox) With the log level `silly` every Modbus frame is logged with what it means and the raw bytes, for all connection types, master and slave
* (@GermanBluefox) Updated `@iobroker/modbus` to 7.15.0

## 9.7.0 (2026-12-06)
* (@Schimi1983) README: quick start, common problems, the settings that were missing (e.g. multiple device IDs, max address gap, serving the data as TCP slave) and how to read single bits. The SSL section describes the certificate selection of the settings
* (@Schimi1983) Configuration: the role list of each register tab offers the roles that fit (on/off roles for coils and discrete inputs; number and text roles for registers, followed by the on/off roles for single bits). A new first row gets a fitting role instead of "level". A role that is set but not in the list stays visible and can still be imported in the TSV/CSV/JSON dialog
* (@Schimi1983) A formula of a register is prepared once and not again on every poll, which takes less time per poll. A formula with an error is reported once in the log and not on every poll
* (@Schimi1983) The states of the adapter itself get official roles: `info.pollTime`, `info.adapterStarts` and the read counters under `readNotify` get the role `value`. `info.adapterStarts` is read-only
* (@GermanBluefox) New data types "Double (Big Endian Word Swap)" (`doublesw`, the four registers in reverse order) and "Double (Big Endian Byte Swap)" (`doublesb`, the bytes of each register swapped) (issue #351)
* (@GermanBluefox) Data types in the README: the byte swap types (`uint32sb`, `int32sb`, `floatsb`) swap the bytes inside each register (`BBAADDCC`)
* (@GermanBluefox) Updated `@iobroker/modbus` to 7.14.0

## 9.6.0 (2026-12-05)
* (@GermanBluefox) Function code for writes per holding register: column "FC" (expert mode) with "FC6" or "FC16", for devices that take only one of them for some registers (issue #811)
* (@GermanBluefox) New option "Try the other function code if a write fails": a write that times out or is answered with ILLEGAL FUNCTION is sent once more with the other function code, which is then kept for the register until the restart (issue #811)
* (@GermanBluefox) "Do not use multiple registers": a value longer than one register is written completely. Only its first register was written
* (@Schimi1983) "Write interval" is kept between all writes. A write that came after the others were done was sent at once, and one that came while another write was on the way was sent at the same time
* (@GermanBluefox) Updated `@iobroker/modbus` to 7.13.0

## 9.5.2 (2026-12-05)
* (@Schimi1983) Device ID 0 is kept: it was changed to 1 when the configuration was saved, and the instance setting allows 0 to 255 now (issue #326)
* (@Schimi1983, @GermanBluefox) Updated `@iobroker/modbus` to 7.12.2: "Max address gap to combine" splits the read blocks also before a long register (e.g. a string). The gap was bridged, the block read registers that are not configured, and a device that does not have them rejected the whole block ("Illegal data address", issues #502, #581)
* (@GermanBluefox) Updated dependencies

## 9.5.1 (2026-11-28)
* (@Schimi1983, @GermanBluefox) Updated `@iobroker/modbus` to 7.12.1: a coil or holding register that is not polled keeps the written value after a write. The state was acknowledged with `null`, and a cyclic write of such a register stopped after the first write

## 9.5.0 (2026-11-19)
* (@LoPromise, @GermanBluefox) Settings for retries of reads and writes after a timeout or a lost connection
* (@GermanBluefox) Updated `@iobroker/modbus` to 7.12.0: pending requests are rejected at once when the connection closes; read and write retries
* (@GermanBluefox) Template library: files marked as optional in the template (e.g. registers of a newer firmware) are not preselected

## 9.4.0 (2026-11-13)
* (@GermanBluefox) Template library: a template with only one register file shows it checked and disabled
* (@GermanBluefox) Updated `@iobroker/modbus` to 7.11.0
* (@GermanBluefox) Device detection: each read waits at most 2 seconds, and a device that does not answer a read no longer closes the connection

## 9.3.2 (2026-11-13)
* (@ipod86) Added the electrical measurement roles from the state roles list (`value.voltage`, `value.current`, `value.frequency`, `value.power.*`, `value.energy.*`) to the role select box

## 9.3.1 (2026-11-12)
* (@GermanBluefox) Updated `@iobroker/modbus` to 7.10.1: cyclic write of holding registers works again, for polled and not polled registers (issue #771)

## 9.3.0 (2026-11-12)
* (@GermanBluefox) Updated `@iobroker/modbus` to 7.10.0:
  - New option "Keep the connection on a timeout" (TCP, UDP and TCP-SSL master, issue #832): for gateways with several devices behind them, a device that does not answer does not close the connection for the others anymore. The connection is still re-established when no device answers
  - An error while processing a response fails only this request. Before, the master could stop polling (issue #831)
  - Characters that are forbidden in object IDs (e.g. `–` or `°` of a copied data sheet) are replaced by `_` in the state ID too, so the object and the state get the same ID (modbus-templates issue #58)
* (@MMeinhardt1, @GermanBluefox) The option `padAddressInId` (pad the address in state IDs with zeros to 5 digits, issue #317) is now available in the admin UI under "Settings"
* (@GermanBluefox) Admin: animated icons of `@iobroker/gui-components` (delete, expert mode, folders, copy, upload, refresh, results) and own animations: new rows slide in, deleted rows slide out, unfolded slave ID groups, tab changes, live values
* (@GermanBluefox) Admin: the status of the instance and of the connection is shown next to the tabs
* (@GermanBluefox) Admin: a file can be dropped on the editor of the import/export dialog
* (@GermanBluefox) Admin: import of TSV/CSV/JSON accepts an empty "Sanitize Action" and uses "Keep Last Valid" (issue #835)
* (@GermanBluefox) Admin: the template library converts the scale factor references in formulas (`sf['40083']`) together with the addresses. Before, a template with scale factors did not work if its addresses were converted (alias template, or "Show aliases" in the instance)

## 9.2.3 (2026-11-08)
* (@MMeinhardt1) Updated `@iobroker/modbus` to 7.9.0: the new instance parameter `padAddressInId` pads the address in state IDs with zeros to 5 digits, so they sort numerically (issue #317). It is off by default and not yet available in the admin UI
* (@GermanBluefox) Updated dependencies

## 9.2.2 (2026-10-23)
* (@GermanBluefox) A response is taken only for the request it belongs to (issue #829): over TCP, SSL and UDP a response with another transaction ID is dropped, over RTU one from another unit. Before, a stale or duplicated answer - e.g. in the first poll cycle on a fresh connection - shifted every following response by one request, so the registers of another block were stored
* (@GermanBluefox) New option "Ignore transaction ID of responses" for devices that do not echo the transaction ID
* (@GermanBluefox) If a device returns fewer registers than requested, the whole block is discarded with a warning instead of storing the registers that fit
* (@GermanBluefox) The debug check of the scale factor read block works with aliases

## 9.2.1 (2026-10-13)
* (@GermanBluefox) Admin 7.6.20+ is required. The adapter is tested now also on Windows and macOS

## 9.2.0 (2026-09-25)
- (@GermanBluefox) The adapter reports the resources it really occupies to js-controller 8, which keeps a per-host registry of them (`system.host.<name>.usedResources`): the serial port in RTU mode - as master and as slave - and the port a TCP slave or the proxy listens on. A master over TCP, UDP or SSL reports nothing, because the endpoint belongs to the device on the other side. Before a port is opened, the log names the other instance that has declared it, instead of only "Resource temporarily unavailable" or EADDRINUSE. The reporting itself lives in `@iobroker/modbus`, so it needs the next release of that package; an older js-controller is unaffected

## 9.1.2 (2026-09-20)
- (@GermanBluefox) Added explanations of timings in GUI
- (@GermanBluefox) Corrected proxy mode with multiple DeviceIDs
- (@GermanBluefox) Added better problem logging

## 9.1.1 (2026-08-27)
- (@nobl) Fixed stale and overlapping polling cycles after a reconnect (ioBroker.modbus issue #595): a block read error was logged and swallowed, so the polling loop kept running after the request timeout had already trashed the socket and cleared the request FIFO. The next register request was queued after that cleanup and was therefore sent on the reconnected socket, before the fresh cycle started by the connect handler — two polling cycles then ran in parallel. A pending reconnect, a lost connection or a stopping master now aborts the remaining blocks, register types and device IDs of the running cycle
- (@GermanBluefox) Limited that abort to connection failures: a plain Modbus exception response (illegal data address, illegal function, device busy) leaves the socket intact, so the remaining blocks of that register type are read as before. Otherwise a single register the device rejects would have permanently hidden every block behind it, because the block order is fixed
- (@GermanBluefox) Fixed a second source of stale requests: the block loops only checked connected, which is still true while a reconnect is pending. A connection that died during the wait between two blocks therefore queued the next request into the already cleared FIFO
- (@GermanBluefox) A pending reconnect timer is now cancelled when the client reports connect, so the timer of the deliberately dropped socket cannot tear the fresh connection down again
- (@GermanBluefox) Added a regression test for the polling of the remaining blocks after a device rejects one of them with an exception response

## 9.1.0 (2026-08-14)
- (@johannes-lode) Slave mode: added a read-notification UI. Requires `@iobroker/modbus` >= 7.7.0. In slave mode you can now enable per-namespace read notifications (coils, discrete inputs, input registers, holding registers) and a counter expire time from the instance settings. A read-only counter state under `readNotify.<register id>` increments whenever an external master reads a register; the notification fires after the response has already gone out, so an updated value only takes effect on the master's next read
- (@johannes-lode) Added signed and string-typed 64-bit integer register types to the register-type dropdown (`int64be`/`int64le` and the `uint64`/`int64` be/le "as string" variants) for exact values beyond 2^53; selecting a 64-bit type also sets the register length to 4. Requires `@iobroker/modbus` >= 7.7.0
- (@johannes-lode) Added sign-extended int8 register types `signExtendedInt8be`/`signExtendedInt8le` to the register-type dropdown, so a foreign master reading the register as int16 gets the correct signed value. Requires `@iobroker/modbus` >= 7.7.0
- (@GermanBluefox) Updated `@iobroker/modbus` to 7.7.0: fixes the encoding/decoding of 64-bit registers, negative int8 values, and the slave write-back of single (FC6) and multiple (FC16) registers; removes the 100 ms response delay of the TCP slave server

## 9.0.1 (2026-08-06)
- (@GermanBluefox) Node.js 22 is required or higher
- (@GermanBluefox) GUI migrated to React 19/MUI9

## 8.3.1 (2026-07-13)
- (@GermanBluefox) Fixed repeated `Can not set value: The value of "offset" is out of range` errors when a device answers a combined read block with fewer registers than requested (issue #502, via `@iobroker/modbus`): the short response is now reported with a single clear warning and the values that were returned are still stored. Workaround without the update: set "Max address gap to combine" to 0
- (@GermanBluefox) Added Modbus/UDP support as a master (issue #222): select "UDP (Master)" as the connection type. Requires `@iobroker/modbus` >= 7.6.0
- (@GermanBluefox) The register table export/import dialog can now use CSV (`;`-separated, quoted) or JSON in addition to TSV, and the data can be saved to / loaded from a file (issue #249): pick the format in the dialog to mass-edit the data points in Excel or a text editor. Empty columns (e.g. an unused "name") are preserved, so a round-trip export→edit→import no longer breaks the format
- (@GermanBluefox) Register tables with many data points are now much faster to edit (issue #249): rows are virtualized (only the visible ones are rendered), and a new "freeze order" toolbar button keeps rows from re-sorting/jumping while you type
- (@GermanBluefox) When "Multi device IDs" is enabled, register tables can be shown as a tree grouped by slave/device ID with collapsible sections (issue #249): toggle it with the new "Group by device ID" toolbar button

## 8.3.0 (2026-07-03)
- (@GermanBluefox) Added a "Max address gap to combine" setting (issue #581): controls how large an address gap may be bridged when combining registers into one read request. Set it to 0 to read only contiguous configured registers, so devices that reject a non-existent register in a gap no longer fail the whole read (requires `@iobroker/modbus` >= 7.5.1)
- (@GermanBluefox) Added per-device timeout and wait time (issue #605): when "Multi device IDs" is enabled, the Connection tab shows a table of all device IDs used in the register tables, each with its own timeout and wait time (blank = global value)
- (@GermanBluefox) Added a proxy mode (issue #775): a master can additionally serve its polled data as a Modbus TCP slave. Enable it in the Connection tab (requires `@iobroker/modbus` >= 7.5.1)
- (@GermanBluefox) Fixed the TCP/SSL master not recovering after a communication loss (issue #594, via `@iobroker/modbus`): the receive buffer is now cleared and the socket recreated on every reconnect, so a frame cut off by the disconnect can no longer desync the parser and permanently break polling until an adapter restart
- (@GermanBluefox) Fixed cyclic write of non-polled holding registers in immediate-write mode `maxBlock < 2` (follow-up to issue #771, via `@iobroker/modbus`)
- (@GermanBluefox) Updated the `@iobroker/modbus` package: fixed `Put.floatle()` to write a valid IEEE-754 little-endian float and to stop dropping data written after it

## 8.2.2 (2026-07-01)
- (@johannes-lode) Fixed FC1 coil reads returning stale data: the slave now refreshes the coil buffer before responding (event name matched the listener)
- (@johannes-lode) Fixed the TCP slave crashing on server listen errors (e.g. address already in use or privileged port without permission); such errors are now logged instead
- (@johannes-lode) Fixed coil/discrete-input reads being written to the wrong buffer bit for start addresses other than 0
- (@johannes-lode) Fixed the coil/discrete-input buffer size when the highest address is a multiple of 8 (`ceil(addressHigh / 8)`)

## 8.2.1 (2026-06-27)
- (@GermanBluefox) Allowed the selection of port by USB path

## 8.2.0 (2026-05-29)
- (@GermanBluefox) Added selection of the serial device by its stable USB ID (vendor/product/serial), so the connection keeps working even if the OS reassigns the port name

## 8.1.3 (2026-04-13)
- (@GermanBluefox) Corrected room definition for the first register

## 8.1.2 (2026-04-13)
* (@GermanBluefox) Added sanitizing of the values
* (@GermanBluefox) Added "ttyADM***" to the list of possible serial ports
* (@GermanBluefox) Write cyclic values even if they are not polled

## 8.0.5 (2026-04-11)
* (@GermanBluefox) Fixed possible errors

## 8.0.3 (2026-02-17)
* (@GermanBluefox) Set the default value of a slave to '0' and not to 0
* (@GermanBluefox) Showed address 0

## 8.0.1 (2026-02-16)
* (@GermanBluefox) Disable logging of request timeout if `disableLogging` parameter is set to true

## 8.0.0 (2026-02-15)
* (bluefox) Minimal Node.js version is 20
* (bluefox) Corrected `info.connected` type
* (bluefox) Fixed writing of registers

## 7.0.6 (2025-10-29)
* (bluefox) Updated packages

## 7.0.5 (2025-10-13)
* (bluefox) Prohibited installation from github

## 7.0.4 (2025-10-08)
* (bluefox) Added migration procedure from 6 to 7
* (bluefox) Corrected serial communication

## 7.0.1 (2025-10-07)
* (bluefox) Redesign of the configuration tabs
* (bluefox) Added an option to remove leading underscores in the object names

## 7.0.0 (2025-10-06)
* (copilot) Improved Modbus error handling and fault tolerance - continue polling working devices even when others fail
* (copilot) Fixes memory leak
* (copilot) Added an option to disable connection error logging to avoid log spam when devices are unavailable
* (bluefox) Show values directly in the configuration
* (bluefox) Implemented TLS connection (master)

## 6.4.0 (2024-11-22)
* (bluefox) Moved GUI compilation to vite
* (bluefox) Added an error message if the response length is invalid

## 6.3.2 (2024-08-29)
* (bluefox) Corrected the error with alignment of addresses

## 6.3.0 (2024-08-28)
* (Apollon77) Fix Timeout management to prevent leaking memory
* (bluefox) Added information about connected clients in the server mode
* (bluefox) Tried to fix the error with aligning addresses
* (bluefox) GUI was migrated to admin 7

## 6.2.3 (2024-05-25)
* (Q7Jensen) Fixed error at aligning addresses to word
* (Apollon77) Added device id to some errors

## 6.2.2 (2024-04-26)
* (Apollon77) Downgrade gulp to 4.0.2 to fix build

## 6.2.1 (2024-04-16)
* (PLCHome) Warning regarding scale factor due to incorrect check: "Calculation of a scaleFactor which is based on another scaleFactor seems strange."

## 6.2.0 (2024-04-12)
* (PLCHome) String based on 16-bit values big endian as well as little endian
* (PLCHome) Raw data as a hex string
* (PLCHome) Fix issue `stringle` was always converted to number for a slave
* (PLCHome) Enable formula for strings and hex strings

## 6.1.0 (2023-12-14)
* (nkleber78) Implement the connection keepAlive

## 6.0.1 (2023-10-30)
* (bluefox) Better tooltips in settings

## 6.0.0 (2023-10-27)
* (bluefox) GUI packages updated
* (bluefox) Added help for settings
* (bluefox) Minimal supported node.js version is 16

## 5.0.11 (2022-12-01)
* (clausmuus) fixed reconnect of serial communication

## 5.0.8 (2022-09-27)
* (bluefox) GUI packages updated

## 5.0.5 (2022-08-13)
* (Apollon77) Prevent some crash cases reported by Sentry

## 5.0.4 (2022-06-15)v
* (bluefox) Corrected the coils reading in slave mode
* (bluefox) Corrected type of connection indicator

## 5.0.3 (2022-05-13)
* (bluefox) Fixed error with multi-devices

## 5.0.0 (2022-05-11)
* BREAKING: All space characters will be replaced with underscores now in the Objects IDs, not only the first one.
* (Apollon77) Catch error reported by sentry when the invalid Master port is entered
* (bluefox) GUI migrated to mui-v5

## 4.0.4 (2022-03-25)
* (Apollon77/UncleSamSwiss) Prevent invalid state log

## 4.0.3 (2022-03-21)
* (bluefox) Updated serial port package
* (bluefox) A minimal node.js version is 12

## 3.4.17 (2021-11-11)
* (Apollon77) Catch errors in tasks processing to prevent crashes

## 3.4.15 (2021-11-09)
* (Apollon77) Catch errors in tasks processing to prevent crashes
* (Apollon77) make sure generated IDs do not end with "."

## 3.4.14 (2021-08-31)
* (nkleber78) Fixed issue with sorting
* (bluefox) Corrected the calculations with a scaling factor
* (bluefox) Read times were optimized

## 3.4.11 (2021-07-31)
* (bluefox) Corrected import of last line

## 3.4.10 (2021-07-30)
* (Apollon77) Make sure that slave reconnections at least wait 1000ms to allow old connectio to close properly
* (bluefox) Corrected the error with writing single registers

## 3.4.9 (2021-07-06)
* (bluefox) Changed edit behaviour

## 3.4.8 (2021-06-24)
* (Apollon77) Fix a crash case on writing floats (Sentry IOBROKER-MODBUS-2D)

## 3.4.7 (2021-06-22)
* (bluefox) Corrected addressing with aliases in GUI

## 3.4.6 (2021-06-21)
* (bluefox) Corrected addressing with aliases

## 3.4.5 (2021-06-19)
* (bluefox) Corrected the "write multiple registers" option

## 3.4.4 (2021-06-16)
* (bluefox) GUI bugs were corrected
* (bluefox) Added output of error codes

## 3.4.2 (2021-06-15)
* (nkleber78) Corrected issue with the scale factors
* (bluefox) New react GUI added
* (bluefox) Add a new option: Use only Write multiple registers, read interval

## 3.3.1 (2021-05-10)
* (bluefox) fixed the configuration dialog for "input registers" in slave mode

## 3.3.0 (2021-04-16)
* (Apollon77) Allowed usage of write-only (no poll) states
* (Apollon77/TmShaz) F Write multiple registers
* (prog42) create states of type string with the default value of type string

## 3.2.6 (2021-03-05)
* (Apollon77) Prevent a crash case (Sentry IOBROKER-MODBUS-20)
* (Apollon77) Better handle invalid responses

## 3.2.4 (2021-01-30)
* (Sierra83) also supports ttyXRUSB0 style devices

## 3.2.3 (2021-01-21)
* (Apollon77) Catch value encoding error and do not crash adapter (Sentry IOBROKER-MODBUS-1W)
* (Apollon77) add a meta-object as an instance object

## 3.2.2 (2020-12-15)
* (Apollon77) prevent a rash case (Sentry IOBROKER-MODBUS-1S)

## 3.2.1 (2020-12-12)
* (Apollon77) prevent a crash case (Sentry IOBROKER-MODBUS-1R)

## 3.2.0 (2020-12-09)
* (nkleber78) Fixed the formula where the return keyword was missing

## 3.1.13 (2020-12-07)
* (nkleber78) Added the possibility to use formulas for values

## 3.1.12 (2020-12-05)
* (Apollon77) fix admin serial port selection

## 3.1.10 (2020-09-25)
* (nkleber78) Corrected: the exported data cannot be imported without modification

## 3.1.9 (2020-09-17)
* (Apollon77) Prevent a crash case (Sentry IOBROKER-MODBUS-1C)

## 3.1.7 (2020-07-23)
* (Apollon77) Fix some Sentry crash reports (IOBROKER-MODBUS-N)

## 3.1.6 (2020-07-06)
* (bluefox) Fix some Sentry crash reports (IOBROKER-MODBUS-J)

## 3.1.5 (2020-06-29)
* (Apollon77) Fix some Sentry crash reports (IOBROKER-MODBUS-F)

## 3.1.4 (2020-06-24)
* (Apollon77) Fix some Sentry crash reports (IOBROKER-MODBUS-4, IOBROKER-MODBUS-7, IOBROKER-MODBUS-6)
* (Apollon77) Change the way the adapter restarts when reconnections do not help

## 3.1.3 (2020-06-12)
* (Apollon77) fix scheduled restart

## 3.1.2 (2020-06-12)
* (Apollon77) fix serialport list for Admin

## 3.1.1 (2020-06-11)
* (Apollon77) Add Sentry crash reporting when used with js-controller >=3.x

## 3.1.0 (2020-06-11)
* (Apollon77) Make sure that regular adapter stops do not terminate the process, so that scheduled restarts still work
* (Apollon77) update serialport, support nodejs 12/14

## 3.0.4 (2020-06-05)
* (bluefox) Added device ID by export/import
* (bluefox) Added the "write interval" parameter
* (bluefox) Added the disabling of write multiple registers

## 3.0.3 (2020-06-05)
* (bluefox) Corrected error after refactoring

## 3.0.2 (2020-06-01)
* (compton-git) Decodes 0xFF00 as coil ON

## 3.0.1 (2020-01-23)
* (BlackBird77) Fixes for Serial Timeouts done
* (bluefox) Refactoring

## 3.0.0 (2019-05-15)
* (Apollon77) Support for Node.js 12 added, Node.js 4 is no longer supported!

## 2.0.9 (2018-10-11)
* (Bjoern3003) Write registers were corrected

## 2.0.7 (2018-07-02)
* (bluefox) The server mode was fixed

## 2.0.6 (2018-06-26)
* (bluefox) rtu-tcp master mode was fixed

## 2.0.3 (2018-06-16)
* (bluefox) Fixed the rounding of numbers

## 2.0.2 (2018-06-12)
* (bluefox) The error with block reading was fixed
* (bluefox) The block reading for discrete values was implemented

## 2.0.1 (2018-05-06)
* (bluefox) Added the support of multiple device IDs

## 1.1.1 (2018-04-15)
* (Apollon77) Optimize reconnect handling

## 1.1.0 (2018-01-23)
* (bluefox) Little endian strings added
* (Apollon77) Upgrade Serialport Library

## 1.0.2 (2018-01-20)
* (bluefox) Fixed read of coils

## 0.5.4 (2017-09-27)
* (Apollon77) Several Fixes

## 0.5.0 (2017-02-11)
* (bluefox) Create all states each after other

## 0.4.10 (2017-02-10)
* (Apollon77) Do not recreate all data points at the start of the adapter
* (ykuendig) Multiple optimization and wording fixes

## 0.4.9 (2016-12-20)
* (bluefox) fix serial RTU

## 0.4.8 (2016-12-15)
* (Apollon77) update serialport library for node 6.x compatibility

## 0.4.7 (2016-11-27)
* (bluefox) Use old version of jsmodbus

## 0.4.6 (2016-11-08)
* (bluefox) backward compatibility with 0.3.x

## 0.4.5 (2016-10-25)
* (bluefox) better buffer handling on tcp and serial

## 0.4.4 (2016-10-21)
* (bluefox) Fix write of holding registers

## 0.4.1 (2016-10-19)
* (bluefox) Support of ModBus RTU over serial and over TCP (only slave)

## 0.3.11 (2016-08-18)
* (Apollon77) Fixed the wrong byte count in loop

## 0.3.10 (2016-02-01)
* (bluefox) fixed lost of history settings.

## 0.3.9 (2015-11-09)
* (bluefox) Used always write_multiple_registers by writing of holding registers.

## 0.3.7 (2015-11-02)
* (bluefox) added special read/write mode if "Max read request length" is 1.

## 0.3.6 (2015-11-01)
* (bluefox) added cyclic write for holding registers (fix)

## 0.3.5 (2015-10-31)
* (bluefox) added cyclic write for holding registers

## 0.3.4 (2015-10-28)
* (bluefox) added doubles and fix uint64

## 0.3.3 (2015-10-27)
* (bluefox) fixed holding registers

## 0.3.2 (2015-10-27)
* (bluefox) fixed import from text file

## 0.3.1 (2015-10-26)
* (bluefox) fixed the error with the length of read block (master)
* (bluefox) support of read blocks and maximal length of read request (master)
* (bluefox) can define fields by import

## 0.3.0 (2015-10-24)
* (bluefox) add round settings
* (bluefox) add deviceID
* (bluefox) slave supports floats, integers and strings

## 0.2.6 (2015-10-22)
* (bluefox) add different types for inputRegisters and for holding registers ONLY FOR MASTER

## 0.2.5 (2015-10-20)
* (bluefox) fix names of objects if aliases are used

## 0.2.4 (2015-10-19)
* (bluefox) fix error add new values

## 0.2.3 (2015-10-15)
* (bluefox) fix error with master

## 0.2.2 (2015-10-14)
* (bluefox) implement slave
* (bluefox) change addressing model

## 0.0.1
* (bluefox) initial commit
