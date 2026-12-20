import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { createDirectionKeys } from '../src/direction-keys.mjs';

const source = fs.readFileSync('src/main.js', 'utf8');
const bindings = source.slice(
  source.indexOf("window.addEventListener('keydown'"),
  source.indexOf('function clearActiveInput()')
);
const listeners = new Map();
const actions = [];
const heldKeys = createDirectionKeys();
const nameField = { closest: selector => selector.startsWith('input') ? nameField : null };
const context = vm.createContext({
  window: { addEventListener: (type, callback) => listeners.set(type, callback) },
  state: 'running', heldKeys, graphicsLost: false,
  ui: { entryName: nameField, quizAnswers: { children: [{ click: () => actions.push('answer') }] } },
  jump: useCable => actions.push(useCable ? 'jump or grip' : 'jump'),
  slide: () => actions.push('slide'),
  start: () => actions.push('start')
});
vm.runInContext(bindings, context);

function key(type, code, value, options = {}) {
  const event = { code, key: value, target: {}, ...options,
    preventDefault() { this.defaultPrevented = true; }
  };
  listeners.get(type)(event);
  return event.defaultPrevented;
}

context.graphicsLost = true;
key('keydown', 'KeyW', 'w');
assert(!heldKeys.has('up') && !actions.length, 'no input is queued while rendering is unavailable');
context.graphicsLost = false;
assert(key('keydown', 'KeyA', 'ф'));
key('keydown', 'ArrowLeft', 'ArrowLeft');
key('keyup', 'KeyA', 'a');
assert(heldKeys.has('left'), 'releasing A while the arrow is held must keep steering');
key('keyup', 'ArrowLeft', 'ArrowLeft');
assert(!heldKeys.has('left'));

key('keydown', 'KeyD', 'в');
assert(heldKeys.has('right'));
key('keyup', 'KeyD', 'd');
assert(!heldKeys.has('right'));
key('keydown', 'KeyW', 'ц');
assert(heldKeys.has('up'), 'W also provides the climb input');
key('keydown', 'KeyW', 'ц', { repeat: true });
key('keyup', 'KeyW', 'w');
assert(!heldKeys.has('up'));
key('keydown', 'KeyS', 'ы');
assert(heldKeys.has('down'), 'S also provides the descent input');
key('keyup', 'KeyS', 's');
assert(!heldKeys.has('down'));
assert.deepEqual(actions, ['jump or grip', 'slide'], 'one press invokes one action');

context.state = 'menu';
assert(!key('keydown', 'KeyW', 'w', { target: nameField }));
assert(!heldKeys.has('up'));
key('keydown', 'Enter', 'Enter', { target: nameField });
context.state = 'quiz';
key('keydown', 'Digit1', '1');
key('keydown', 'KeyS', 's');
assert(!heldKeys.has('down'));
assert.deepEqual(actions, ['jump or grip', 'slide', 'start', 'answer']);
console.log('WASD, Russian layout, mixed keys, zipline action, and typing focus passed.');
