import { useState } from "react";
import type { FormEvent } from "react";
import type { Location } from "react-router-dom";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { registerSchema } from "@teampulse/shared";
import { useRegister } from "../hooks/useAuth";

const inputClasses =
  "rounded border border-slate-300 bg-white px-2 py-1.5 text-sm text-ink focus:border-primary focus:outline-none";

function Register() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [validationError, setValidationError] = useState<string | null>(null);
  const register = useRegister();
  const navigate = useNavigate();
  const location = useLocation();

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    setValidationError(null);

    if (password !== confirmPassword) {
      setValidationError("Passwords do not match");
      return;
    }

    const result = registerSchema.safeParse({ name, email, password });
    if (!result.success) {
      setValidationError(result.error.issues[0]?.message ?? "Invalid input");
      return;
    }

    register.mutate(result.data, {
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
        <h1 className="text-lg font-semibold text-ink">Create your TeamPulse account</h1>

        {(validationError || register.isError) && (
          <div className="rounded border border-danger/30 bg-danger/10 p-3 text-sm text-danger">
            {validationError ??
              (register.error instanceof Error ? register.error.message : "Registration failed")}
          </div>
        )}

        <label htmlFor="register-name" className="text-xs font-medium text-slate-600">
          Name
        </label>
        <input
          id="register-name"
          className={inputClasses}
          value={name}
          onChange={(event) => setName(event.target.value)}
          autoFocus
          required
        />

        <label htmlFor="register-email" className="text-xs font-medium text-slate-600">
          Email
        </label>
        <input
          id="register-email"
          type="email"
          className={inputClasses}
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          required
        />

        <label htmlFor="register-password" className="text-xs font-medium text-slate-600">
          Password
        </label>
        <input
          id="register-password"
          type="password"
          className={inputClasses}
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          required
        />

        <label htmlFor="register-confirm-password" className="text-xs font-medium text-slate-600">
          Confirm password
        </label>
        <input
          id="register-confirm-password"
          type="password"
          className={inputClasses}
          value={confirmPassword}
          onChange={(event) => setConfirmPassword(event.target.value)}
          required
        />

        <button
          type="submit"
          className="mt-2 rounded bg-primary px-3 py-1.5 text-sm font-medium text-white disabled:opacity-60"
          disabled={register.isPending}
        >
          {register.isPending ? "Creating account…" : "Create account"}
        </button>

        <p className="text-center text-sm text-slate-600">
          Already have an account?{" "}
          <Link to="/login" className="font-medium text-primary hover:text-primary-dark">
            Log in
          </Link>
        </p>
      </form>
    </div>
  );
}

export default Register;
