/**
 * Runs the model's code as the body of an async function: return gives the
 * result, and its declarations stay local to this run.
 */
export const wrapBody = (code: string) => `__run(async () => {\n${code}\n})`

export interface PreludeOptions {
  /** Functions the script can call, by dotted name: 'doc.read' becomes doc.read(...). */
  names: readonly string[]
  /** Namespaces whose every member is a host call, for functions the client does not list (server.*). */
  forward?: readonly string[]
  /** Functions that run in the sandbox around their host call, by name: source of `(call, ...args) => …`. */
  wrappers?: Readonly<Record<string, string>>
}

/**
 * Installs the functions inside a closure so the script never sees the host
 * bridge, collects console output, and reports each run once through
 * __finish as JSON: { ok, value | error, logs }.
 */
export function buildPrelude({
  names,
  forward = [],
  wrappers = {},
}: PreludeOptions): string {
  const wrapped = Object.entries(wrappers)
    .map(([name, source]) => `${JSON.stringify(name)}: (${source})`)
    .join(',\n    ')
  return `(() => {
  const host = globalThis.__host;
  const finish = globalThis.__finish;
  const notify = globalThis.__log;
  delete globalThis.__host;
  delete globalThis.__finish;
  delete globalThis.__log;
  let logs = [];
  const text = (value) => {
    if (typeof value === 'string') return value;
    try { return JSON.stringify(value); } catch { return String(value); }
  };
  const log = (...values) => {
    const line = values.map(text).join(' ');
    logs.push(line);
    if (notify) notify(line.length > 500 ? line.slice(0, 500) + '…' : line);
  };
  globalThis.console = Object.freeze({ log, info: log, warn: log, error: log, debug: log });
  const call = async (name, args) => {
    const reply = JSON.parse(await host(name, JSON.stringify(args)));
    if ('error' in reply) throw new Error(reply.error);
    return reply.value;
  };
  const spaces = {};
  const wrappers = {
    ${wrapped}
  };
  for (const name of ${JSON.stringify(names)}) {
    const dot = name.indexOf('.');
    const wrapper = wrappers[name];
    const fn = wrapper
      ? (...args) => wrapper((...hostArgs) => call(name, hostArgs), ...args)
      : (...args) => call(name, args);
    if (dot === -1) { globalThis[name] = fn; continue; }
    const space = name.slice(0, dot);
    (spaces[space] ??= {})[name.slice(dot + 1)] = fn;
  }
  for (const [space, members] of Object.entries(spaces)) globalThis[space] = Object.freeze(members);
  for (const space of ${JSON.stringify(forward)}) {
    globalThis[space] = new Proxy({}, {
      get: (_, key) => typeof key === 'string' ? (...args) => call(space + '.' + key, args) : undefined,
    });
  }
  const settle = (ok, payload) => {
    const taken = logs;
    logs = [];
    let json;
    try {
      json = JSON.stringify(ok ? { ok, value: payload === undefined ? null : payload, logs: taken } : { ok, error: payload, logs: taken });
    } catch (error) {
      json = JSON.stringify({ ok: false, error: 'The result is not JSON: ' + error.message, logs: taken });
    }
    finish(json);
  };
  const describe = (error) => error && error.message ? (error.name ? error.name + ': ' : '') + error.message : String(error);
  Object.defineProperty(globalThis, '__run', {
    value: (body) => { Promise.resolve().then(body).then((value) => settle(true, value), (error) => settle(false, describe(error))); },
  });
})();`
}
