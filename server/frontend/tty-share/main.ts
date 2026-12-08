import 'xterm/css/xterm.css';
import './main.css';

import { TTYReceiver } from './tty-receiver';

let wsAddress = "";
if (window.location.protocol === "https:") {
   wsAddress = 'wss://';
} else {
    wsAddress = "ws://";
}

let ttyWindow = window as any;
wsAddress += ttyWindow.location.host + ttyWindow.ttyInitialData.wsPath;

new TTYReceiver(wsAddress, document.getElementById('app') as HTMLDivElement);
