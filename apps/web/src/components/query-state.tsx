import { AlertCircle } from "lucide-react";
import type { ReactNode } from "react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { ApiError } from "@/lib/api";
import type { ApiQuery } from "@/lib/queries";

interface Problem {
  title: string;
  detail: string;
}

function minutes(seconds: number): string {
  const n = Math.max(1, Math.ceil(seconds / 60));
  return n === 1 ? "1 minute" : `${n} minutes`;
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
    switch (body.code) {
      case "rate-limited":
        return {
          title: "Garmin is rate limiting requests",
          detail:
            body.retryAfterSeconds === undefined
              ? "Try again in a few minutes."
              : `Try again in about ${minutes(body.retryAfterSeconds)}.`,
        };
      case "auth":
        return {
          title: "Garmin no longer accepts the API key",
          detail:
            "It has probably expired. Create a new Personal API key in Garmin Connect and update the Worker's secret.",
        };
      case "unavailable":
        return {
          title: "Garmin is unavailable",
          detail: "Garmin is down or not answering. Try again later.",
        };
      case "request":
        return {
          title: "Garmin couldn't answer that",
          detail: "Try a shorter date range.",
        };
    }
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
