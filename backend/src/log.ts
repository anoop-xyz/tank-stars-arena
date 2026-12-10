/* eslint-disable no-console */
// Minimal timestamped logger (silenced during tests).
const silent = process.env.NODE_ENV === 'test' || !!process.env.VITEST;
const stamp = () => new Date().toISOString();

export const log = {
  info: (...a: unknown[]) => !silent && console.log(stamp(), '[info]', ...a),
  warn: (...a: unknown[]) => !silent && console.warn(stamp(), '[warn]', ...a),
  error: (...a: unknown[]) => console.error(stamp(), '[error]', ...a),
};
