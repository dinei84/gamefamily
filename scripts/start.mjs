// Instala, compila (só quando preciso) e inicia o GameFamily. Uso: node scripts/start.mjs [--dev] [--reinstall]
// Sintaxe conservadora de propósito: veja o comentário em lib/launcher.mjs.
import { spawn } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';
import { MIN_NODE, buildStamp, explainInstallError, installStamp, isNodeSupported, isUpToDate, parseArgs } from './lib/launcher.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const isWindows = process.platform === 'win32';
const installMarker = path.join(root, 'node_modules', '.gamefamily-lock');
const buildMarker = path.join(root, 'apps', 'web', 'dist', '.gamefamily-build');

function say(message) {
  console.log('\n' + message);
}

function fail(message, code) {
  console.error('\n' + message + '\n');
  process.exit(code || 1);
}

let child = null;
let stopping = false;

function onSignal(signal) {
  stopping = true;
  if (!child) process.exit(128 + os.constants.signals[signal]);
  // Com terminal, o Ctrl+C já chega ao filho; repassar duplicaria o sinal e abortaria o encerramento limpo.
  if (signal === 'SIGINT' && process.stdin.isTTY) return;
  child.kill(signal);
}
['SIGINT', 'SIGTERM', 'SIGHUP'].forEach((signal) => process.on(signal, () => onSignal(signal)));

/** Executa e devolve { code, stderr }. stderr só é capturado (e exibido) com options.captureErrors. */
function run(command, args, options) {
  return new Promise((resolve) => {
    let stderr = '';
    child = spawn(command, args, {
      cwd: options.cwd || root,
      shell: options.shell || false,
      stdio: ['inherit', 'inherit', options.captureErrors ? 'pipe' : 'inherit'],
    });
    if (options.captureErrors) {
      child.stderr.on('data', (chunk) => {
        stderr += chunk;
        process.stderr.write(chunk);
      });
    }
    child.on('error', (error) => {
      child = null;
      resolve({ code: 127, stderr: String(error) });
    });
    child.on('close', (code, signal) => {
      child = null;
      resolve({ code: signal ? 128 + os.constants.signals[signal] : code, stderr });
    });
  });
}

/** No Windows o npm é um .cmd, que só roda via shell. Os argumentos são fixos e sem espaços. */
async function npm(args, options) {
  const result = await run('npm', args, Object.assign({ shell: isWindows }, options));
  if (stopping) process.exit(result.code || 130);
  if (result.code === 127) fail('O npm não foi encontrado. Reinstale o Node.js (versão LTS) em https://nodejs.org');
  return result;
}

async function install(force) {
  const stamp = installStamp(root);
  if (!force && isUpToDate(installMarker, stamp)) return;
  say('Instalando os componentes. Precisa de internet e pode levar alguns minutos...');
  const timer = setInterval(() => console.log('Ainda instalando, aguarde...'), 20000);
  const result = await npm(['ci', '--no-audit', '--no-fund'], { captureErrors: true });
  clearInterval(timer);
  if (result.code !== 0) fail(explainInstallError(result.stderr), result.code);
  fs.writeFileSync(installMarker, stamp);
}

async function build(force) {
  const stamp = buildStamp(root);
  if (!force && isUpToDate(buildMarker, stamp)) return;
  say('Preparando as telas do jogo...');
  const result = await npm(['run', 'build'], {});
  if (result.code !== 0) {
    fail('Não consegui preparar as telas. Os detalhes estão logo acima.\nTente reinstalar com: node scripts/start.mjs --reinstall', result.code);
  }
  fs.writeFileSync(buildMarker, stamp);
}

async function main() {
  if (!isNodeSupported(process.versions.node)) {
    fail(
      'O Node.js deste computador é antigo (' + process.version + '). O GameFamily precisa da versão ' + MIN_NODE + ' ou mais nova.\n' +
        'Instale a versão LTS em https://nodejs.org e abra o GameFamily de novo.',
    );
  }
  const options = parseArgs(process.argv.slice(2));
  if (options.unknown.length > 0) {
    fail(
      'Opção desconhecida: ' + options.unknown.join(' ') + '\n\nUso: node scripts/start.mjs [--dev] [--reinstall]\n' +
        '  --dev        modo de desenvolvimento, recarrega ao editar o código\n' +
        '  --reinstall  reinstala os componentes e refaz as telas',
    );
  }

  await install(options.reinstall);
  if (options.dev) {
    const dev = await npm(['run', 'dev'], {});
    process.exit(dev.code);
  }
  await build(options.reinstall);

  say('Iniciando o GameFamily...');
  // Equivale a "npm start", mas sem npm no meio: sinais e código de saída chegam intactos.
  const server = await run(process.execPath, ['--import', 'tsx', 'src/index.ts'], { cwd: path.join(root, 'apps', 'server') });
  if (server.code !== 0 && !stopping) {
    console.error('\nO GameFamily parou por causa de um erro. Os detalhes estão logo acima.');
  }
  process.exit(server.code);
}

main().catch((error) => fail('Erro inesperado: ' + (error && error.stack ? error.stack : error)));
