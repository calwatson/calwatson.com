import { escapeHtml } from "../util.ts";

export const ROSTERJOY_HOME_URL = "https://www.rosterjoy.com/";
export const ROSTERJOY_PTA_URL = "https://www.rosterjoy.com/for/pta";

const MENTION = "RosterJoy";

export function mentionsRosterJoy(text: string): boolean {
  return text.includes(MENTION);
}

export function rosterJoyHref(context: string): string {
  const pta = /\bpta\b/i.test(context);
  const schoolVolunteering = /\bschools?\b/i.test(context) && /\bvolunteer/i.test(context);
  return pta || schoolVolunteering ? ROSTERJOY_PTA_URL : ROSTERJOY_HOME_URL;
}

export interface RosterJoyLinkAttrs {
  className?: string;
  dataId?: string;
}

export function linkifyRosterJoy(
  text: string,
  context = text,
  attrs: RosterJoyLinkAttrs = {},
): string {
  const href = rosterJoyHref(context);
  const className = attrs.className ?? "text-link";
  const data = attrs.dataId ? ` data-id="${escapeHtml(attrs.dataId)}"` : "";
  const anchor =
    `<a class="${escapeHtml(className)}" href="${escapeHtml(href)}" target="_blank" rel="noopener"${data}>` +
    `${MENTION}</a>`;
  return escapeHtml(text).replaceAll(MENTION, anchor);
}
