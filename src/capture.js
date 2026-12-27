const { spawn } = require('node:child_process');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const { createInterface } = require('node:readline');

function createCaptureWorker() {
  let worker;

  function start() {
    const script = readFileSync(path.join(__dirname, 'copy-hovered-item.ps1'), 'utf8').replace(/^\uFEFF/, '');
    const encoded = Buffer.from(script, 'utf16le').toString('base64');
    const powershell = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
    const child = spawn(powershell, ['-NoProfile', '-NonInteractive', '-STA', '-EncodedCommand', encoded], {
      windowsHide: true, stdio: ['pipe', 'pipe', 'ignore']
    });
    const active = { child };
    worker = active;
    active.ready = new Promise((resolve, reject) => {
      const timeout = setTimeout(() => failed(new Error('Capture helper timed out at startup.')), 10000);
      const lines = createInterface({ input: child.stdout });
      function failed(error) {
        clearTimeout(timeout);
        if (worker === active) worker = null;
        active.pending?.settle(null, error);
        reject(error);
        if (child.exitCode === null) child.kill();
      }
      child.once('error', failed);
      child.stdin.on('error', failed);
      child.once('exit', () => failed(new Error('Capture helper stopped.')));
      lines.on('line', line => {
        if (line === 'ready') {
          clearTimeout(timeout);
          resolve();
        } else if (line === 'aiming') {
          active.pending?.onAim();
        } else {
          active.pending?.settle(line);
        }
      });
    });
    return active;
  }

  function warm() {
    return (worker || start()).ready;
  }

  async function capture({ x, y }, onAim) {
    const active = worker || start();
    await active.ready;
    if (active !== worker || active.pending) throw new Error('Capture helper is unavailable.');
    return new Promise((resolve, reject) => {
      const timeout = setTimeout(() => {
        active.pending.settle(null, new Error('Item copy timed out.'));
        active.child.kill();
      }, 2200);
      active.pending = {
        onAim,
        settle(line, error) {
          clearTimeout(timeout);
          active.pending = null;
          if (error) reject(error);
          else resolve(line);
        }
      };
      active.child.stdin.write(`${x} ${y}\n`);
    });
  }

  return { warm, capture, close: () => worker?.child.kill() };
}

module.exports = { createCaptureWorker };
