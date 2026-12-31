import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import qrcode from 'qrcode-terminal';
import { buildApp } from './app';
import { createPersistence } from './persistence';

const DEFAULT_PORT = 3000;
const ENV_FILE = fileURLToPath(new URL('../../../.env', import.meta.url));

async function main(): Promise<void> {
  // Variáveis já definidas no ambiente têm preferência sobre o arquivo.
  if (existsSync(ENV_FILE)) process.loadEnvFile(ENV_FILE);
  const port = Number(process.env.PORT || DEFAULT_PORT);
  if (!Number.isInteger(port) || port < 0 || port > 65_535) {
    throw new Error(`PORT inválida: "${process.env.PORT}". Use um número entre 1 e 65535.`);
  }
  const persistence = await createPersistence(process.env.DATABASE_URL);
  const app = buildApp({ persistence });
  const actualPort = await app.listen(port).catch((error: NodeJS.ErrnoException) => {
    if (error.code !== 'EADDRINUSE') throw error;
    throw new Error(`A porta ${port} já está em uso. Feche o outro programa ou defina outra porta na variável PORT (ex.: ${port + 1}).`);
  });
  printAddresses(actualPort, app.lanUrls());
  console.log(persistence.durable ? 'Histórico: guardado no banco.\n' : 'Histórico: só na memória, some ao encerrar.\n');

  const shutdown = () => {
    app.close().then(
      () => process.exit(0),
      () => process.exit(1),
    );
  };
  process.once('SIGINT', shutdown);
  process.once('SIGTERM', shutdown);
}

function printAddresses(port: number, lanUrls: string[]): void {
  console.log(`\nGameFamily no ar!\n\n  Neste computador:  http://localhost:${port}`);
  const [main, ...others] = lanUrls;
  if (!main) {
    console.log('\n  Nenhuma rede encontrada. Conecte o computador ao Wi-Fi para jogar pelos celulares.\n');
    return;
  }
  console.log(`  Nos celulares:     ${main}`);
  if (others.length > 0) console.log(`  Se não abrir, tente: ${others.join('  ')}`);
  console.log('\nCelulares no mesmo Wi-Fi: aponte a câmera para o código.\n');
  qrcode.generate(main, { small: true });
  console.log('Não conectou? Permita o Node.js no firewall deste computador.\nPara encerrar: Ctrl+C\n');
}

main().catch((error: unknown) => {
  console.error(`\n${error instanceof Error ? error.message : String(error)}\n`);
  process.exit(1);
});
