import express from 'express';

// Esqueleto da Sprint 0. A Sprint 1 substitui este arquivo por createApp() (core/app.ts),
// porta vinda de core/config.ts e graceful shutdown (core/shutdown.ts).
const PORT = 3000;

const app = express();

app.listen(PORT, () => {
  console.log(`api ouvindo na porta ${PORT}`);
});
