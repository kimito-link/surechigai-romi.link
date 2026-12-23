export const AUTH: Readonly<{ LOADING: "loading"; SIGNED_IN: "signed-in"; SIGNED_OUT: "signed-out"; UNKNOWN: "unknown" }>;
export type AuthStatus = "loading" | "signed-in" | "signed-out" | "unknown";
export type AuthStateValue = { status: AuthStatus; user: any };
export const initialAuthState: AuthStateValue;
export function resolveAuthState(p: {
  fetchMe: (opts: { signal?: AbortSignal }) => Promise<{ status: number; json?: () => Promise<any> }>;
  timeoutMs?: number;
}): Promise<AuthStateValue>;
export function nextAuthState(prev: AuthStateValue | undefined, result: AuthStateValue | undefined): AuthStateValue;
export function authView(state: AuthStateValue | undefined): {
  showGuestCta: boolean;
  showAccount: boolean;
  showPlaceholder: boolean;
};
