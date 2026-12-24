/** Whether a property key is an array index: https://webidl.spec.whatwg.org/#is-an-array-index */
export function isArrayIndex(key: PropertyKey): key is string {
	return typeof key === 'string' && /^(0|[1-9]\d*)$/.test(key) && Number(key) < 2 ** 32 - 1;
}
