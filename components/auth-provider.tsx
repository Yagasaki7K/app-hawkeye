"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import {
  onIdTokenChanged,
  signInWithPopup,
  signOut,
  type User,
} from "firebase/auth";
import { getClientAuth, googleProvider } from "@/lib/firebase/client";
import type { UserRole } from "@/lib/types";

interface AuthContextValue {
  user: User | null;
  role: UserRole | null;
  loading: boolean;
  signInWithGoogle: () => Promise<void>;
  signOutUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [role, setRole] = useState<UserRole | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const unsubscribe = onIdTokenChanged(getClientAuth(), async (nextUser) => {
      setUser(nextUser);
      if (!nextUser) {
        setRole(null);
        setLoading(false);
        return;
      }
      try {
        const token = await nextUser.getIdToken();
        const response = await fetch("/api/me", {
          headers: { authorization: `Bearer ${token}` },
          cache: "no-store",
        });
        if (response.ok) {
          const data = (await response.json()) as { role?: string };
          setRole(data.role === "admin" ? "admin" : "user");
        } else {
          setRole("user");
        }
      } catch {
        setRole("user");
      }
      setLoading(false);
    });
    return () => unsubscribe();
  }, []);

  const signInWithGoogle = useCallback(async () => {
    await signInWithPopup(getClientAuth(), googleProvider());
  }, []);

  const signOutUser = useCallback(async () => {
    await signOut(getClientAuth());
  }, []);

  return (
    <AuthContext.Provider
      value={{ user, role, loading, signInWithGoogle, signOutUser }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth precisa estar dentro de AuthProvider.");
  }
  return context;
}
