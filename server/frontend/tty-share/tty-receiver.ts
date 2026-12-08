import base64 from './base64';
import { TerminalView } from './terminal-view';

class TTYReceiver {
    constructor(wsAddress: string, container: HTMLElement) {
        console.log("Opening WS connection to ", wsAddress)
        const connection = new WebSocket(wsAddress);

        const view = new TerminalView(container, (data: string) => {
            let writeMessage = {
                Type: "Write",
                Data: base64.encode(JSON.stringify({ Size: data.length, Data: base64.encode(data)})),
            }
            connection.send(JSON.stringify(writeMessage));
        });
        const xterminal = view.term;

        connection.onclose = (evt: CloseEvent) => {
            xterminal.blur();
            xterminal.options.cursorBlink = false
            xterminal.clear();

            setTimeout(() => {
                xterminal.write('Session closed');
            }, 1000)
        }

        connection.onmessage = (ev: MessageEvent) => {
            let message = JSON.parse(ev.data)
            let msgData = base64.decode(message.Data)

            if (message.Type === "Write") {
                let writeMsg = JSON.parse(msgData)
                xterminal.write(base64.base64ToArrayBuffer(writeMsg.Data));
            }

            if (message.Type == "WinSize") {
                let winSizeMsg = JSON.parse(msgData)
                view.setHostSize(winSizeMsg.Cols, winSizeMsg.Rows);
            }
        }
    }
}

export {
    TTYReceiver
}
