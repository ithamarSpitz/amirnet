// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import App from "../App.tsx";
import type { AuthError, AuthPort } from "../auth/auth.ts";
import { t } from "../i18n/index.ts";
import { SignIn } from "./SignIn.tsx";

afterEach(cleanup);

type Res = { error: AuthError | null };
function fakePort(over: Partial<Record<keyof AuthPort, () => Promise<Res>>> = {}): AuthPort {
  const ok = async (): Promise<Res> => ({ error: null });
  return {
    signInWithPassword: over.signInWithPassword ?? ok,
    resetPasswordForEmail: over.resetPasswordForEmail ?? ok,
    signOut: over.signOut ?? ok,
  };
}

function fill(email: string, password?: string) {
  fireEvent.change(screen.getByLabelText(t("auth.email")), { target: { value: email } });
  if (password !== undefined) {
    fireEvent.change(screen.getByLabelText(t("auth.password")), { target: { value: password } });
  }
}

async function trySignIn(email: string) {
  const port = fakePort({
    signInWithPassword: async () => ({ error: { status: 400, message: "x" } }),
  });
  const { container, unmount } = render(
    <SignIn port={port} redirectTo="http://x/" onSignedIn={() => {}} />,
  );
  fill(email, "pw");
  fireEvent.click(screen.getByRole("button", { name: t("auth.signIn") }));
  const alert = await screen.findByRole("alert");
  const text = alert.textContent;
  void container;
  unmount();
  return text;
}

describe("SignIn", () => {
  it("shows the same invalid message for known and unknown emails", async () => {
    const a = await trySignIn("known@example.com");
    const b = await trySignIn("unknown@example.com");
    expect(a).toBe(t("auth.error.invalid"));
    expect(b).toBe(a);
  });

  async function reset(port: AuthPort, email: string) {
    render(<SignIn port={port} redirectTo="http://x/" onSignedIn={() => {}} />);
    fireEvent.click(screen.getByRole("button", { name: t("auth.forgot") }));
    fill(email);
    fireEvent.click(screen.getByRole("button", { name: t("auth.reset.button") }));
    return (await screen.findByRole("alert")).textContent;
  }

  it("reset shows the generic sent message for known and unknown emails", async () => {
    expect(await reset(fakePort(), "known@example.com")).toBe(t("auth.reset.sent"));
    cleanup();
    const unknown = fakePort({
      resetPasswordForEmail: async () => ({ error: { status: 400, message: "x" } }),
    });
    expect(await reset(unknown, "nobody@example.com")).toBe(t("auth.reset.sent"));
  });

  it("reset shows offline when the port throws a TypeError", async () => {
    const port = fakePort({
      resetPasswordForEmail: async () => {
        throw new TypeError("fetch failed");
      },
    });
    expect(await reset(port, "a@example.com")).toBe(t("auth.error.offline"));
  });

  it("cannot switch modes while a request is pending", async () => {
    let finish: (r: Res) => void = () => {};
    const port = fakePort({
      signInWithPassword: () => new Promise<Res>((resolve) => (finish = resolve)),
    });
    render(<SignIn port={port} redirectTo="http://x/" onSignedIn={() => {}} />);
    fill("a@example.com", "pw");
    fireEvent.click(screen.getByRole("button", { name: t("auth.signIn") }));
    const forgot = screen.getByRole("button", { name: t("auth.forgot") }) as HTMLButtonElement;
    expect(forgot.disabled).toBe(true);
    finish({ error: { status: 400, message: "x" } });
    expect((await screen.findByRole("alert")).textContent).toBe(t("auth.error.invalid"));
    expect(forgot.disabled).toBe(false);
  });

  it("App gates on auth: sign in, then sign out", async () => {
    const port = fakePort();
    const { container } = render(
      <App auth={{ port, initialSignedIn: false, redirectTo: "http://x/" }} />,
    );
    const main = container.querySelector('main[dir="rtl"][lang="he"]');
    expect(main).not.toBeNull();
    const email = screen.getByLabelText(t("auth.email"));
    const password = screen.getByLabelText(t("auth.password"));
    expect(main?.contains(email)).toBe(true);
    expect(email.getAttribute("dir")).toBe("ltr");
    expect(password.getAttribute("dir")).toBe("ltr");
    fill("a@example.com", "pw");
    fireEvent.click(screen.getByRole("button", { name: t("auth.signIn") }));
    await screen.findByRole("heading", { name: t("app.title") });
    fireEvent.click(screen.getByRole("button", { name: t("auth.signOut") }));
    await waitFor(() => expect(screen.getByLabelText(t("auth.email"))).toBeTruthy());
  });
});
