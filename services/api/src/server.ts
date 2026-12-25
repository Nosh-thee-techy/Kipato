import { createApp } from "./app.js";
import { env } from "./env.js";

const app = await createApp({ requirePayment: true });
app.listen(env.apiPort, "127.0.0.1", () => {
  console.log(`Kipato API on http://127.0.0.1:${env.apiPort}`);
  console.log("SIMULATED issuer is on. The raw statement is never accepted by this server.");
});
