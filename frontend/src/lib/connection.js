import { useSyncExternalStore } from 'react';

/**
 * Tracks whether the app can actually reach the server.
 *
 * `navigator.onLine` alone isn't enough in the field: a tablet tethered to a
 * phone hotspot stays "online" even when the phone has no signal. So we also
 * flip to offline when an API request gets no response, and while offline we
 * ping /api/health until the server answers again.
 */

const PING_INTERVAL_MS = 10_000;

let online = typeof navigator === 'undefined' ? true : navigator.onLine;
let pingTimer = null;
let pingFn = null;
const listeners = new Set();

function emit() {
  listeners.forEach((listener) => listener());
}

function setOnline(value) {
  if (online === value) return;
  online = value;
  if (online) stopPinging();
  else startPinging();
  emit();
}

function startPinging() {
  if (pingTimer || !pingFn) return;
  pingTimer = setInterval(async () => {
    try {
      await pingFn();
      setOnline(true);
    } catch {
      // Still unreachable; keep trying
    }
  }, PING_INTERVAL_MS);
}

function stopPinging() {
  clearInterval(pingTimer);
  pingTimer = null;
}

/** Registers the request used to check the server while offline. */
export function setPing(fn) {
  pingFn = fn;
  if (!online) startPinging();
}

export function reportNetworkError() {
  setOnline(false);
}

export function reportNetworkSuccess() {
  setOnline(true);
}

if (typeof window !== 'undefined') {
  window.addEventListener('offline', () => setOnline(false));
  // The device reconnected to a network; confirm the server is reachable
  window.addEventListener('online', () => {
    if (!pingFn) return setOnline(true);
    pingFn().then(() => setOnline(true), () => setOnline(false));
  });
}

function subscribe(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** `true` when the server is reachable. */
export function useOnline() {
  return useSyncExternalStore(subscribe, () => online);
}
