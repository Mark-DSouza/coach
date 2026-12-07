import { QueryState } from "@/components/query-state";
import { lastWeeks } from "@/lib/dates";
import { useSummary } from "@/lib/queries";
import { Placeholder, View } from "./view";
import { TREND_WEEKS } from "./running";

export function Strength() {
  const summary = useSummary(lastWeeks(TREND_WEEKS));
  return (
    <View title="Strength">
      <QueryState query={summary}>
        {() => (
          <Placeholder>
            Strength Sessions per week and volume per main lift.
          </Placeholder>
        )}
      </QueryState>
    </View>
  );
}
