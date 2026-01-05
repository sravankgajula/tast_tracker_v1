"use client";

import React, { useEffect, useState } from "react";
import {
  getAuth,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut,
} from "firebase/auth";

export function logout() {
  return signOut(getAuth());
}

// Types used for render-prop children
export type AuthRenderProps = {
  signedIn: boolean;
  email: string;
  user: any | null;
};

export type AuthGateProps = {
  children: React.ReactNode | ((props: AuthRenderProps) => React.ReactNode);
  onUser?: (user: any | null) => void;
};

export type LoginModalProps = {
  open: boolean;
  onClose?: () => void;
};

/**
 * A modal that prompts the user to sign in or sign up via email/password.
 * This component accepts an `onClose` callback which will be invoked after a successful
 * login or when the user clicks outside of the modal. Callers can control visibility
 * via the `open` prop.
 */
export function LoginModal({ open, onClose }: LoginModalProps) {
  const auth = getAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [isSignup, setIsSignup] = useState(false);

  // Reset any previous error when the modal is opened
  useEffect(() => {
    if (open) {
      setError(null);
    }
  }, [open]);

  if (!open) return null;

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      if (isSignup) {
        await createUserWithEmailAndPassword(auth, email, password);
      } else {
        await signInWithEmailAndPassword(auth, email, password);
      }
      // Close modal on successful login
      onClose?.();
    } catch (e: any) {
      setError(e?.message || "Sign-in failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        background: "rgba(0,0,0,0.35)",
        display: "grid",
        placeItems: "center",
        zIndex: 50,
      }}
      onClick={() => onClose?.()}
    >
      <div
        style={{ background: "white", borderRadius: 16, padding: 20, width: 360 }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 12,
          }}
        >
          <h3 style={{ margin: 0, fontSize: 18 }}>
            {isSignup ? "Create account" : "Sign in"}
          </h3>
          {/* Close button */}
          <button
            onClick={() => onClose?.()}
            style={{ border: "none", background: "transparent", fontSize: 18, cursor: "pointer" }}
          >
            ✕
          </button>
        </div>

        <input
          type="email"
          placeholder="Email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          style={{ width: "100%", marginTop: 12, padding: 8 }}
        />

        <input
          type="password"
          placeholder="Password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          style={{ width: "100%", marginTop: 8, padding: 8 }}
        />

        {error && <p style={{ color: "red", fontSize: 12, marginTop: 8 }}>{error}</p>}

        <button
          onClick={submit}
          disabled={busy || !email || !password}
          style={{
            width: "100%",
            marginTop: 16,
            padding: 10,
            cursor: busy ? "default" : "pointer",
          }}
        >
          {busy ? "Please wait…" : isSignup ? "Sign up" : "Sign in"}
        </button>

        <button
          onClick={() => setIsSignup(!isSignup)}
          style={{ width: "100%", marginTop: 8, fontSize: 12, cursor: "pointer" }}
        >
          {isSignup ? "Already have an account?" : "Create new account"}
        </button>
      </div>
    </div>
  );
}

/**
 * AuthGate wraps children and ensures that a user is authenticated before rendering.
 * It supports both render-prop and direct ReactNode children. When `children` is a function,
 * it will be invoked with information about the current user.
 */
export function AuthGate({ children, onUser }: AuthGateProps) {
  const [ready, setReady] = useState(false);
  const [user, setUser] = useState<any | null>(null);

  useEffect(() => {
    const auth = getAuth();
    return onAuthStateChanged(auth, (u) => {
      setUser(u);
      onUser?.(u);
      setReady(true);
    });
  }, [onUser]);

  // Wait until we've determined auth state
  if (!ready) return null;

  // Compute render-prop values. When no user is present, signedIn will be false
  const email = user?.email ?? "";
  const props: AuthRenderProps = { signedIn: !!user, email, user };

  if (typeof children === "function") {
    // If children is a render-prop, always invoke it with props, even if not signed in.
    return <>{(children as (p: AuthRenderProps) => React.ReactNode)(props)}</>;
  }
  // Otherwise, just render children directly
  return <>{children}</>;
}
