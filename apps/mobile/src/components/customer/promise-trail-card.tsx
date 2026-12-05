import { useQuery } from "@tanstack/react-query";
import { type ReactNode, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { Skeleton } from "../skeleton-block";
import {
  anchorLabel,
  fetchPromiseTrail,
  formatTrailDate,
  isEmptyTrail,
  visitLabel,
} from "../../lib/customer/promise-trail";

/** Amber frame shared by the card and its loading shimmer. */
function TrailFrame({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <View className="gap-2 rounded-3xl border border-amber-300 bg-amber-50 p-4">
      <Text className="text-[11px] font-bold uppercase tracking-wide text-amber-700">
        Since last payment
      </Text>
      {children}
    </View>
  );
}

/** Loading state: the framed title plus a few shimmer rows + an anchor line. */
function PromiseTrailShimmer() {
  return (
    <TrailFrame>
      {[0, 1, 2].map((i) => (
        <View key={i} className="flex-row items-center gap-3">
          <Skeleton width={56} height={12} />
          <View className="flex-1">
            <Skeleton width={`${72 - i * 10}%`} height={12} />
          </View>
        </View>
      ))}
      <View className="mt-1 border-t border-amber-200 pt-2">
        <Skeleton width="48%" height={12} />
      </View>
    </TrailFrame>
  );
}

/**
 * "Since last payment" trail on the customer page — replaces the single
 * follow-up card (follow-up resolution now lives on the Reminders tab).
 * Online-only: the customer's last collection is the bottom start marker, and
 * every visit since it (by anyone) is listed above it newest-first as
 * date + checkout note, so the SE sees the running trail of unfulfilled
 * payment promises before talking to them.
 */
/** How many visits show before the trail collapses behind "See more". */
const COLLAPSED_COUNT = 5;

export function PromiseTrailCard({
  customerId,
  token,
}: Readonly<{ customerId: string; token: string | null }>) {
  const { data, isLoading } = useQuery({
    queryKey: ["promise-trail", customerId],
    queryFn: () => fetchPromiseTrail(customerId, token),
    enabled: Boolean(token),
  });
  const [expanded, setExpanded] = useState(false);

  if (isLoading) return <PromiseTrailShimmer />;
  if (isEmptyTrail(data)) return null;
  const trail = data!;

  const visits = trail.visits;
  const shown = expanded ? visits : visits.slice(0, COLLAPSED_COUNT);
  const hidden = visits.length - shown.length;

  return (
    <TrailFrame>
      {visits.length === 0 ? (
        <Text className="text-sm text-amber-900">No visits since the last payment.</Text>
      ) : (
        shown.map((v) => (
          <View key={v.id} className="flex-row gap-3">
            <Text className="w-24 text-[12px] font-semibold text-amber-700">
              {formatTrailDate(v.visitDate, true)}
            </Text>
            <Text className="flex-1 text-sm text-amber-900">{visitLabel(v)}</Text>
          </View>
        ))
      )}

      {(hidden > 0 || expanded) && visits.length > COLLAPSED_COUNT ? (
        <Pressable className="self-center py-0.5" onPress={() => setExpanded((e) => !e)}>
          <Text className="text-[12px] font-bold text-blue-600">
            {expanded ? "Show less" : `See ${hidden} more`}
          </Text>
        </Pressable>
      ) : null}

      <View className="mt-1 border-t border-amber-200 pt-2">
        <Text
          className={`text-[12px] font-bold ${trail.anchor ? "text-amber-700" : "text-center text-rose-600"}`}
        >
          {trail.anchor ? anchorLabel(trail.anchor) : "No payment recorded yet"}
        </Text>
      </View>
    </TrailFrame>
  );
}
