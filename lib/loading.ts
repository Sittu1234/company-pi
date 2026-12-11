type Listener = (count: number) => void;

let inflight = 0;
const listeners = new Set<Listener>();

function emit() {
  listeners.forEach((fn) => fn(inflight));
}

export function beginLoad() {
  inflight += 1;
  emit();
}

export function endLoad() {
  inflight = Math.max(0, inflight - 1);
  emit();
}

export function subscribeLoad(fn: Listener) {
  listeners.add(fn);
  fn(inflight);
  return () => {
    listeners.delete(fn);
  };
}
