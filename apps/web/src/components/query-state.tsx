import { describeGarminError } from "@coach/core";
import { AlertCircle } from "lucide-react";
import type { ReactNode } from "react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { ApiError } from "@/lib/api";
import type { ApiQuery } from "@/lib/queries";

interface Problem {
  title: string;
  detail: string;
}

/** What to tell the Athlete when a request fails: never a blank chart. */
export function describeProblem(error: unknown): Problem {
  if (!(error instanceof ApiError) || error.status === 0) {
    return {
      title: "Couldn't reach the Coach",
      detail: "Check your connection and try again.",
    };
  }
  const body = error.body;
  if (body?.error === "garmin") {
    return describeGarminError(body.code, body.retryAfterSeconds);
  }
  if (error.status === 404) {
    return { title: "Not found", detail: "Garmin has nothing here." };
  }
  if (error.status === 400) {
    return { title: "Bad request", detail: body?.message ?? "" };
  }
  return {
    title: "Something went wrong",
    detail: `The Coach answered ${error.status}.`,
  };
}

export function ProblemAlert({ error }: { error: unknown }) {
  const { title, detail } = describeProblem(error);
  return (
    <Alert variant="destructive">
      <AlertCircle />
      <AlertTitle>{title}</AlertTitle>
      {detail && <AlertDescription>{detail}</AlertDescription>}
    </Alert>
  );
}

/**
 * Renders `children` with the query's data once it has loaded, or the state it is in:
 * loading, signing in (after a 401) or what went wrong.
 */
export function QueryState<T>({
  query,
  children,
}: {
  query: ApiQuery<T>;
  children: (data: T) => ReactNode;
}) {
  if (query.isPending && query.fetchStatus === "idle") return null;
  if (query.isPending) {
    return <p className="text-sm text-muted-foreground">Loading…</p>;
  }
  if (query.isError) {
    if (query.error.unauthorized) {
      return <p className="text-sm text-muted-foreground">Signing in…</p>;
    }
    return <ProblemAlert error={query.error} />;
  }
  return children(query.data);
}
