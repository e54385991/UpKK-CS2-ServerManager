import type { Instrumentation } from "next";

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function errorDigest(error: unknown): string | undefined {
  if (typeof error !== "object" || error === null || !("digest" in error)) {
    return undefined;
  }
  const digest = (error as { digest?: unknown }).digest;
  return typeof digest === "string" ? digest : undefined;
}

/**
 * Structured server-error hook for the standalone runtime. Next already logs
 * the error; this adds the route classification without request headers,
 * cookies or query strings, which can contain credentials or tokens.
 */
export const onRequestError: Instrumentation.onRequestError = (
  error,
  request,
  context,
) => {
  console.error(
    "[next-request-error]",
    JSON.stringify({
      message: errorMessage(error),
      digest: errorDigest(error) ?? null,
      method: request.method,
      path: request.path,
      routerKind: context.routerKind,
      routePath: context.routePath,
      routeType: context.routeType,
    }),
  );
};
