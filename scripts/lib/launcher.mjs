// Decisões do iniciador, sem efeitos colaterais além de ler arquivos.
// Sintaxe conservadora (sem "node:", ?. ou ??): precisa carregar em Node antigo para mostrar a mensagem de versão.
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';

/** Mantenha igual a "engines" no package.json da raiz. */
export const MIN_NODE = '22.12.0';

export function isNodeSupported(version, minimum = MIN_NODE) {
  const current = version.replace(/^v/, '').split('.').map((part) => parseInt(part, 10));
  const wanted = minimum.split('.').map(Number);
  for (let i = 0; i < wanted.length; i++) {
    if (current[i] !== wanted[i]) return current[i] > wanted[i];
  }
  return true;
}

export function parseArgs(args) {
  const known = ['--dev', '--reinstall'];
  return {
    dev: args.includes('--dev'),
    reinstall: args.includes('--reinstall'),
    unknown: args.filter((arg) => !known.includes(arg)),
  };
}

function sha256(content) {
  return crypto.createHash('sha256').update(content).digest('hex');
}

/** Inclui o sistema: há binários nativos, então node_modules copiado de outro computador não serve. */
export function installStamp(root, system = process.platform + '-' + process.arch) {
  return system + ' ' + sha256(fs.readFileSync(path.join(root, 'package-lock.json')));
}

const BUILD_SOURCES = ['apps/web', 'packages/shared', 'package-lock.json', 'tsconfig.base.json'];
const IGNORED = ['node_modules', 'dist', 'test', 'coverage', '.DS_Store'];

function listFiles(root, relative) {
  const full = path.join(root, relative);
  if (!fs.existsSync(full)) return [];
  if (!fs.statSync(full).isDirectory()) return [relative];
  return fs
    .readdirSync(full)
    .filter((name) => !IGNORED.includes(name) && !name.endsWith('.tsbuildinfo'))
    .reduce((files, name) => files.concat(listFiles(root, relative + '/' + name)), []);
}

/** Muda quando o conteúdo ou o nome de algum fonte do front muda; data do arquivo não importa. */
export function buildStamp(root) {
  const files = BUILD_SOURCES.reduce((all, source) => all.concat(listFiles(root, source)), []).sort();
  return sha256(files.map((file) => file + ' ' + sha256(fs.readFileSync(path.join(root, file)))).join('\n'));
}

/** O marcador só é gravado depois do sucesso, então uma etapa interrompida é refeita. */
export function isUpToDate(markerFile, stamp) {
  try {
    return fs.readFileSync(markerFile, 'utf8').trim() === stamp;
  } catch (error) {
    return false;
  }
}

/** Traduz a saída de erro do npm em uma orientação para quem não é técnico. */
export function explainInstallError(output) {
  // E4xx/E5xx: recusa do registro ou de um proxy. "Exit handler never called": como o npm às vezes encerra sem conexão.
  if (/ENOTFOUND|EAI_AGAIN|ETIMEDOUT|ECONNRESET|ECONNREFUSED|ENETUNREACH|ERR_SOCKET_TIMEOUT|code E[45]\d\d|Exit handler never called/.test(output)) {
    return 'Não consegui baixar os componentes. Verifique a internet deste computador e tente de novo.\nEm rede de empresa ou escola, um proxy pode estar bloqueando o acesso.';
  }
  if (/ENOSPC/.test(output)) return 'O disco está cheio. Libere espaço e tente de novo.';
  if (/EACCES|EPERM|EBUSY/.test(output)) {
    return 'Não consegui gravar os arquivos. Feche outras janelas do GameFamily e editores abertos nesta pasta e tente de novo.\nSe continuar, mova a pasta para Documentos.';
  }
  return 'A instalação dos componentes falhou. Os detalhes estão logo acima.\nTente de novo; se continuar, baixe o projeto outra vez em uma pasta nova.';
}
