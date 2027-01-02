/* oxlint-disable bombshell-dev/exported-function-async -- Layout reads transforms synchronously while it paints. */
import type { ComputedStyle, CssValue } from '@bomb.sh/css';

/**
 * The linear part of a 2D transform, as CSS's `matrix(a, b, c, d, 0, 0)`: a point (x, y) maps to
 * (a·x + c·y, b·x + d·y), with y pointing down the screen.
 */
export type Linear = readonly [a: number, b: number, c: number, d: number];

const IDENTITY: Linear = [1, 0, 0, 1];

/**
 * The linear part of the transform an element's `translate`, `rotate`, `scale` and `transform` make together
 * (CSS Transforms 2 §6), or undefined where they turn, flip or stretch nothing. Translations move a box
 * without changing its shape, so they are left out here. A function css computes that isn't a 2D transform
 * function, or a length this can't read, such as a percentage, leaves the whole transform out, as an
 * invalid one would be.
 */
export function linearTransform(style: ComputedStyle): Linear | undefined {
	let matrix = IDENTITY;
	const rotate = rotateProperty(style.get('rotate'));
	const scale = scaleProperty(style.get('scale'));
	if (rotate === null || scale === null) {
		return undefined;
	}
	matrix = multiply(multiply(matrix, rotate), scale);
	const transform = style.get('transform');
	if (transform !== undefined && !(transform.type === 'keyword' && transform.value === 'none')) {
		const functions = transform.type === 'list' ? transform.items : [transform];
		for (const item of functions) {
			const step = transformFunction(item);
			if (step === null) {
				return undefined;
			}
			matrix = multiply(matrix, step);
		}
	}
	return isIdentity(matrix) ? undefined : matrix;
}

function multiply([a1, b1, c1, d1]: Linear, [a2, b2, c2, d2]: Linear): Linear {
	return [a1 * a2 + c1 * b2, b1 * a2 + d1 * b2, a1 * c2 + c1 * d2, b1 * c2 + d1 * d2];
}

const EPSILON = 1e-9;

function isIdentity([a, b, c, d]: Linear): boolean {
	return (
		Math.abs(a - 1) < EPSILON &&
		Math.abs(b) < EPSILON &&
		Math.abs(c) < EPSILON &&
		Math.abs(d - 1) < EPSILON
	);
}

function rotation(radians: number): Linear {
	const cos = Math.cos(radians);
	const sin = Math.sin(radians);
	return [cos, sin, -sin, cos];
}

/** An angle in radians; css computes angles to degrees, but the other units read too. */
function angle(value: CssValue | undefined): number | null {
	if (value?.type !== 'number') {
		return null;
	}
	switch (value.unit) {
		case 'deg':
			return (value.value * Math.PI) / 180;
		case 'rad':
			return value.value;
		case 'grad':
			return (value.value * Math.PI) / 200;
		case 'turn':
			return value.value * 2 * Math.PI;
		case '':
			// A unitless zero is an angle.
			return value.value === 0 ? 0 : null;
		default:
			return null;
	}
}

/** A scale factor: a number, or a percentage of one. */
function factor(value: CssValue | undefined): number | null {
	if (value?.type !== 'number') {
		return null;
	}
	if (value.unit === '') {
		return value.value;
	}
	return value.unit === '%' ? value.value / 100 : null;
}

function numbers(value: CssValue): CssValue[] {
	return value.type === 'list' ? value.items : [value];
}

/** The `rotate` property: `none`, an angle, or an axis and an angle. Only the z axis turns in 2D. */
function rotateProperty(value: CssValue | undefined): Linear | null {
	if (value === undefined || (value.type === 'keyword' && value.value === 'none')) {
		return IDENTITY;
	}
	const items = numbers(value);
	const last = items.at(-1);
	const radians = angle(last);
	if (radians === null) {
		return null;
	}
	if (items.length === 1) {
		return rotation(radians);
	}
	const axis = items.slice(0, -1);
	if (axis.length === 1 && axis[0]?.type === 'keyword') {
		return axisRotation(axis[0].value, radians);
	}
	if (axis.length === 3) {
		return rotate3d(
			axis.map((item) => (item.type === 'number' ? item.value : NaN)),
			radians,
		);
	}
	return null;
}

/** The `scale` property: `none`, or one to three factors. A z factor scales nothing in 2D. */
function scaleProperty(value: CssValue | undefined): Linear | null {
	if (value === undefined || (value.type === 'keyword' && value.value === 'none')) {
		return IDENTITY;
	}
	const [x, y = x] = numbers(value).map(factor);
	if (x === null || x === undefined || y === null || y === undefined) {
		return null;
	}
	return [x, 0, 0, y];
}

/** A rotation about the x, y or z axis, flattened onto the screen. */
function axisRotation(axis: string, radians: number): Linear | null {
	switch (axis) {
		case 'x':
			return [1, 0, 0, Math.cos(radians)];
		case 'y':
			return [Math.cos(radians), 0, 0, 1];
		case 'z':
			return rotation(radians);
		default:
			return null;
	}
}

/** `rotate3d(x, y, z, a)` flattened onto the screen: the top left of its 3D matrix (CSS Transforms 2 §12). */
function rotate3d([x = NaN, y = NaN, z = NaN]: readonly number[], radians: number): Linear | null {
	const length = Math.hypot(x, y, z);
	if (!(length > 0)) {
		return null;
	}
	const [ux, uy, uz] = [x / length, y / length, z / length];
	const sin = Math.sin(radians);
	const cos = Math.cos(radians);
	const t = 1 - cos;
	return [t * ux * ux + cos, t * ux * uy + uz * sin, t * ux * uy - uz * sin, t * uy * uy + cos];
}

/**
 * A transform function's linear part, or null for one that isn't a transform function. Translations and
 * `perspective()` have none, so they are the identity here.
 */
function transformFunction(value: CssValue): Linear | null {
	if (value.type !== 'function') {
		return null;
	}
	const args = value.args.filter((arg) => !(arg.type === 'delim' && arg.value === ','));
	const name = value.name.toLowerCase();
	switch (name) {
		case 'translate':
		case 'translatex':
		case 'translatey':
		case 'translatez':
		case 'translate3d':
		case 'perspective':
			return IDENTITY;
		case 'rotate':
		case 'rotatez': {
			const radians = angle(args[0]);
			return radians === null ? null : rotation(radians);
		}
		case 'rotatex':
		case 'rotatey': {
			const radians = angle(args[0]);
			return radians === null ? null : axisRotation(name.at(-1)!, radians);
		}
		case 'rotate3d': {
			const axis = args.slice(0, 3).map((arg) => (arg.type === 'number' ? arg.value : NaN));
			const radians = angle(args[3]);
			return radians === null || axis.length !== 3 ? null : rotate3d(axis, radians);
		}
		case 'scale':
		case 'scale3d': {
			const x = factor(args[0]);
			const y = args[1] === undefined ? x : factor(args[1]);
			return x === null || y === null ? null : [x, 0, 0, y];
		}
		case 'scalex': {
			const x = factor(args[0]);
			return x === null ? null : [x, 0, 0, 1];
		}
		case 'scaley': {
			const y = factor(args[0]);
			return y === null ? null : [1, 0, 0, y];
		}
		case 'scalez':
			return factor(args[0]) === null ? null : IDENTITY;
		case 'skew': {
			const x = angle(args[0]);
			const y = args[1] === undefined ? 0 : angle(args[1]);
			return x === null || y === null ? null : [1, Math.tan(y), Math.tan(x), 1];
		}
		case 'skewx': {
			const x = angle(args[0]);
			return x === null ? null : [1, 0, Math.tan(x), 1];
		}
		case 'skewy': {
			const y = angle(args[0]);
			return y === null ? null : [1, Math.tan(y), 0, 1];
		}
		case 'matrix': {
			const [a, b, c, d] = args.map((arg) => (arg.type === 'number' ? arg.value : NaN));
			return [a, b, c, d].some((n) => n === undefined || Number.isNaN(n)) ? null : [a!, b!, c!, d!];
		}
		case 'matrix3d': {
			// Column-major: a1 b1 c1 d1 a2 b2 … The screen's x and y come from the first two of the first two columns.
			const n = args.map((arg) => (arg.type === 'number' ? arg.value : NaN));
			return n.length !== 16 || n.some(Number.isNaN) ? null : [n[0]!, n[1]!, n[4]!, n[5]!];
		}
		default:
			return null;
	}
}

/**
 * Glyphs that turn into one another, each a quarter or an eighth of a turn clockwise from the one before, with the
 * angle the first points at, in degrees clockwise from straight up. Each glyph is symmetric about the direction it
 * points, so a flip maps it by that direction alone.
 */
const RINGS: readonly { readonly start: number; readonly glyphs: readonly string[] }[] = [
	// Circles with a black half, the black half pointing left, up, right, down.
	{ start: 270, glyphs: ['◐', '◓', '◑', '◒'] },
	// Circles with a quadrant, the quadrant at the upper left, upper right, lower right, lower left.
	{ start: 315, glyphs: ['◴', '◷', '◶', '◵'] },
	// Arcs, the same way round.
	{ start: 315, glyphs: ['◜', '◝', '◞', '◟'] },
	// Squares with a black half, then with a black quadrant.
	{ start: 270, glyphs: ['◧', '⬒', '◨', '⬓'] },
	{ start: 315, glyphs: ['◰', '◳', '◲', '◱'] },
	// Corner triangles, upper left first.
	{ start: 315, glyphs: ['◤', '◥', '◢', '◣'] },
	// Triangles pointing up, right, down, left.
	{ start: 0, glyphs: ['▲', '▶', '▼', '◀'] },
	{ start: 0, glyphs: ['△', '▷', '▽', '◁'] },
	{ start: 0, glyphs: ['▴', '▸', '▾', '◂'] },
	{ start: 0, glyphs: ['▵', '▹', '▿', '◃'] },
	// Arrows, up first, an eighth of a turn apart.
	{ start: 0, glyphs: ['↑', '↗', '→', '↘', '↓', '↙', '←', '↖'] },
	{ start: 0, glyphs: ['⇑', '⇗', '⇒', '⇘', '⇓', '⇙', '⇐', '⇖'] },
	// Lines: a half turn brings each back.
	{ start: 0, glyphs: ['│', '╱', '─', '╲', '│', '╱', '─', '╲'] },
	{ start: 0, glyphs: ['|', '/', '-', '\\', '|', '/', '-', '\\'] },
	// Shapes that look the same a quarter turn round.
	{ start: 0, glyphs: ['■', '◆', '■', '◆', '■', '◆', '■', '◆'] },
	{ start: 0, glyphs: ['□', '◇', '□', '◇', '□', '◇', '□', '◇'] },
	{ start: 0, glyphs: ['+', '×', '+', '×', '+', '×', '+', '×'] },
];

/** Each ringed glyph: its ring, and the angle it points at, in radians clockwise from straight up. */
const GLYPHS = new Map<string, { ring: readonly string[]; start: number; direction: number }>();
for (const { start, glyphs } of RINGS) {
	const radians = (start * Math.PI) / 180;
	for (const [index, glyph] of glyphs.entries()) {
		if (!GLYPHS.has(glyph)) {
			const direction = radians + (index * 2 * Math.PI) / glyphs.length;
			GLYPHS.set(glyph, { ring: glyphs, start: radians, direction });
		}
	}
}

/**
 * The glyph `matrix` turns `glyph` into: the one in its ring nearest the direction the matrix sends it. A
 * terminal can't draw a glyph at any angle, so it snaps to the nearest one it has. Undefined for a glyph with
 * no ring, or where the matrix flattens it to nothing.
 */
export function turnGlyph(glyph: string, [a, b, c, d]: Linear): string | undefined {
	const entry = GLYPHS.get(glyph);
	if (entry === undefined) {
		return undefined;
	}
	const { ring, start, direction } = entry;
	// The direction as a vector on the screen, y down, then through the matrix.
	const x = Math.sin(direction);
	const y = -Math.cos(direction);
	const turnedX = a * x + c * y;
	const turnedY = b * x + d * y;
	if (Math.hypot(turnedX, turnedY) < EPSILON) {
		return undefined;
	}
	const turned = Math.atan2(turnedX, -turnedY);
	const step = (2 * Math.PI) / ring.length;
	const index = Math.round((turned - start) / step);
	return ring[((index % ring.length) + ring.length) % ring.length];
}

/** `content` with the one glyph it holds turned by `matrix`, or as it is where it holds anything else. */
export function turnText(content: string, matrix: Linear): string {
	const glyph = content.trim();
	const turned = turnGlyph(glyph, matrix);
	return turned === undefined ? content : content.replace(glyph, turned);
}
