// Date ranges asked for by the Dashboard (/api) and the Coach (MCP tools).

import { CHRONIC_DAYS } from "./summary/load";

/**
 * The longest range one request may ask for: a year (leap or not) of days, plus the
 * Load Ratio's chronic window before its first day, so 52 weeks of daily Load Ratio fit.
 */
export const MAX_RANGE_DAYS = 366 + CHRONIC_DAYS - 1;
