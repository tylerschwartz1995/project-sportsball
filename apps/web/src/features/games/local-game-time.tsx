"use client";

import { useSyncExternalStore } from "react";

const subscribe = () => () => {};
const local = () => true;
const server = () => false;
const options: Intl.DateTimeFormatOptions = {
  hour: "numeric",
  minute: "2-digit",
  timeZoneName: "short",
};
const localTime = new Intl.DateTimeFormat("en-CA", options);

export function LocalGameTime({ value }: { value: string }) {
  // Safari and Node disagree on localized AM/PM punctuation during hydration.
  const ready = useSyncExternalStore(subscribe, local, server);
  const date = new Date(value);
  return (
    <time dateTime={value}>
      {ready ? localTime.format(date) : `${date.toISOString().slice(11, 16)} UTC`}
    </time>
  );
}
