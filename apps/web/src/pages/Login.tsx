import { useState } from "react";
import type { FormEvent } from "react";
import type { Location } from "react-router-dom";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { loginSchema } from "@teampulse/shared";
import { useLogin } from "../hooks/useAuth";

const inputClasses =
  "rounded border border-slate-300 bg-white px-2 py-1.5 text-sm text-ink focus:border-primary focus:outline-none";

function Login() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [validationError, setValidationError] = useState<string | null>(null);
  const login = useLogin();
  const navigate = useNavigate();
  const location = useLocation();

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    setValidationError(null);

    const result = loginSchema.safeParse({ email, password });
    if (!result.success) {
      setValidationError(result.error.issues[0]?.message ?? "Invalid input");
      return;
    }

    login.mutate(result.data, {
      onSuccess: () => {
        const from = (location.state as { from?: Location })?.from;
        navigate(from?.pathname ?? "/", { replace: true });
      },
    });
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50">
      <form
        className="mx-auto flex w-full max-w-sm flex-col gap-3 rounded-lg border border-slate-200 bg-white p-8 shadow-sm"
        onSubmit={handleSubmit}
        noValidate
      >
        <h1 className="text-lg font-semibold text-ink">Log in to TeamPulse</h1>

        {(validationError || login.isError) && (
          <div className="rounded border border-danger/30 bg-danger/10 p-3 text-sm text-danger">
            {validationError ?? (login.error instanceof Error ? login.error.message : "Login failed")}
          </div>
        )}

        <label htmlFor="login-email" className="text-xs font-medium text-slate-600">
          Email
        </label>
        <input
          id="login-email"
          type="email"
          className={inputClasses}
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          autoFocus
          required
        />

        <label htmlFor="login-password" className="text-xs font-medium text-slate-600">
          Password
        </label>
        <input
          id="login-password"
          type="password"
          className={inputClasses}
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          required
        />

        <button
          type="submit"
          className="mt-2 rounded bg-primary px-3 py-1.5 text-sm font-medium text-white disabled:opacity-60"
          disabled={login.isPending}
        >
          {login.isPending ? "Signing in…" : "Log in"}
        </button>

        <p className="text-center text-sm text-slate-600">
          Don&apos;t have an account?{" "}
          <Link to="/register" className="font-medium text-primary hover:text-primary-dark">
            Register
          </Link>
        </p>
      </form>
    </div>
  );
}

export default Login;
