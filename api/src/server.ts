import { env } from './env.js';
import { createApp } from './app.js';

const app = createApp();
app.listen(env.PORT, () => {
  console.log(`Haven API listening on http://localhost:${env.PORT}`);
});
