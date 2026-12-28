import { connect, createServer, type AddressInfo, type Socket } from 'node:net';

/**
 * Wi-Fi de mentira entre um celular e o servidor. `context.setOffline` não derruba um WebSocket já
 * aberto; aqui a conexão TCP cai de verdade.
 */
export async function createNetwork(targetPort: number) {
  const sockets = new Set<Socket>();
  let up = true;

  const server = createServer((client) => {
    if (!up) return void client.destroy();
    const upstream = connect(targetPort, '127.0.0.1');
    for (const socket of [client, upstream]) {
      sockets.add(socket);
      socket.setNoDelay(true);
      socket.on('error', () => socket.destroy());
      socket.on('close', () => {
        sockets.delete(socket);
        client.destroy();
        upstream.destroy();
      });
    }
    client.pipe(upstream).pipe(client);
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));

  const dropAll = () => sockets.forEach((socket) => socket.destroy());
  return {
    url: `http://localhost:${(server.address() as AddressInfo).port}`,
    cut() {
      up = false;
      dropAll();
    },
    restore() {
      up = true;
    },
    close() {
      dropAll();
      server.close();
    },
  };
}
