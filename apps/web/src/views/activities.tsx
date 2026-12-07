import { Link, useParams } from "react-router";
import { QueryState } from "@/components/query-state";
import { lastDays } from "@/lib/dates";
import { useActivities, useActivity } from "@/lib/queries";
import { Placeholder, View } from "./view";

export const RECENT_DAYS = 28;

export function Activities() {
  const activities = useActivities(lastDays(RECENT_DAYS));
  return (
    <View title="Activities">
      <QueryState query={activities}>
        {(list) => (
          <>
            <Placeholder>Recent Activities, filterable by type.</Placeholder>
            <ul className="flex flex-col gap-1 text-sm">
              {list.map((activity) => (
                <li key={activity.id}>
                  <Link className="underline" to={`/activities/${activity.id}`}>
                    {activity.startTimeLocal.slice(0, 10)}{" "}
                    {activity.name ?? activity.sport}
                  </Link>
                </li>
              ))}
            </ul>
          </>
        )}
      </QueryState>
    </View>
  );
}

export function ActivityDetail() {
  const id = Number(useParams().id);
  const activity = useActivity(Number.isInteger(id) ? id : undefined);
  return (
    <QueryState query={activity}>
      {(detail) => (
        <View title={detail.name ?? detail.sport}>
          <Placeholder>
            {detail.kind === "strength"
              ? "Sets of this Strength Session."
              : "Laps and splits of this Activity."}
          </Placeholder>
        </View>
      )}
    </QueryState>
  );
}
