// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { SignUpPort } from "../auth/signUp.ts";
import { t } from "../i18n/index.ts";
import { SignUp } from "./SignUp.tsx";

afterEach(cleanup);

function port(res: Awaited<ReturnType<SignUpPort["signUp"]>>): SignUpPort {
  return { signUp: async () => res };
}

function fill(email: string, pw: string, repeat: string) {
  fireEvent.change(screen.getByLabelText(t("signup.email")), { target: { value: email } });
  fireEvent.change(screen.getByLabelText(t("signup.password")), { target: { value: pw } });
  fireEvent.change(screen.getByLabelText(t("signup.repeat")), { target: { value: repeat } });
}

const submit = () => screen.getByRole("button", { name: t("signup.submit") }) as HTMLButtonElement;

describe("SignUp", () => {
  it("keeps submit disabled until passwords match with 8+ characters", () => {
    render(<SignUp port={port({ data: null, error: null })} onSignedIn={() => {}} onBack={() => {}} />);
    expect(submit().disabled).toBe(true);
    fill("a@b.c", "1234567", "1234567");
    expect(submit().disabled).toBe(true);
    fill("a@b.c", "12345678", "12345679");
    expect(submit().disabled).toBe(true);
    fill("a@b.c", "12345678", "12345678");
    expect(submit().disabled).toBe(false);
  });

  it("calls onSignedIn once on signed_in", async () => {
    const onSignedIn = vi.fn();
    render(<SignUp port={port({ data: { session: {} }, error: null })} onSignedIn={onSignedIn} onBack={() => {}} />);
    fill("a@b.c", "12345678", "12345678");
    fireEvent.click(submit());
    await waitFor(() => expect(onSignedIn).toHaveBeenCalledTimes(1));
  });

  it("shows already registered with a sign-in button", async () => {
    const onBack = vi.fn();
    render(
      <SignUp
        port={port({ data: null, error: { code: "user_already_exists", message: "x" } })}
        onSignedIn={() => {}}
        onBack={onBack}
      />,
    );
    fill("a@b.c", "12345678", "12345678");
    fireEvent.click(submit());
    expect((await screen.findByRole("alert")).textContent).toBe(t("signup.error.already"));
    fireEvent.click(screen.getByRole("button", { name: t("signup.signIn") }));
    expect(onBack).toHaveBeenCalledTimes(1);
  });

  it("uses ltr inputs", () => {
    render(<SignUp port={port({ data: null, error: null })} onSignedIn={() => {}} onBack={() => {}} />);
    for (const k of ["signup.email", "signup.password", "signup.repeat"]) {
      expect(screen.getByLabelText(t(k)).getAttribute("dir")).toBe("ltr");
    }
  });
});
