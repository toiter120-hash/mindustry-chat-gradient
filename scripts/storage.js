"use strict";

var formatter = require("formatter");

var KEYS = {
    enabled: "cg-enabled",
    gradientEnabled: "cg-gradient-enabled",
    gradientPrefix: "cg-gradient-prefix",
    gradientPostfix: "cg-gradient-postfix",
    reverseGradient: "cg-gradient-reverse",
    prefix: "cg-prefix",
    postfix: "cg-postfix",
    colors: "cg-colors",
    previewSample: "cg-preview-sample"
};

var DEFAULT_COLORS = ["FF4D6D", "FFD166", "06D6A0", "4CC9F0"];

var PRESETS = [
    { key: "cg.preset.rainbow", fallback: "Rainbow", colors: ["FF4D6D", "FF9F1C", "FFE66D", "2EC4B6", "4CC9F0", "9D4EDD"] },
    { key: "cg.preset.sunset", fallback: "Sunset", colors: ["FF595E", "FF924C", "FFCA3A", "C77DFF"] },
    { key: "cg.preset.ocean", fallback: "Ocean", colors: ["00F5D4", "00BBF9", "3A86FF", "7209B7"] },
    { key: "cg.preset.cyber", fallback: "Cyber", colors: ["FF007F", "9D4EDD", "00F5D4"] },
    { key: "cg.preset.fire", fallback: "Fire", colors: ["FFF3B0", "FFBA08", "F48C06", "D00000"] },
    { key: "cg.preset.mint", fallback: "Mint", colors: ["D8F3DC", "74C69D", "40916C", "00B4D8"] },
    { key: "cg.preset.gold", fallback: "Gold", colors: ["FFF1A8", "FFD166", "F4A261", "E76F51"] },
    { key: "cg.preset.pastel", fallback: "Pastel", colors: ["FFADAD", "FFD6A5", "CAFFBF", "9BF6FF", "BDB2FF"] }
];

var MAX_COLORS = 12;

function initDefaults() {
    Core.settings.defaults(KEYS.enabled, true);
    Core.settings.defaults(KEYS.gradientEnabled, true);
    Core.settings.defaults(KEYS.gradientPrefix, false);
    Core.settings.defaults(KEYS.gradientPostfix, false);
    Core.settings.defaults(KEYS.reverseGradient, false);
    Core.settings.defaults(KEYS.prefix, "");
    Core.settings.defaults(KEYS.postfix, "");
    Core.settings.defaults(KEYS.colors, DEFAULT_COLORS.join(","));
}

function parseColorsString(str) {
    if (!str) return DEFAULT_COLORS.slice();
    var parts = String(str).split(",");
    var list = [];
    for (var i = 0; i < parts.length; i++) {
        var norm = formatter.normalizeHex(parts[i]);
        if (norm) list.push(norm);
    }
    if (list.length === 0) return DEFAULT_COLORS.slice();
    return list;
}

function getColors() {
    var raw = Core.settings.getString(KEYS.colors, DEFAULT_COLORS.join(","));
    return parseColorsString(raw);
}

function setColors(list) {
    var valid = [];
    for (var i = 0; i < list.length && valid.length < MAX_COLORS; i++) {
        var norm = formatter.normalizeHex(list[i]);
        if (norm) valid.push(norm);
    }
    if (valid.length === 0) {
        valid = DEFAULT_COLORS.slice();
    }
    Core.settings.put(KEYS.colors, valid.join(","));
    return valid;
}

function getConfig() {
    var maxLen = 150;
    try {
        if (typeof Vars !== "undefined" && Vars.maxTextLength) {
            maxLen = Vars.maxTextLength;
        }
    } catch (e) {}

    return {
        enabled: Core.settings.getBool(KEYS.enabled, true),
        gradientEnabled: Core.settings.getBool(KEYS.gradientEnabled, true),
        gradientPrefix: Core.settings.getBool(KEYS.gradientPrefix, false),
        gradientPostfix: Core.settings.getBool(KEYS.gradientPostfix, false),
        reverseGradient: Core.settings.getBool(KEYS.reverseGradient, false),
        prefix: String(Core.settings.getString(KEYS.prefix, "")),
        postfix: String(Core.settings.getString(KEYS.postfix, "")),
        colors: getColors(),
        maxLength: maxLen
    };
}

function setEnabled(val) {
    Core.settings.put(KEYS.enabled, Boolean(val));
}

function setGradientEnabled(val) {
    Core.settings.put(KEYS.gradientEnabled, Boolean(val));
}

function setGradientPrefix(val) {
    Core.settings.put(KEYS.gradientPrefix, Boolean(val));
}

function setGradientPostfix(val) {
    Core.settings.put(KEYS.gradientPostfix, Boolean(val));
}

function setReverseGradient(val) {
    Core.settings.put(KEYS.reverseGradient, Boolean(val));
}

function setPrefix(val) {
    Core.settings.put(KEYS.prefix, val === null || val === undefined ? "" : String(val));
}

function setPostfix(val) {
    Core.settings.put(KEYS.postfix, val === null || val === undefined ? "" : String(val));
}

function getPreviewSample() {
    var fallback = Core.bundle.get("cg.previewDefault", "Hello, Mindustry!");
    return String(Core.settings.getString(KEYS.previewSample, fallback));
}

function setPreviewSample(val) {
    Core.settings.put(KEYS.previewSample, val === null || val === undefined ? "" : String(val));
}

function resetAll() {
    Core.settings.put(KEYS.enabled, true);
    Core.settings.put(KEYS.gradientEnabled, true);
    Core.settings.put(KEYS.gradientPrefix, false);
    Core.settings.put(KEYS.gradientPostfix, false);
    Core.settings.put(KEYS.reverseGradient, false);
    Core.settings.put(KEYS.prefix, "");
    Core.settings.put(KEYS.postfix, "");
    Core.settings.put(KEYS.colors, DEFAULT_COLORS.join(","));
}

module.exports = {
    KEYS: KEYS,
    DEFAULT_COLORS: DEFAULT_COLORS,
    PRESETS: PRESETS,
    MAX_COLORS: MAX_COLORS,
    initDefaults: initDefaults,
    getColors: getColors,
    setColors: setColors,
    getConfig: getConfig,
    setEnabled: setEnabled,
    setGradientEnabled: setGradientEnabled,
    setGradientPrefix: setGradientPrefix,
    setGradientPostfix: setGradientPostfix,
    setReverseGradient: setReverseGradient,
    setPrefix: setPrefix,
    setPostfix: setPostfix,
    getPreviewSample: getPreviewSample,
    setPreviewSample: setPreviewSample,
    resetAll: resetAll
};
