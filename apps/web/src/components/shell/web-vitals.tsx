"use client";

import { useReportWebVitals } from "next/web-vitals";
import { reportVital } from "./report-vital";

const initial = typeof window === "undefined" ? null : {
  path: window.location.pathname,
  search: window.location.search,
};

const report: Parameters<typeof useReportWebVitals>[0] = metric => {
  if (initial) {
    const { name, value, rating, navigationType } = metric;
    reportVital({ name, value, rating, navigationType }, initial.path, initial.search);
  }
};

export function WebVitals() {
  useReportWebVitals(report);
  return null;
}
