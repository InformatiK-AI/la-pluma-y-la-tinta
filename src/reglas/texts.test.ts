import { expect, test } from 'vitest';
import { ActionReader, DEFAULT_CONTROLS, key } from './actions';
import { controlList, textFor } from './texts';

test('tips name the assigned key or button', () => {
  expect(textFor('tip_jump', DEFAULT_CONTROLS, 'key')).toBe(
    'Salta con Espacio',
  );
  expect(textFor('tip_move', DEFAULT_CONTROLS, 'key')).toBe(
    'Muévete con ← (A) y → (D)',
  );
  expect(textFor('tip_hit', DEFAULT_CONTROLS, 'pad')).toBe(
    'Golpea la mancha con el botón izquierdo (X o cuadrado)',
  );
  const changed = { ...DEFAULT_CONTROLS, jump: [key('KeyW')] };
  expect(textFor('tip_jump', changed, 'key')).toBe('Salta con W');
});

test('the device is the one used last', () => {
  const reader = new ActionReader(DEFAULT_CONTROLS);
  expect(reader.device).toBe('key');
  reader.read([{ axes: [], buttons: [{ pressed: true }] }]);
  expect(reader.device).toBe('pad');
  reader.down(key('KeyD'));
  expect(reader.device).toBe('key');
});

test('the options name everything that is assigned', () => {
  const { left, jump } = DEFAULT_CONTROLS;
  expect(controlList(left, 'key')).toBe('← o A');
  expect(controlList(left, 'pad')).toBe('Palanca ← o cruceta ←');
  expect(controlList(jump, 'pad')).toBe('Botón de abajo (A o cruz)');
  expect(controlList(['key:Numpad4', 'key:Digit7'], 'key')).toBe(
    'Numérico 4 o 7',
  );
});
