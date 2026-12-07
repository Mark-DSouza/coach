import { KeyRound } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { useStatus } from "@/lib/queries";

/** Warn this many days before the Garmin Personal API key expires. */
export const WARN_DAYS = 30;

function expiryTitle(daysLeft: number, expiresOn: string): string {
  if (daysLeft < 0) return `Garmin key expired on ${expiresOn}`;
  if (daysLeft === 0) return `Garmin key expires today (${expiresOn})`;
  if (daysLeft === 1) return `Garmin key expires tomorrow (${expiresOn})`;
  return `Garmin key expires in ${daysLeft} days (${expiresOn})`;
}

/** Shown when the Garmin key expires within WARN_DAYS, or has expired. */
export function KeyExpiryBanner() {
  const key = useStatus().data?.garminKey;
  if (!key || key.daysLeft === null || key.expiresOn === null) return null;
  if (key.daysLeft >= WARN_DAYS) return null;

  return (
    <Alert variant={key.daysLeft < 0 ? "destructive" : "default"}>
      <KeyRound />
      <AlertTitle>{expiryTitle(key.daysLeft, key.expiresOn)}</AlertTitle>
      <AlertDescription>
        Create a new Personal API key in Garmin Connect, then update
        GARMIN_PERSONAL_API_KEY and GARMIN_PERSONAL_API_KEY_EXPIRES_ON.
      </AlertDescription>
    </Alert>
  );
}
