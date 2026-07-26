import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function decodeHtmlEntities(str: string): string {
  const entityMap: Record<string, string> = {
    "&amp;": "&",
    "&lt;": "<",
    "&gt;": ">",
    "&quot;": '"',
    "&apos;": "'",
    "&aacute;": "\u00E1",
    "&eacute;": "\u00E9",
    "&iacute;": "\u00ED",
    "&oacute;": "\u00F3",
    "&uacute;": "\u00FA",
    "&ntilde;": "\u00F1",
    "&Ntilde;": "\u00D1",
    "&Aacute;": "\u00C1",
    "&Eacute;": "\u00C9",
    "&Iacute;": "\u00CD",
    "&Oacute;": "\u00D3",
    "&Uacute;": "\u00DA",
    "&auml;": "\u00E4",
    "&euml;": "\u00EB",
    "&iuml;": "\u00EF",
    "&ouml;": "\u00F6",
    "&uuml;": "\u00FC",
    "&Auml;": "\u00C4",
    "&Euml;": "\u00CB",
    "&Iuml;": "\u00CF",
    "&Ouml;": "\u00D6",
    "&Uuml;": "\u00DC",
    "&agrave;": "\u00E0",
    "&egrave;": "\u00E8",
    "&igrave;": "\u00EC",
    "&ograve;": "\u00F2",
    "&ugrave;": "\u00F9",
    "&Agrave;": "\u00C0",
    "&Egrave;": "\u00C8",
    "&Igrave;": "\u00CC",
    "&Ograve;": "\u00D2",
    "&Ugrave;": "\u00D9",
    "&copy;": "\u00A9",
    "&reg;": "\u00AE",
    "&bull;": "\u2022",
    "&hellip;": "\u2026",
    "&mdash;": "\u2014",
    "&ndash;": "\u2013",
    "&lsquo;": "\u2018",
    "&rsquo;": "\u2019",
    "&ldquo;": "\u201C",
    "&rdquo;": "\u201D",
    "&plusmn;": "\u00B1",
    "&times;": "\u00D7",
    "&divide;": "\u00F7",
    "&cent;": "\u00A2",
    "&pound;": "\u00A3",
    "&yen;": "\u00A5",
    "&euro;": "\u20AC",
  };

  return str.replace(
    /&(?:amp|lt|gt|quot|apos|aacute|eacute|iacute|oacute|uacute|ntilde|Ntilde|Aacute|Eacute|Iacute|Oacute|Uacute|auml|euml|iuml|ouml|uuml|Auml|Euml|Iuml|Ouml|Uuml|agrave|egrave|igrave|ograve|ugrave|Agrave|Egrave|Igrave|Ograve|Ugrave|copy|reg|bull|hellip|mdash|ndash|lsquo|rsquo|ldquo|rdquo|plusmn|times|divide|cent|pound|yen|euro);/g,
    (match) => entityMap[match] ?? match
  );
}
