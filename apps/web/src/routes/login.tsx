import {
  createFileRoute,
  Link,
  redirect,
  useNavigate,
} from "@tanstack/react-router";
import { useState, useEffect } from "react";
import { useMutation } from "@tanstack/react-query";
import { authUtils } from "@/lib/auth";
import { useTRPC } from "@/lib/trpc";
import {
  Popover,
  PopoverTrigger,
  PopoverContent,
} from "@/components/ui/popover";
import {
  AuthError,
  AuthField,
  AuthLayout,
  AuthSubmit,
  authInputClassName,
  authLinkClassName,
} from "@/components/Auth/AuthLayout";

export const Route = createFileRoute("/login")({
  component: LoginPage,
  beforeLoad: () => {
    if (authUtils.isAuthenticated() && authUtils.getUserId()) {
      const lastUsedSpaceId = authUtils.getLastUsedSpaceId();
      if (lastUsedSpaceId) {
        throw redirect({
          to: "/spaces/$spaceId/dates",
          params: {
            spaceId: lastUsedSpaceId,
          },
        });
      } else {
        throw redirect({ to: "/spaces" });
      }
    }
  },
});

function isElectron(): boolean {
  return typeof window !== "undefined" && !!window.desktopApi;
}

function ServerIndicator() {
  const [inputUrl, setInputUrl] = useState("");
  const [displayHost, setDisplayHost] = useState(window.location.host);
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    // Pre-fill the input with the stored server URL for editing
    void window.desktopApi?.getServerUrl().then((url) => {
      setInputUrl(url);
      try {
        setDisplayHost(new URL(url).host);
      } catch {
        setDisplayHost(url);
      }
    });
  }, []);

  const handleSave = async () => {
    const trimmed = inputUrl.trim();
    if (!trimmed) return;
    try {
      new URL(trimmed);
    } catch {
      setError("Please enter a valid URL.");
      return;
    }

    setSaving(true);
    setError("");

    try {
      await window.desktopApi?.setServerUrl(trimmed);
      setOpen(false);
    } catch (error) {
      setError(
        error instanceof Error
          ? error.message
          : "Failed to reconnect to this server.",
      );
    } finally {
      setSaving(false);
    }
  };

  const handleReset = async () => {
    setResetting(true);
    await window.desktopApi?.resetServerUrl();
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={`Server: ${displayHost}. Change server`}
          className="flex min-h-9 cursor-pointer items-center gap-2 rounded-md bg-surface-elevated px-3 text-[12px] text-content-tinted ring-1 ring-ring hover:text-content"
        >
          <svg
            className="h-3 w-3 text-emerald-400"
            viewBox="0 0 24 24"
            fill="currentColor"
          >
            <circle cx="12" cy="12" r="6" />
          </svg>
          <span className="max-w-[180px] truncate">{displayHost}</span>
          <svg
            className="h-3 w-3 opacity-50"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={2}
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M19.5 8.25l-7.5 7.5-7.5-7.5"
            />
          </svg>
        </button>
      </PopoverTrigger>
      <PopoverContent
        align="center"
        sideOffset={8}
        className="w-80 rounded-lg p-4"
      >
        <div className="space-y-3">
          <label
            htmlFor="server-url"
            className="block text-[13px] font-medium text-content-tinted"
          >
            Server URL
          </label>
          <input
            id="server-url"
            type="url"
            value={inputUrl}
            onChange={(e) => {
              setInputUrl(e.target.value);
              setError("");
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") void handleSave();
            }}
            className={authInputClassName}
            placeholder="https://app.will-be-done.app"
          />
          {error && <AuthError>{error}</AuthError>}
          <button
            onClick={() => void handleSave()}
            disabled={saving}
            className="h-11 w-full cursor-pointer rounded-md bg-accent px-3 text-[13px] font-medium text-white hover:bg-accent-hover disabled:opacity-60 sm:h-9"
          >
            {saving ? "Connecting…" : "Save and reconnect"}
          </button>
          <button
            onClick={() => void handleReset()}
            disabled={resetting}
            className="h-11 w-full cursor-pointer rounded-md px-3 text-[13px] text-content-tinted hover:bg-surface-elevated hover:text-content disabled:opacity-60 sm:h-9"
          >
            {resetting ? "Resetting…" : "Use default server"}
          </button>
        </div>
      </PopoverContent>
    </Popover>
  );
}

function LoginPage() {
  const navigate = useNavigate();
  const trpc = useTRPC();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const loginMutation = useMutation(
    trpc.login.mutationOptions({
      onSuccess: (result) => {
        authUtils.setToken(result.token);
        authUtils.setUserId(result.userId);

        void navigate({ to: "/spaces" });
      },
    }),
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    loginMutation.mutate({ email, password });
  };

  return (
    <AuthLayout
      title="Welcome back"
      subtitle="Sign in to Will Be Done."
      topSlot={isElectron() ? <ServerIndicator /> : undefined}
      footer={
        <>
          No account yet?{" "}
          <Link to="/signup" className={authLinkClassName}>
            Create one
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
          type="password"
          autoComplete="current-password"
          minLength={8}
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        {loginMutation.error && (
          <AuthError>
            {loginMutation.error instanceof Error
              ? loginMutation.error.message
              : "Sign in failed. Check your email and password."}
          </AuthError>
        )}
        <AuthSubmit
          isPending={loginMutation.isPending}
          pendingLabel="Signing in…"
        >
          Sign in
        </AuthSubmit>
      </form>
    </AuthLayout>
  );
}
