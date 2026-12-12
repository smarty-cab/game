import "./style.css";
import "./design/tokens.css";
import { createApp } from "./app/create-app";

export let app: ReturnType<typeof createApp>;
async function boot() {
  app = createApp();
  if (import.meta.hot) import.meta.hot.dispose(() => app.dispose());
  await app.start();
}
void boot().catch((error) => {
  console.error(error);
  window.dispatchEvent(
    new CustomEvent("garage-error", {
      detail: error instanceof Error ? error.message : String(error),
    }),
  );
});
