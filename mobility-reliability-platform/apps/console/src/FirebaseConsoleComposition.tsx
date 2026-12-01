import { FormEvent, useEffect, useMemo, useState } from "react";
import { getApp, getApps, initializeApp, type FirebaseApp } from "firebase/app";
import {
  browserLocalPersistence,
  getAuth,
  onAuthStateChanged,
  setPersistence,
  signInWithEmailAndPassword,
  signOut,
  type Auth,
  type User,
} from "firebase/auth";
import {
  getToken as getAppCheckToken,
  initializeAppCheck,
  ReCaptchaV3Provider,
  type AppCheck,
} from "firebase/app-check";
import { doc, getDoc, getFirestore, type Firestore } from "firebase/firestore";

import App from "./App";
import { productConfig } from "./productConfig";
import { FirebaseOperationsRepository } from "./data/productOperationsRepository";
import {
  normalizeTenantCandidates,
  parseAccessibleTenant,
  selectInitialTenantId,
  type TenantOption,
} from "./tenantAccess";

const selectedTenantStorageKey = "surisuri.console.selectedTenantId";

type FirebaseConsoleRuntime = {
  app: FirebaseApp;
  auth: Auth;
  appCheck: AppCheck;
  firestore: Firestore;
  operationsBaseUrl: string;
  commandBaseUrl?: string;
  tenantCandidates: string[];
  defaultTenantId?: string;
};

let runtimePromise: Promise<FirebaseConsoleRuntime> | undefined;

const requiredEnv = (name: string, value: string | undefined): string => {
  const normalized = value?.trim();
  if (!normalized) throw new Error(`${name} 설정이 필요합니다.`);
  return normalized;
};

function initializeRuntime(): Promise<FirebaseConsoleRuntime> {
  runtimePromise ??= Promise.resolve().then(async () => {
    const apiKey = requiredEnv("VITE_FIREBASE_API_KEY", import.meta.env.VITE_FIREBASE_API_KEY);
    const authDomain = requiredEnv("VITE_FIREBASE_AUTH_DOMAIN", import.meta.env.VITE_FIREBASE_AUTH_DOMAIN);
    const projectId = requiredEnv("VITE_FIREBASE_PROJECT_ID", import.meta.env.VITE_FIREBASE_PROJECT_ID);
    const appId = requiredEnv("VITE_FIREBASE_APP_ID", import.meta.env.VITE_FIREBASE_APP_ID);
    const siteKey = requiredEnv(
      "VITE_FIREBASE_APP_CHECK_SITE_KEY",
      import.meta.env.VITE_FIREBASE_APP_CHECK_SITE_KEY,
    );
    const operationsBaseUrl = requiredEnv(
      "VITE_FIREBASE_FUNCTIONS_BASE_URL",
      import.meta.env.VITE_FIREBASE_FUNCTIONS_BASE_URL,
    );
    const defaultTenantId = import.meta.env.VITE_DEFAULT_TENANT_ID?.trim() || undefined;
    const tenantCandidates = normalizeTenantCandidates(
      [import.meta.env.VITE_TENANT_IDS, defaultTenantId].filter(Boolean).join(","),
    );
    if (!tenantCandidates.length) throw new Error("VITE_TENANT_IDS 설정이 필요합니다.");

    if (import.meta.env.DEV && import.meta.env.VITE_FIREBASE_APP_CHECK_DEBUG === "true") {
      (globalThis as typeof globalThis & { FIREBASE_APPCHECK_DEBUG_TOKEN?: boolean }).FIREBASE_APPCHECK_DEBUG_TOKEN = true;
    }

    const app = getApps().length
      ? getApp()
      : initializeApp({ apiKey, authDomain, projectId, appId });
    const auth = getAuth(app);
    await setPersistence(auth, browserLocalPersistence);
    const appCheck = initializeAppCheck(app, {
      provider: new ReCaptchaV3Provider(siteKey),
      isTokenAutoRefreshEnabled: true,
    });

    return {
      app,
      auth,
      appCheck,
      firestore: getFirestore(app),
      operationsBaseUrl,
      ...(import.meta.env.VITE_FIREBASE_COMMAND_BASE_URL?.trim()
        ? { commandBaseUrl: import.meta.env.VITE_FIREBASE_COMMAND_BASE_URL.trim() }
        : {}),
      tenantCandidates,
      ...(defaultTenantId ? { defaultTenantId } : {}),
    };
  });
  return runtimePromise;
}

const firebaseErrorCode = (error: unknown): string | undefined =>
  error && typeof error === "object" && "code" in error && typeof error.code === "string"
    ? error.code.replace(/^firebase\//, "")
    : undefined;

async function discoverAccessibleTenants(runtime: FirebaseConsoleRuntime, user: User) {
  const results = await Promise.allSettled(
    runtime.tenantCandidates.map(async (tenantId) => {
      const [tenantSnapshot, membershipSnapshot] = await Promise.all([
        getDoc(doc(runtime.firestore, "tenants", tenantId)),
        getDoc(doc(runtime.firestore, "tenants", tenantId, "memberships", user.uid)),
      ]);
      if (!tenantSnapshot.exists() || !membershipSnapshot.exists()) return null;
      return parseAccessibleTenant({
        candidateTenantId: tenantId,
        uid: user.uid,
        tenant: tenantSnapshot.data(),
        membership: membershipSnapshot.data(),
      });
    }),
  );

  const accessible = results.flatMap((result) =>
    result.status === "fulfilled" && result.value ? [result.value] : [],
  );
  if (accessible.length) return accessible;

  const unexpectedFailure = results.find(
    (result): result is PromiseRejectedResult =>
      result.status === "rejected" &&
      !["permission-denied", "not-found"].includes(firebaseErrorCode(result.reason) ?? ""),
  );
  if (unexpectedFailure) throw unexpectedFailure.reason;
  return [];
}

function CompositionMessage({ title, detail }: { title: string; detail: string }) {
  return (
    <main className="composition-shell">
      <section className="composition-card" role="status">
        <div className="composition-brand">
          <strong>{productConfig.productName}</strong>
          <span>{productConfig.consoleLabel}</span>
        </div>
        <h1>{title}</h1>
        <p>{detail}</p>
      </section>
    </main>
  );
}

export default function FirebaseConsoleComposition() {
  const [runtime, setRuntime] = useState<FirebaseConsoleRuntime | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [authResolved, setAuthResolved] = useState(false);
  const [tenants, setTenants] = useState<TenantOption[]>([]);
  const [selectedTenantId, setSelectedTenantId] = useState<string | null>(null);
  const [loadingTenants, setLoadingTenants] = useState(false);
  const [error, setError] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [signingIn, setSigningIn] = useState(false);

  useEffect(() => {
    let unsubscribe: () => void = () => {};
    let cancelled = false;
    void initializeRuntime().then(
      (nextRuntime) => {
        if (cancelled) return;
        setRuntime(nextRuntime);
        unsubscribe = onAuthStateChanged(nextRuntime.auth, (nextUser) => {
          setUser(nextUser);
          setAuthResolved(true);
          setError("");
        });
      },
      (nextError: unknown) => {
        if (!cancelled) setError(nextError instanceof Error ? nextError.message : "Firebase 초기화에 실패했습니다.");
      },
    );
    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!runtime || !user) {
      setTenants([]);
      setSelectedTenantId(null);
      return;
    }
    let cancelled = false;
    setLoadingTenants(true);
    setTenants([]);
    setSelectedTenantId(null);
    void discoverAccessibleTenants(runtime, user).then(
      (nextTenants) => {
        if (cancelled) return;
        setTenants(nextTenants);
        const storedTenantId = window.localStorage.getItem(selectedTenantStorageKey);
        setSelectedTenantId(
          selectInitialTenantId(nextTenants, storedTenantId ?? runtime.defaultTenantId),
        );
        setLoadingTenants(false);
      },
      (nextError: unknown) => {
        if (cancelled) return;
        setLoadingTenants(false);
        setError(nextError instanceof Error ? nextError.message : "기관 접근 권한을 확인하지 못했습니다.");
      },
    );
    return () => {
      cancelled = true;
    };
  }, [runtime, user]);

  const selectedTenant = tenants.find((tenant) => tenant.tenantId === selectedTenantId) ?? null;
  const repository = useMemo(() => {
    if (!runtime || !user || !selectedTenant) return null;
    return new FirebaseOperationsRepository({
      tokens: {
        tenantId: selectedTenant.tenantId,
        getIdToken: () => user.getIdToken(),
        getAppCheckToken: async () => (await getAppCheckToken(runtime.appCheck, false)).token,
      },
      baseUrl: runtime.operationsBaseUrl,
      ...(runtime.commandBaseUrl ? { commandBaseUrl: runtime.commandBaseUrl } : {}),
    });
  }, [runtime, selectedTenant, user]);

  const submitSignIn = async (event: FormEvent) => {
    event.preventDefault();
    if (!runtime) return;
    setSigningIn(true);
    setError("");
    try {
      await signInWithEmailAndPassword(runtime.auth, email.trim(), password);
      setPassword("");
    } catch (nextError) {
      const code = firebaseErrorCode(nextError);
      setError(
        code === "auth/invalid-credential" || code === "invalid-credential"
          ? "이메일 또는 비밀번호가 올바르지 않습니다."
          : nextError instanceof Error
            ? nextError.message
            : "로그인하지 못했습니다.",
      );
    } finally {
      setSigningIn(false);
    }
  };

  const selectTenant = (tenantId: string) => {
    if (!tenants.some((tenant) => tenant.tenantId === tenantId)) return;
    window.localStorage.setItem(selectedTenantStorageKey, tenantId);
    setSelectedTenantId(tenantId);
  };

  if (error && !runtime) {
    return <CompositionMessage title="콘솔 설정을 확인해 주세요" detail={error} />;
  }
  if (!runtime || !authResolved) {
    return <CompositionMessage title="안전하게 연결하는 중입니다" detail="Firebase 인증과 App Check를 초기화하고 있습니다." />;
  }
  if (!user) {
    return (
      <main className="composition-shell">
        <form className="composition-card sign-in-card" onSubmit={submitSignIn}>
          <div className="composition-brand">
            <strong>{productConfig.productName}</strong>
            <span>{productConfig.consoleLabel}</span>
          </div>
          <h1>기관 담당자 로그인</h1>
          <p>소속 기관에서 등록한 Firebase 계정으로 로그인해 주세요.</p>
          <label htmlFor="console-email">이메일</label>
          <input id="console-email" type="email" autoComplete="username" value={email} onChange={(event) => setEmail(event.target.value)} required />
          <label htmlFor="console-password">비밀번호</label>
          <input id="console-password" type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} required />
          {error && <div className="composition-error" role="alert">{error}</div>}
          <button className="primary-button" type="submit" disabled={signingIn}>
            {signingIn ? "로그인 중…" : "로그인"}
          </button>
        </form>
      </main>
    );
  }
  if (loadingTenants) {
    return <CompositionMessage title="소속 기관을 확인하는 중입니다" detail="현재 계정의 활성 멤버십과 운영 권한을 확인하고 있습니다." />;
  }
  if (!selectedTenant || !repository) {
    return (
      <main className="composition-shell">
        <section className="composition-card">
          <div className="composition-brand"><strong>{productConfig.productName}</strong><span>{productConfig.consoleLabel}</span></div>
          <h1>접근 가능한 기관이 없습니다</h1>
          <p>{error || "활성 case_worker 또는 tenant_admin 멤버십이 등록되어 있는지 확인해 주세요."}</p>
          <button className="ghost-button" type="button" onClick={() => void signOut(runtime.auth)}>로그아웃</button>
        </section>
      </main>
    );
  }

  return (
    <App
      key={selectedTenant.tenantId}
      repository={repository}
      tenant={selectedTenant}
      tenants={tenants}
      operatorName={user.displayName || user.email || productConfig.operatorName}
      onTenantChange={selectTenant}
      onSignOut={() => void signOut(runtime.auth)}
    />
  );
}
