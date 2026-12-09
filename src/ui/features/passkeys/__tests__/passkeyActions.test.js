// @vitest-environment jsdom
import { AxiosError } from "axios";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@simplewebauthn/browser", () => ({ startAuthentication: vi.fn(), startRegistration: vi.fn() }));
vi.mock("../../../../api/passkeys", () => ({
  getLoginOptions: vi.fn(), getRegistrationOptions: vi.fn(), verifyLogin: vi.fn(), verifyRegistration: vi.fn(),
}));

import { startRegistration } from "@simplewebauthn/browser";
import { getRegistrationOptions, verifyRegistration } from "../../../../api/passkeys";
import { GESTURE_LOST, TOO_MANY_ATTEMPTS, describeLoginError, describeRegisterError, registerThisDevice, resumeRegistration, retryAfterSeconds } from "../passkeyActions.js";

const http = (status, detail, headers = {}) => new AxiosError("x", "ERR_BAD_REQUEST", undefined, undefined, { status, data: { detail }, headers });
const reauth = () => http(403, { code: "passkey_reauth_required", message: "Confirme sua senha atual para cadastrar uma biometria." });
const tooMany = () => http(429, { code: "too_many_attempts", retry_after: 120 });
const OPTIONS = { challenge_id: "c1", options: { challenge: "abc" } };

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(startRegistration).mockResolvedValue({ id: "cred" });
  vi.mocked(verifyRegistration).mockResolvedValue({ id: "p1" });
});

describe("registerThisDevice password step", () => {
  it("does not ask for a password when the backend does not require it", async () => {
    vi.mocked(getRegistrationOptions).mockResolvedValue(OPTIONS);
    const requestPassword = vi.fn();
    await registerThisDevice({ requestPassword });
    expect(requestPassword).not.toHaveBeenCalled();
    expect(getRegistrationOptions).toHaveBeenCalledWith();
  });

  it("on passkey_reauth_required asks, retries with the password, then runs the ceremony", async () => {
    vi.mocked(getRegistrationOptions).mockRejectedValueOnce(reauth()).mockResolvedValueOnce(OPTIONS);
    const requestPassword = vi.fn().mockResolvedValue("s3nha");
    await registerThisDevice({ requestPassword });
    expect(requestPassword).toHaveBeenCalledWith({ incorrect: false });
    expect(getRegistrationOptions).toHaveBeenLastCalledWith("s3nha");
    expect(startRegistration).toHaveBeenCalledWith({ optionsJSON: OPTIONS.options });
    expect(verifyRegistration).toHaveBeenCalled();
  });

  it("asks again flagged as incorrect when the retry still returns 403", async () => {
    vi.mocked(getRegistrationOptions).mockRejectedValueOnce(reauth()).mockRejectedValueOnce(reauth()).mockResolvedValueOnce(OPTIONS);
    const requestPassword = vi.fn().mockResolvedValueOnce("errada").mockResolvedValueOnce("certa");
    await registerThisDevice({ requestPassword });
    expect(requestPassword.mock.calls.map((c) => c[0])).toEqual([{ incorrect: false }, { incorrect: true }]);
    expect(getRegistrationOptions).toHaveBeenLastCalledWith("certa");
  });

  it("cancelling the prompt aborts quietly, without starting the ceremony", async () => {
    vi.mocked(getRegistrationOptions).mockRejectedValue(reauth());
    const error = await registerThisDevice({ requestPassword: vi.fn().mockResolvedValue(null) }).catch((e) => e);
    expect(describeRegisterError(error)).toBeNull();
    expect(startRegistration).not.toHaveBeenCalled();
  });

  it("a 429 on the password retry stops with the friendly message", async () => {
    vi.mocked(getRegistrationOptions).mockRejectedValueOnce(reauth()).mockRejectedValueOnce(tooMany());
    const requestPassword = vi.fn().mockResolvedValue("x");
    const error = await registerThisDevice({ requestPassword }).catch((e) => e);
    expect(requestPassword).toHaveBeenCalledTimes(1);
    expect(describeRegisterError(error)).toBe(TOO_MANY_ATTEMPTS);
  });

  it("without a prompt handler the 403 surfaces with the backend message", async () => {
    vi.mocked(getRegistrationOptions).mockRejectedValue(reauth());
    const error = await registerThisDevice().catch((e) => e);
    expect(describeRegisterError(error)).toBe("Confirme sua senha atual para cadastrar uma biometria.");
  });
});

describe("429 helpers", () => {
  it("describeLoginError turns 429 into the friendly message and keeps cancel silent", () => {
    expect(describeLoginError(tooMany(), "fallback")).toBe(TOO_MANY_ATTEMPTS);
    expect(describeLoginError(Object.assign(new Error("x"), { name: "NotAllowedError" }), "fallback")).toBeNull();
    expect(describeLoginError(new Error("boom"), "fallback")).toBe("fallback");
  });

  it("retryAfterSeconds reads the body, then the header", () => {
    expect(retryAfterSeconds(tooMany())).toBe(120);
    expect(retryAfterSeconds(http(429, { code: "too_many_attempts" }, { "retry-after": "45" }))).toBe(45);
    expect(retryAfterSeconds(http(429, {}))).toBeNull();
  });
});

const notAllowed = () => Object.assign(new Error("x"), { name: "NotAllowedError" });

describe("registration gesture and supersession", () => {
  it("a NotAllowedError that comes back at once carries the options so the screen can offer 'Tocar para continuar'", async () => {
    vi.mocked(getRegistrationOptions).mockResolvedValue(OPTIONS);
    vi.mocked(startRegistration).mockRejectedValueOnce(notAllowed());
    const error = await registerThisDevice().catch((e) => e);
    expect(error.gestureLost).toBe(true);
    expect(error.pendingCeremony).toBe(OPTIONS);
    expect(describeRegisterError(error)).toBe(GESTURE_LOST);
    // The fresh tap reuses the same options (no new network round trip) and finishes the registration.
    vi.mocked(getRegistrationOptions).mockClear();
    await resumeRegistration(error.pendingCeremony);
    expect(getRegistrationOptions).not.toHaveBeenCalled();
    expect(verifyRegistration).toHaveBeenCalledWith(expect.objectContaining({ challenge_id: "c1" }));
  });

  it("a slow NotAllowedError (the user looked at the dialog and closed it) stays a quiet cancel", async () => {
    vi.mocked(getRegistrationOptions).mockResolvedValue(OPTIONS);
    vi.mocked(startRegistration).mockImplementationOnce(() => new Promise((_, reject) => { setTimeout(() => reject(notAllowed()), 1700); }));
    const error = await registerThisDevice().catch((e) => e);
    expect(error.gestureLost).toBeUndefined();
    expect(describeRegisterError(error)).toBeNull();
  });

  it("a superseded registration never reaches verify", async () => {
    vi.mocked(getRegistrationOptions).mockResolvedValue(OPTIONS);
    let current = true;
    vi.mocked(startRegistration).mockImplementationOnce(async () => { current = false; return { id: "cred" }; });
    const error = await registerThisDevice({ isCurrent: () => current }).catch((e) => e);
    expect(error.name).toBe("AbortError");
    expect(verifyRegistration).not.toHaveBeenCalled();
  });

  it("a registration superseded before the ceremony never opens it", async () => {
    vi.mocked(getRegistrationOptions).mockResolvedValue(OPTIONS);
    await registerThisDevice({ isCurrent: () => false }).catch(() => {});
    expect(startRegistration).not.toHaveBeenCalled();
  });
});
