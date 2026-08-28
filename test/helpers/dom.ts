/** Mounting, querying and event helpers shared by every suite. */

const mounted = new Set<Element>();

/** Creates and connects a custom element, tracked for automatic cleanup. */
export function mount<T extends HTMLElement>(
  tag: string,
  attrs: Record<string, string> = {},
): T {
  const el = document.createElement(tag) as T;
  for (const [name, value] of Object.entries(attrs)) el.setAttribute(name, value);
  document.body.appendChild(el);
  mounted.add(el);
  return el;
}

/** Tracks an element created elsewhere so `cleanup()` removes it too. */
export function track<T extends Element>(el: T): T {
  mounted.add(el);
  return el;
}

/** Removes everything mounted through this module. Call from `afterEach`. */
export function cleanup(): void {
  mounted.forEach((el) => el.remove());
  mounted.clear();
  document.body.innerHTML = '';
  document.body.style.overflow = '';
}

/** Shadow root of a mounted component, asserted to exist. */
export function shadow(el: Element): ShadowRoot {
  const root = el.shadowRoot;
  if (!root) throw new Error(`expected ${el.tagName.toLowerCase()} to have a shadow root`);
  return root;
}

/** Queries inside a component's shadow root, asserting the node exists. */
export function q<T extends Element = HTMLElement>(el: Element, selector: string): T {
  const found = shadow(el).querySelector<T>(selector);
  if (!found) throw new Error(`no match for "${selector}" in <${el.tagName.toLowerCase()}>`);
  return found;
}

/** Queries all matching nodes inside a component's shadow root. */
export function qa<T extends Element = HTMLElement>(el: Element, selector: string): T[] {
  return [...shadow(el).querySelectorAll<T>(selector)];
}

/** Dispatches a trusted-looking keydown, which is how every keyboard path is driven. */
export function press(
  target: EventTarget,
  key: string,
  init: KeyboardEventInit = {},
): KeyboardEvent {
  const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init });
  target.dispatchEvent(event);
  return event;
}

/**
 * Clicks an element the way a user does. Uses `HTMLElement.click()` rather
 * than dispatching a raw MouseEvent, because a raw dispatch bypasses the
 * disabled-form-control check and would let a test "click" a control a real
 * user cannot activate.
 */
export function click(target: EventTarget): void {
  if (target instanceof HTMLElement) { target.click(); return; }
  target.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
}

/** Sets an input's value and fires the `change` event a real commit produces. */
export function typeInto(input: HTMLInputElement, value: string): void {
  input.value = value;
  input.dispatchEvent(new Event('input', { bubbles: true }));
  input.dispatchEvent(new Event('change', { bubbles: true }));
}

/** Collects every `detail` payload a component emits for the given event. */
export function recordEvents<T = unknown>(el: EventTarget, type: string): T[] {
  const seen: T[] = [];
  el.addEventListener(type, (e) => seen.push((e as CustomEvent<T>).detail));
  return seen;
}

/**
 * Flushes pending microtasks. Components that await an animation's `finished`
 * promise before committing a state change need this between the trigger and
 * the assertion.
 */
export async function flush(times = 3): Promise<void> {
  for (let i = 0; i < times; i += 1) await Promise.resolve();
}

/** Flushes microtasks *and* timers scheduled with `setTimeout(fn, 0)`. */
export async function flushAll(): Promise<void> {
  await flush();
  await new Promise((resolve) => setTimeout(resolve, 0));
  await flush();
}
