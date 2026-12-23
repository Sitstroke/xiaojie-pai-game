import { createGameServer } from './src/app.js';

const PORT = process.env.PORT || 3000;
const { server } = createGameServer();

server.listen(PORT, () => {
  console.log(`服务器运行在 http://localhost:${PORT}`);
});
