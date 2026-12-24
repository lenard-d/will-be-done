import {
  createFileRoute,
  Link,
  redirect,
  useNavigate,
} from "@tanstack/react-router";
import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { authUtils } from "@/lib/auth";
import { useTRPC } from "@/lib/trpc";
import { Turnstile } from "@marsidev/react-turnstile";
import {
  AuthError,
  AuthField,
  AuthLayout,
  AuthSubmit,
  authLinkClassName,
} from "@/components/Auth/AuthLayout";

export const Route = createFileRoute("/signup")({
  component: SignupPage,
  beforeLoad: () => {
    if (authUtils.isAuthenticated()) {
      throw redirect({ to: "/spaces" });
    }
  },
});

function SignupPage() {
  const navigate = useNavigate();
  const trpc = useTRPC();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const [captchaToken, setCaptchaToken] = useState<string | null>(null);

  const captchaConfigQuery = useQuery(trpc.getCaptchaConfig.queryOptions());

  const captchaEnabled = captchaConfigQuery.data?.enabled ?? false;
  const captchaSiteKey = captchaConfigQuery.data?.siteKey;

  const registerMutation = useMutation(
    trpc.register.mutationOptions({
      onSuccess: (result) => {
        authUtils.setToken(result.token);
        authUtils.setUserId(result.userId);

        void navigate({ to: "/spaces" });
      },
    }),
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    if (password !== confirmPassword) {
      setError(
        "The two passwords are different. Type the same password twice.",
      );
      return;
    }

    registerMutation.mutate({
      email,
      password,
      ...(captchaToken ? { captchaToken } : {}),
    });
  };

  return (
    <AuthLayout
      title="Create your account"
      subtitle="Plan your days and projects in one place."
      footer={
        <>
          Already have an account?{" "}
          <Link to="/login" className={authLinkClassName}>
            Sign in
          </Link>
        </>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <AuthField
          id="email"
          label="Email"
          type="email"
          autoComplete="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="you@example.com"
        />
        <AuthField
          id="password"
          label="Password"
          hint="At least 8 characters."
          type="password"
          autoComplete="new-password"
          minLength={8}
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        <AuthField
          id="confirm-password"
          label="Confirm password"
          type="password"
          autoComplete="new-password"
          minLength={8}
          required
          value={confirmPassword}
          onChange={(e) => setConfirmPassword(e.target.value)}
        />
        {captchaEnabled && captchaSiteKey && (
          <Turnstile
            siteKey={captchaSiteKey}
            onSuccess={setCaptchaToken}
            options={{ theme: "dark" }}
          />
        )}
        {(error || registerMutation.error) && (
          <AuthError>
            {error ||
              (registerMutation.error instanceof Error
                ? registerMutation.error.message
                : "Sign up failed. Try again.")}
          </AuthError>
        )}
        <AuthSubmit
          isPending={registerMutation.isPending}
          pendingLabel="Creating account…"
          disabled={captchaEnabled && !captchaToken}
        >
          Create account
        </AuthSubmit>
      </form>
    </AuthLayout>
  );
}
