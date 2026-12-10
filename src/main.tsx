import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import { getSupabase } from "./auth/client.ts";

const rootEl = document.getElementById("root");
if (!rootEl) {
  throw new Error("Root element #root not found");
}
const root = createRoot(rootEl);

async function start() {
  const client = getSupabase();
  let auth;
  if (client) {
    const { data } = await client.auth.getSession();
    auth = {
      port: client.auth,
      initialSignedIn: data.session !== null,
      redirectTo: window.location.origin + import.meta.env.BASE_URL,
    };
  }
  root.render(
    <StrictMode>
      <App auth={auth} />
    </StrictMode>,
  );
}

void start();
