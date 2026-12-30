"use strict";

// Load all modules at top-level while Mindustry's Scripts.currentMod is bound
var storage = require("storage");
var uiMod = require("ui");
var chatHook = require("chatHook");

Events.on(ClientLoadEvent, cons(function() {
    try {
        storage.initDefaults();
        uiMod.registerSettingsCategory();
        chatHook.installChatHook();
        Log.info("[chat-gradient] Loaded successfully. Type /cg in chat or open Settings -> Chat Gradient.");
    } catch (err) {
        Log.err("[chat-gradient] Failed to initialize", err);
    }
}));
