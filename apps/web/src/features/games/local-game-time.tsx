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
const utcTime = new Intl.DateTimeFormat("en-CA", { ...options, timeZone: "UTC" });
const localTime = new Intl.DateTimeFormat("en-CA", options);

export function LocalGameTime({ value }: { value: string }) {
  // The initial browser render must match the server before switching zones.
  const ready = useSyncExternalStore(subscribe, local, server);
  return <time dateTime={value}>{(ready ? localTime : utcTime).format(new Date(value))}</time>;
}
