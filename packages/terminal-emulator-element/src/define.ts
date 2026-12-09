import { BombshellTerminalEmulator } from './index.ts';

const tagName = 'bombshell-terminal-emulator';
if (!customElements.get(tagName)) customElements.define(tagName, BombshellTerminalEmulator);

declare global {
	interface HTMLElementTagNameMap {
		'bombshell-terminal-emulator': BombshellTerminalEmulator;
	}
}
