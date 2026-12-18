import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./styles/theme.css";
import "./styles/app.css";
import App from "./App.tsx";
import { getSupabase } from "./auth/client.ts";
import { createSupabaseDraftStore } from "./drafts/supabaseDraftStore.ts";
import { createSupabaseSimStore } from "./sim/supabaseSimStore.ts";
import { createSupabaseStore } from "./data/supabaseStore.ts";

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
      signUp: client.auth,
    };
  }
  root.render(
    <StrictMode>
      {client && auth ? (
        <App
          auth={auth}
          store={createSupabaseStore(client)}
          drafts={createSupabaseDraftStore(client)}
          sims={createSupabaseSimStore(client)}
        />
      ) : <App />}
    </StrictMode>,
  );
}

void start();
