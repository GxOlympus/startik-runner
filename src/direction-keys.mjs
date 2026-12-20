const directionsByCode = new Map([
  ['KeyA', 'left'], ['ArrowLeft', 'left'],
  ['KeyD', 'right'], ['ArrowRight', 'right'],
  ['KeyW', 'up'], ['ArrowUp', 'up'],
  ['KeyS', 'down'], ['ArrowDown', 'down']
]);
const directionsByKey = new Map([
  ['a', 'left'], ['ф', 'left'], ['arrowleft', 'left'],
  ['d', 'right'], ['в', 'right'], ['arrowright', 'right'],
  ['w', 'up'], ['ц', 'up'], ['arrowup', 'up'],
  ['s', 'down'], ['ы', 'down'], ['arrowdown', 'down']
]);

const keyId = ({ code, key }) => code && code !== 'Unidentified' ? code : key.toLowerCase();

export function createDirectionKeys() {
  const pressed = new Map();
  return {
    press(event) {
      const direction = directionsByCode.get(event.code) ?? directionsByKey.get(event.key.toLowerCase());
      if (direction && !event.repeat) pressed.set(keyId(event), direction);
      return direction;
    },
    release(event) {
      pressed.delete(keyId(event));
    },
    has(direction) {
      for (const value of pressed.values()) if (value === direction) return true;
      return false;
    },
    clear() { pressed.clear(); }
  };
}
