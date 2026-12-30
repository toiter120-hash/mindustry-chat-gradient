"use strict";

var assert = require("assert");
var formatter = require("../scripts/formatter");

var passed = 0;

function test(name, fn) {
    fn();
    passed++;
    console.log("  PASS:", name);
}

console.log("Running mindustry-chat-gradient formatter tests...");

test("normalizeHex handles #RGB, RGB, #RRGGBB, #RRGGBBAA and rejects invalid", function() {
    assert.strictEqual(formatter.normalizeHex("#f0a"), "FF00AA");
    assert.strictEqual(formatter.normalizeHex("0af"), "00AAFF");
    assert.strictEqual(formatter.normalizeHex("#12ab34"), "12AB34");
    assert.strictEqual(formatter.normalizeHex("12ab34ff"), "12AB34");
    assert.strictEqual(formatter.normalizeHex("xyz123"), null);
    assert.strictEqual(formatter.normalizeHex(""), null);
});

test("sampleGradient interpolates 2-stop and 3-stop gradients accurately", function() {
    assert.strictEqual(formatter.sampleGradient(["FF0000", "0000FF"], 0), "FF0000");
    assert.strictEqual(formatter.sampleGradient(["FF0000", "0000FF"], 1), "0000FF");
    assert.strictEqual(formatter.sampleGradient(["FF0000", "0000FF"], 0.5), "800080");

    assert.strictEqual(formatter.sampleGradient(["FF0000", "00FF00", "0000FF"], 0), "FF0000");
    assert.strictEqual(formatter.sampleGradient(["FF0000", "00FF00", "0000FF"], 0.5), "00FF00");
    assert.strictEqual(formatter.sampleGradient(["FF0000", "00FF00", "0000FF"], 1), "0000FF");
});

test("formatMessage returns raw message when disabled", function() {
    var out = formatter.formatMessage("hello", {
        enabled: false,
        prefix: "[VIP] ",
        postfix: "!",
        gradientEnabled: true,
        colors: ["FF0000", "0000FF"]
    });
    assert.strictEqual(out, "hello");
});

test("formatMessage skips server commands but formats /t and /a messages", function() {
    var cfg = {
        enabled: true,
        prefix: "[PRO] ",
        postfix: " *",
        gradientEnabled: true,
        colors: ["FF0000", "00FF00"],
        maxLength: 150
    };

    assert.strictEqual(formatter.formatMessage("/help", cfg), "/help");
    assert.strictEqual(formatter.formatMessage("/votekick #3 griefing", cfg), "/votekick #3 griefing");
    assert.strictEqual(formatter.formatMessage("/sync", cfg), "/sync");

    var teamOut = formatter.formatMessage("/t Hi", cfg);
    assert.strictEqual(teamOut.indexOf("/t [PRO] "), 0);
    assert.ok(teamOut.indexOf("[#FF0000]H[#00FF00]i") !== -1);
    assert.ok(teamOut.indexOf("[white] *") !== -1);

    var adminOut = formatter.formatMessage("/a OK", cfg);
    assert.strictEqual(adminOut.indexOf("/a [PRO] "), 0);
    assert.ok(adminOut.indexOf("[#FF0000]O[#00FF00]K") !== -1);
});

test("formatMessage handles prefix and postfix without gradient", function() {
    var out = formatter.formatMessage("Привет", {
        enabled: true,
        prefix: "[gold]★[] ",
        postfix: " [cyan]✦[]",
        gradientEnabled: false,
        colors: ["FF0000", "00FF00"],
        maxLength: 150
    });
    assert.strictEqual(out, "[gold]★[] Привет [cyan]✦[]");
});

test("formatMessage applies per-char multi-color gradient on short Cyrillic message and skips spaces", function() {
    var out = formatter.formatMessage("А Б В", {
        enabled: true,
        prefix: "",
        postfix: "",
        gradientEnabled: true,
        colors: ["FF0000", "00FF00", "0000FF"],
        maxLength: 150
    });
    assert.strictEqual(out, "[#FF0000]А [#00FF00]Б [#0000FF]В");
});

test("formatMessage supports reverseGradient, gradientPrefix, and gradientPostfix", function() {
    var rev = formatter.formatMessage("AB", {
        enabled: true,
        prefix: "",
        postfix: "",
        gradientEnabled: true,
        reverseGradient: true,
        colors: ["FF0000", "0000FF"],
        maxLength: 150
    });
    assert.strictEqual(rev, "[#0000FF]A[#FF0000]B");

    var fullGrad = formatter.formatMessage("B", {
        enabled: true,
        prefix: "A",
        postfix: "C",
        gradientEnabled: true,
        gradientPrefix: true,
        gradientPostfix: true,
        colors: ["FF0000", "00FF00", "0000FF"],
        maxLength: 150
    });
    assert.strictEqual(fullGrad, "[#FF0000]A[#00FF00]B[#0000FF]C");
});

test("formatMessage never exceeds 150 characters on long messages (adaptive chunking)", function() {
    var longMsg = "Привет всем игрокам на сервере! Строю завод кремния и титана возле ядра.";
    var cfg = {
        enabled: true,
        prefix: "[gold][★][] ",
        postfix: " [cyan]✦[]",
        gradientEnabled: true,
        colors: ["FF4D6D", "FFD166", "06D6A0", "4CC9F0"],
        maxLength: 150
    };
    var out = formatter.formatMessage(longMsg, cfg);
    assert.ok(out.length <= 150, "Expected length <= 150, got " + out.length);
    assert.strictEqual(out.indexOf("[gold][★][] "), 0);
    assert.ok(out.indexOf("[#FF4D6D]") !== -1, "Should contain start gradient color");
    assert.ok(out.indexOf("[#4CC9F0]") !== -1, "Should contain end gradient color");
    assert.ok(out.endsWith(" [cyan]✦[]"), "Should preserve postfix");
});

test("formatMessage gracefully degrades when message itself is near 150 characters", function() {
    var almostMax = "";
    for (var i = 0; i < 145; i++) almostMax += "a";
    var out = formatter.formatMessage(almostMax, {
        enabled: true,
        prefix: "[VERY-LONG-PREFIX] ",
        postfix: " [POSTFIX]",
        gradientEnabled: true,
        colors: ["FF0000", "0000FF"],
        maxLength: 150
    });
    assert.ok(out.length <= 150, "Expected length <= 150, got " + out.length);
    assert.strictEqual(out, almostMax);
});

test("formatMessage preserves UTF-16 surrogate pairs (emoji) and escaped brackets [[", function() {
    var out = formatter.formatMessage("😀[[ok", {
        enabled: true,
        prefix: "",
        postfix: "",
        gradientEnabled: true,
        colors: ["FF0000", "0000FF"],
        maxLength: 150
    });
    assert.ok(out.indexOf("😀") !== -1, "Emoji should not be split");
    assert.ok(out.indexOf("[[") !== -1, "Escaped bracket [[ should not be split");
    assert.ok(out.length <= 150);
});

test("formatMessage handles single-color palette cleanly", function() {
    var out = formatter.formatMessage("Solid color", {
        enabled: true,
        prefix: "",
        postfix: "",
        gradientEnabled: true,
        colors: ["00FFAA"],
        maxLength: 150
    });
    assert.strictEqual(out, "[#00FFAA]Solid color");
});

console.log("All " + passed + " tests passed!");
