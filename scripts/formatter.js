"use strict";

var DEFAULT_MAX_LENGTH = 150;
var COLOR_TAG_LENGTH = 9; // "[#RRGGBB]"

function pad2(hex) {
    return hex.length < 2 ? "0" + hex : hex;
}

function clampByte(n) {
    var r = Math.round(n);
    if (r < 0) return 0;
    if (r > 255) return 255;
    return r;
}

function isHexCharCode(code) {
    return (
        (code >= 48 && code <= 57) ||  // '0'-'9'
        (code >= 65 && code <= 70) ||  // 'A'-'F'
        (code >= 97 && code <= 102)    // 'a'-'f'
    );
}

/**
 * Normalizes a hex string (#RGB, RGB, #RRGGBB, RRGGBB, #RRGGBBAA) into
 * uppercase 6-char RRGGBB. Returns null if invalid.
 * Uses a char-code loop instead of RegExp to avoid Rhino NativeRegExp bytecode bugs.
 */
function normalizeHex(input) {
    if (input === null || input === undefined) return null;
    var s = String(input).trim();
    if (s.charAt(0) === "#") {
        s = s.substring(1);
    }
    if (s.length === 8) {
        s = s.substring(0, 6);
    }
    if (s.length === 3) {
        s = s.charAt(0) + s.charAt(0) +
            s.charAt(1) + s.charAt(1) +
            s.charAt(2) + s.charAt(2);
    }
    if (s.length !== 6) return null;
    for (var i = 0; i < 6; i++) {
        if (!isHexCharCode(s.charCodeAt(i))) return null;
    }
    return s.toUpperCase();
}

function hexToRgb(hex) {
    var clean = normalizeHex(hex);
    if (!clean) return { r: 255, g: 255, b: 255 };
    return {
        r: parseInt(clean.substring(0, 2), 16),
        g: parseInt(clean.substring(2, 4), 16),
        b: parseInt(clean.substring(4, 6), 16)
    };
}

function rgbToHex(r, g, b) {
    return (
        pad2(clampByte(r).toString(16)) +
        pad2(clampByte(g).toString(16)) +
        pad2(clampByte(b).toString(16))
    ).toUpperCase();
}

/**
 * Samples a multi-stop linear RGB gradient at t in [0, 1].
 */
function sampleGradient(colors, t) {
    if (!colors || colors.length === 0) return "FFFFFF";
    if (colors.length === 1) return colors[0];

    var clamped = t;
    if (clamped < 0) clamped = 0;
    if (clamped > 1) clamped = 1;

    var segments = colors.length - 1;
    var scaled = clamped * segments;
    var idx = Math.floor(scaled);
    if (idx >= segments) idx = segments - 1;
    var localT = scaled - idx;

    var c1 = hexToRgb(colors[idx]);
    var c2 = hexToRgb(colors[idx + 1]);

    return rgbToHex(
        c1.r + (c2.r - c1.r) * localT,
        c1.g + (c2.g - c1.g) * localT,
        c1.b + (c2.b - c1.b) * localT
    );
}

/**
 * Splits text into atomic units so UTF-16 surrogate pairs (emoji) and
 * Mindustry escaped brackets "[[" are never split by a color tag.
 */
function tokenizeText(text) {
    var tokens = [];
    var i = 0;
    var len = text.length;

    while (i < len) {
        var code = text.charCodeAt(i);
        var ch;

        // Keep UTF-16 surrogate pairs together
        if (code >= 0xD800 && code <= 0xDBFF && i + 1 < len) {
            var next = text.charCodeAt(i + 1);
            if (next >= 0xDC00 && next <= 0xDFFF) {
                ch = text.substring(i, i + 2);
                tokens.push({ text: ch, isSpace: false });
                i += 2;
                continue;
            }
        }

        // Keep Mindustry escaped left bracket "[[" together
        if (text.charAt(i) === "[" && i + 1 < len && text.charAt(i + 1) === "[") {
            tokens.push({ text: "[[", isSpace: false });
            i += 2;
            continue;
        }

        ch = text.charAt(i);
        var isSpace = ch === " " || ch === "\t";
        tokens.push({ text: ch, isSpace: isSpace });
        i += 1;
    }

    return tokens;
}

/**
 * Applies a multi-color gradient to `text` while strictly staying within `budget`
 * UTF-16 characters. Automatically adapts from per-character coloring to smooth
 * evenly-distributed segments for longer messages.
 */
function applyGradient(text, rawColors, budget) {
    if (!text) return "";

    var colors = [];
    if (rawColors && rawColors.length) {
        for (var i = 0; i < rawColors.length; i++) {
            var norm = normalizeHex(rawColors[i]);
            if (norm) colors.push(norm);
        }
    }

    if (colors.length === 0) return text;
    if (budget < text.length) return text;

    var tokens = tokenizeText(text);
    var visibleCount = 0;
    for (var j = 0; j < tokens.length; j++) {
        if (!tokens[j].isSpace) visibleCount++;
    }

    if (visibleCount === 0) return text;

    var maxTags = Math.floor((budget - text.length) / COLOR_TAG_LENGTH);
    if (maxTags <= 0) return text;

    if (colors.length === 1 || maxTags === 1) {
        return "[#" + colors[0] + "]" + text;
    }

    var numStops = visibleCount < maxTags ? visibleCount : maxTags;
    var out = "";
    var visibleRank = 0;
    var lastStop = -1;
    var lastHex = null;

    for (var k = 0; k < tokens.length; k++) {
        var tok = tokens[k];
        if (!tok.isSpace) {
            var stopIndex = Math.floor((visibleRank * numStops) / visibleCount);
            if (stopIndex >= numStops) stopIndex = numStops - 1;

            if (stopIndex !== lastStop) {
                var t = numStops <= 1 ? 0 : stopIndex / (numStops - 1);
                var hex = sampleGradient(colors, t);
                if (hex !== lastHex) {
                    out += "[#" + hex + "]";
                    lastHex = hex;
                }
                lastStop = stopIndex;
            }
            visibleRank++;
        }
        out += tok.text;
    }

    return out;
}

/**
 * Safely truncates a string to at most maxLen UTF-16 code units without
 * cutting inside a surrogate pair or leaving a trailing unclosed "[#..." tag.
 */
function safeTruncate(str, maxLen) {
    if (str.length <= maxLen) return str;
    if (maxLen <= 0) return "";
    var end = maxLen;
    var lastCode = str.charCodeAt(end - 1);
    if (lastCode >= 0xD800 && lastCode <= 0xDBFF) {
        end -= 1;
    }
    return str.substring(0, end);
}

/**
 * Extracts chat channel command prefix ("/t " or "/a ") or detects non-chat commands.
 */
function parseCommandPrefix(raw) {
    if (raw.indexOf("/t ") === 0) {
        return { isOtherCommand: false, cmdPrefix: "/t ", body: raw.substring(3) };
    }
    if (raw.indexOf("/a ") === 0) {
        return { isOtherCommand: false, cmdPrefix: "/a ", body: raw.substring(3) };
    }
    if (raw.charAt(0) === "/") {
        return { isOtherCommand: true, cmdPrefix: "", body: raw };
    }
    return { isOtherCommand: false, cmdPrefix: "", body: raw };
}

/**
 * Formats an outgoing Mindustry chat message with prefix, multi-color gradient,
 * and postfix while never exceeding maxLength (default 150).
 */
function formatMessage(rawMessage, config) {
    if (rawMessage === null || rawMessage === undefined) return "";
    var raw = String(rawMessage).trim();
    if (raw.length === 0) return "";
    if (!config || !config.enabled) return raw;

    var maxLength = (typeof config.maxLength === "number" && config.maxLength > 0)
        ? Math.floor(config.maxLength)
        : DEFAULT_MAX_LENGTH;

    var parsed = parseCommandPrefix(raw);
    if (parsed.isOtherCommand) return raw;
    if (parsed.body.trim().length === 0) return raw;

    var cmdPrefix = parsed.cmdPrefix;
    var body = parsed.body;
    var userPrefix = config.prefix ? String(config.prefix) : "";
    var userPostfix = config.postfix ? String(config.postfix) : "";
    var gradientEnabled = Boolean(config.gradientEnabled);

    var colors = [];
    if (config.colors && config.colors.length) {
        for (var i = 0; i < config.colors.length; i++) {
            var c = normalizeHex(config.colors[i]);
            if (c) colors.push(c);
        }
    }
    if (config.reverseGradient && colors.length > 1) {
        colors.reverse();
    }

    var useGradient = gradientEnabled && colors.length > 0;
    var gradPrefix = useGradient && Boolean(config.gradientPrefix);
    var gradPostfix = useGradient && Boolean(config.gradientPostfix);

    var staticPrefix = gradPrefix ? "" : userPrefix;
    var staticPostfix = gradPostfix ? "" : userPostfix;
    var targetText = (gradPrefix ? userPrefix : "") + body + (gradPostfix ? userPostfix : "");

    // Reset color back to white before an uncolored static postfix so Arc's color stack doesn't bleed
    var resetTag = "";
    if (useGradient && staticPostfix.length > 0 && staticPostfix.charAt(0) !== "[") {
        resetTag = "[white]";
    }

    var overhead = cmdPrefix.length + staticPrefix.length + resetTag.length + staticPostfix.length;
    var budget = maxLength - overhead;

    // If full decoration doesn't fit, gracefully degrade while keeping the player's message intact
    if (budget < targetText.length) {
        // First drop [white] reset tag
        if (resetTag.length > 0 && (maxLength - (cmdPrefix.length + staticPrefix.length + staticPostfix.length)) >= targetText.length) {
            resetTag = "";
            overhead = cmdPrefix.length + staticPrefix.length + staticPostfix.length;
            budget = maxLength - overhead;
        } else {
            // Try without gradient: cmdPrefix + userPrefix + body + userPostfix
            var plainFull = cmdPrefix + userPrefix + body + userPostfix;
            if (plainFull.length <= maxLength) return plainFull;

            var plainPrefixOnly = cmdPrefix + userPrefix + body;
            if (plainPrefixOnly.length <= maxLength) return plainPrefixOnly;

            var plainPostfixOnly = cmdPrefix + body + userPostfix;
            if (plainPostfixOnly.length <= maxLength) return plainPostfixOnly;

            return safeTruncate(cmdPrefix + body, maxLength);
        }
    }

    var formattedBody = useGradient ? applyGradient(targetText, colors, budget) : targetText;
    // Only keep resetTag if gradient actually emitted at least one color tag
    var actualReset = (formattedBody !== targetText) ? resetTag : "";
    var result = cmdPrefix + staticPrefix + formattedBody + actualReset + staticPostfix;

    if (result.length > maxLength) {
        return safeTruncate(result, maxLength);
    }
    return result;
}

module.exports = {
    DEFAULT_MAX_LENGTH: DEFAULT_MAX_LENGTH,
    COLOR_TAG_LENGTH: COLOR_TAG_LENGTH,
    normalizeHex: normalizeHex,
    hexToRgb: hexToRgb,
    rgbToHex: rgbToHex,
    sampleGradient: sampleGradient,
    tokenizeText: tokenizeText,
    applyGradient: applyGradient,
    formatMessage: formatMessage
};
