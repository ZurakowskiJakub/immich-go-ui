// Turns a form state into an immich-go argv. Shared by the browser (live
// command preview) and the server (the argv it actually runs), so the two
// can never disagree.
(function (root) {
  'use strict';

  function isDefault(flag, v) {
    if (v === undefined || v === null) return true;
    switch (flag.widget) {
      case 'bool': return !!v === !!flag.default;
      case 'list': return !Array.isArray(v) || v.filter((x) => String(x).trim()).length === 0;
      case 'number': return v === '' || Number(v) === flag.default;
      default: return String(v) === String(flag.default ?? '') || (String(v) === '' );
    }
  }

  // state: { values: {flagName: value}, args: [positional...] }
  // opts: { mask: bool } replaces secrets with ••• for display
  function buildArgv(source, state, opts) {
    opts = opts || {};
    const argv = [...source.command];
    const values = (state && state.values) || {};
    for (const flag of source.flags) {
      if (flag.managed) {
        if (flag.managedValue === undefined) continue;
        if (flag.name === 'log-file') continue;
        argv.push(flag.managedValue === true ? '--' + flag.name : `--${flag.name}=${flag.managedValue}`);
        continue;
      }
      const v = values[flag.name];
      if (isDefault(flag, v)) continue;
      const show = (x) => (opts.mask && flag.secret ? maskSecret(x) : String(x));
      if (flag.widget === 'bool') {
        argv.push(v ? '--' + flag.name : `--${flag.name}=false`);
      } else if (flag.widget === 'list') {
        const items = v.map((x) => String(x).trim()).filter(Boolean);
        if (flag.repeat) items.forEach((x) => argv.push(`--${flag.name}=${show(x)}`));
        else if (flag.type === 'ExtensionList') argv.push(`--${flag.name}=${items.join(',')}`);
        else items.forEach((x) => argv.push(`--${flag.name}=${show(x)}`));
      } else {
        argv.push(`--${flag.name}=${show(v)}`);
      }
    }
    for (const a of (state && state.args) || []) if (String(a).trim()) argv.push(String(a).trim());
    return argv;
  }

  function maskSecret(s) {
    s = String(s);
    if (s.length <= 6) return '••••••';
    return s.slice(0, 3) + '••••••' + s.slice(-2);
  }

  // Quote for display in a shell (PowerShell- and bash-friendly enough).
  function quote(a) {
    if (/^[\w@%+=:,./\\-]+$/.test(a)) return a;
    const eq = a.indexOf('=');
    if (a.startsWith('--') && eq > 0) return a.slice(0, eq + 1) + quote(a.slice(eq + 1));
    return "'" + a.replace(/'/g, "''") + "'";
  }

  function displayCommand(source, state, opts) {
    return ['immich-go', ...buildArgv(source, state, opts)].map(quote).join(' ');
  }

  const api = { buildArgv, displayCommand, isDefault, maskSecret, quote };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.IGArgs = api;
})(typeof self !== 'undefined' ? self : this);
