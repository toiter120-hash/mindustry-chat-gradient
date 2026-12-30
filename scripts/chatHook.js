"use strict";

var formatter = require("formatter");
var storage = require("storage");
var uiMod = require("ui");

var MAX_HISTORY = 50;

function findChatField(frag) {
    var children = frag.getChildren();
    for (var i = 0; i < children.size; i++) {
        var child = children.get(i);
        if (child instanceof TextField) {
            return child;
        }
    }
    return null;
}

function detectModePrefix(text) {
    if (!text) return "";
    if (text.indexOf("/t ") === 0) return "/t ";
    if (text.indexOf("/a ") === 0) return "/a ";
    return "";
}

function stripModePrefix(text, modePrefix) {
    if (modePrefix && text.indexOf(modePrefix) === 0) {
        return text.substring(modePrefix.length);
    }
    return text;
}

function tryFormatIcons(message) {
    try {
        if (typeof UI !== "undefined" && typeof UI.formatIcons === "function") {
            return String(UI.formatIcons(message));
        }
    } catch (e) {}
    return message;
}

function isDigitsOnly(s) {
    if (!s || s.length === 0) return false;
    for (var i = 0; i < s.length; i++) {
        var c = s.charCodeAt(i);
        if (c < 48 || c > 57) return false;
    }
    return true;
}

// Replicates vanilla ChatFragment.checkPing(x,y [text]) for v8+ without breaking v7 (build 146)
function tryCheckPing(message) {
    try {
        if (typeof Call === "undefined" || typeof Call.pingLocation !== "function") return;
        var comma = message.indexOf(",");
        if (comma === -1) return;

        var space = message.indexOf(" ", comma + 1);
        var extra = false;
        if (space === comma + 1) {
            extra = true;
            space = message.indexOf(" ", comma + 2);
        }
        if (space === -1) return;

        var xStr = message.substring(0, comma).trim();
        var yStr = message.substring(comma + 1 + (extra ? 1 : 0), space).trim();
        if (!isDigitsOnly(xStr) || !isDigitsOnly(yStr)) return;

        var x = parseInt(xStr, 10);
        var y = parseInt(yStr, 10);
        if (Vars.world && Vars.world.tiles && Vars.world.tiles.in(x, y)) {
            Call.pingLocation(Vars.player, x * Vars.tilesize, y * Vars.tilesize, message.substring(space).trim());
        }
    } catch (e) {}
}

/**
 * Handles local /cg chat commands without sending them to the server.
 * Returns true if the message was consumed locally.
 */
function handleLocalCommand(frag, raw) {
    var lower = raw.toLowerCase();
    if (lower === "/cg" || lower === "/chatgradient") {
        Core.app.post(run(function() {
            uiMod.openEditorDialog();
        }));
        return true;
    }
    if (lower === "/cg on" || lower === "/chatgradient on") {
        storage.setEnabled(true);
        frag.addMessage(uiMod.tr("cg.msgEnabled", "[accent][Chat Gradient][] Formatting [lime]enabled[]."));
        return true;
    }
    if (lower === "/cg off" || lower === "/chatgradient off") {
        storage.setEnabled(false);
        frag.addMessage(uiMod.tr("cg.msgDisabled", "[accent][Chat Gradient][] Formatting [scarlet]disabled[]."));
        return true;
    }
    if (lower === "/cg help" || lower === "/chatgradient help") {
        frag.addMessage(uiMod.tr("cg.msgHelp", "[accent][Chat Gradient][] Commands: [lightgray]/cg[], [lightgray]/cg on[], [lightgray]/cg off[]"));
        return true;
    }
    return false;
}

function installChatHook() {
    if (!Vars.ui || !Vars.ui.chatfrag) return;

    var oldFrag = Vars.ui.chatfrag;
    var rawHistory = [""];
    var histPos = 0;
    var currentModePrefix = "";
    var chatfield = null;

    function pushHistory(entry) {
        if (!entry) return;
        if (rawHistory.length < 2 || rawHistory[1] !== entry) {
            rawHistory.splice(1, 0, entry);
            if (rawHistory.length > MAX_HISTORY) {
                rawHistory.pop();
            }
        }
    }

    function dispatchMessage(frag, rawInput, modePrefix) {
        var trimmed = rawInput ? String(rawInput).trim() : "";
        if (trimmed.length === 0) return;

        var modeTrimmed = modePrefix ? modePrefix.trim() : "";
        if (modeTrimmed.length > 0 && trimmed === modeTrimmed) return;

        if (handleLocalCommand(frag, trimmed)) {
            return;
        }

        // Save unformatted message to local Up/Down history
        pushHistory(stripModePrefix(trimmed, modePrefix));

        // Convert :icon: syntax on Mindustry v8+
        var withIcons = tryFormatIcons(trimmed);

        // Preserve coordinate pings on unformatted text before adding prefix/gradient
        tryCheckPing(stripModePrefix(withIcons, modePrefix));

        // Format with prefix, multi-color gradient, and postfix (<= maxTextLength)
        var formatted = formatter.formatMessage(withIcons, storage.getConfig());

        Events.fire(new ClientChatEvent(formatted));
        Call.sendChatMessage(formatted);
    }

    var newFrag = extend(ChatFragment, {
        toggle: function() {
            var self = this;

            if (!self.shown()) {
                if (Vars.mobile) {
                    var textInput = new Packages.arc.Input.TextInput();
                    textInput.maxLength = Vars.maxTextLength;
                    textInput.accepted = cons(function(text) {
                        var modePrefix = chatfield ? detectModePrefix(String(chatfield.getText())) : "";
                        dispatchMessage(self, String(text), modePrefix);
                        self.hide();
                        Core.input.setOnscreenKeyboardVisible(false);
                    });
                    textInput.canceled = run(function() {
                        self.hide();
                    });
                    Core.input.getTextInput(textInput);
                } else {
                    self.super$toggle();
                }
            } else {
                // Keep vanilla 2-frame delay (Mindustry issue #1943)
                Time.runTask(2, run(function() {
                    var raw = chatfield ? String(chatfield.getText()).trim() : "";
                    self.hide();
                    var modePrefix = chatfield ? String(chatfield.getText()) : "";
                    currentModePrefix = modePrefix;
                    dispatchMessage(self, raw, modePrefix);
                }));
            }
        },

        clearMessages: function() {
            this.super$clearMessages();
            rawHistory = [""];
            histPos = 0;
        },

        clearChatInput: function() {
            this.super$clearChatInput();
            histPos = 0;
            rawHistory[0] = "";
            if (chatfield) {
                currentModePrefix = String(chatfield.getText());
            }
        },

        nextMode: function() {
            this.super$nextMode();
            if (chatfield) {
                currentModePrefix = detectModePrefix(String(chatfield.getText()));
            }
        }
    });

    chatfield = findChatField(newFrag);

    // Clean Up/Down history navigation returning raw (unformatted) messages.
    // IMPORTANT: Do NOT call newFrag.update(...), because Arc's Element.update()
    // replaces ChatFragment's own update listener (which handles Enter/Tab/scroll).
    Events.run(Trigger.update, run(function() {
        if (Vars.ui.chatfrag !== newFrag || !newFrag.shown() || !chatfield) return;

        if (Core.input.keyTap(Binding.chatHistoryPrev) && histPos < rawHistory.length - 1) {
            if (histPos === 0) {
                rawHistory[0] = stripModePrefix(String(chatfield.getText()), currentModePrefix);
            }
            histPos++;
            chatfield.setText(currentModePrefix + rawHistory[histPos]);
            newFrag.updateCursor();
        }

        if (Core.input.keyTap(Binding.chatHistoryNext) && histPos > 0) {
            histPos--;
            chatfield.setText(currentModePrefix + rawHistory[histPos]);
            newFrag.updateCursor();
        }
    }));

    // Replace vanilla ChatFragment cleanly in Core.scene and Vars.ui
    oldFrag.remove();
    Vars.ui.chatfrag = newFrag;
    newFrag.build(Vars.ui.hudGroup);
}

module.exports = {
    installChatHook: installChatHook
};
