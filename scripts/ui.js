"use strict";

var formatter = require("formatter");
var storage = require("storage");

var editorDialog = null;
var activeRefreshCallbacks = [];

function tr(key, fallback) {
    try {
        return Core.bundle.get(key, fallback);
    } catch (e) {
        return fallback;
    }
}

function colorToHex6(color) {
    var raw = String(color.toString());
    var norm = formatter.normalizeHex(raw);
    return norm || "FFFFFF";
}

function safeColor(hex) {
    try {
        return Color.valueOf(hex);
    } catch (e) {
        return Color.white.cpy();
    }
}

function notifyRefresh() {
    for (var i = 0; i < activeRefreshCallbacks.length; i++) {
        try {
            activeRefreshCallbacks[i]();
        } catch (e) {}
    }
}

function pickColor(initialHex, onPicked) {
    var col = safeColor(initialHex);
    Vars.ui.picker.show(col, false, cons(function(picked) {
        var hex = colorToHex6(picked);
        onPicked(hex);
    }));
}

function getPreviewPlayerTag() {
    var name = "Player";
    try {
        if (Vars.player && Vars.player.coloredName && Vars.player.coloredName()) {
            name = String(Vars.player.coloredName());
        } else if (Core.settings.has("name")) {
            var sName = String(Core.settings.getString("name", "")).trim();
            if (sName.length > 0) name = sName;
        }
    } catch (e) {}
    return "[coral][[" + name + "[coral]]:[white] ";
}

/**
 * Builds the full interactive Chat Gradient editor content inside any Arc Table.
 */
function buildEditorContent(root) {
    root.clearChildren();
    root.defaults().growX().padBottom(8);

    var previewLabel = null;
    var lengthLabel = null;
    var swatchesTable = null;
    var gradientBarTable = null;

    function refreshPreview() {
        var cfg = storage.getConfig();
        var sample = storage.getPreviewSample();
        if (!sample || sample.trim().length === 0) {
            sample = tr("cg.previewDefault", "Hello, Mindustry!");
        }
        var formatted = formatter.formatMessage(sample, cfg);
        if (previewLabel) {
            previewLabel.setText(getPreviewPlayerTag() + formatted);
        }
        if (lengthLabel) {
            var ratioColor = formatted.length > cfg.maxLength - 10 ? "[orange]" : "[lightgray]";
            lengthLabel.setText(
                "[gray]" + tr("cg.length", "Length") + ": " +
                ratioColor + formatted.length + " / " + cfg.maxLength + "[]"
            );
        }
    }

    function rebuildGradientBar() {
        if (!gradientBarTable) return;
        gradientBarTable.clearChildren();
        var cfg = storage.getConfig();
        var cols = cfg.colors.slice();
        if (cfg.reverseGradient && cols.length > 1) {
            cols.reverse();
        }
        var steps = 24;
        for (var i = 0; i < steps; i++) {
            var t = steps <= 1 ? 0 : i / (steps - 1);
            var hex = formatter.sampleGradient(cols, t);
            var img = new Image(Tex.whiteui);
            img.setColor(safeColor(hex));
            gradientBarTable.add(img).growX().height(12);
        }
    }

    function rebuildSwatches() {
        if (!swatchesTable) return;
        swatchesTable.clearChildren();

        var colors = storage.getColors();

        for (var idx = 0; idx < colors.length; idx++) {
            (function(i, hex) {
                var card = new Table(Tex.pane);
                card.margin(6);

                // Clickable color swatch preview + hex label
                var swatchBtn = new Table();
                var colorImg = new Image(Tex.whiteui);
                colorImg.setColor(safeColor(hex));
                swatchBtn.add(colorImg).size(72, 28).row();
                swatchBtn.add("[lightgray]#" + hex).fontScale(0.8).padTop(3);

                var swatchButton = new Button(Styles.flatt);
                swatchButton.add(swatchBtn);
                swatchButton.clicked(run(function() {
                    pickColor(hex, function(newHex) {
                        var updated = storage.getColors();
                        updated[i] = newHex;
                        storage.setColors(updated);
                        rebuildSwatches();
                        rebuildGradientBar();
                        refreshPreview();
                    });
                }));
                card.add(swatchButton).size(84, 52).row();

                // Reorder & remove controls
                card.table(cons(function(ctrl) {
                    ctrl.defaults().size(26, 26).pad(1);

                    ctrl.button(Icon.left, Styles.cleari, 16, run(function() {
                        var updated = storage.getColors();
                        if (i > 0) {
                            var tmp = updated[i - 1];
                            updated[i - 1] = updated[i];
                            updated[i] = tmp;
                            storage.setColors(updated);
                            rebuildSwatches();
                            rebuildGradientBar();
                            refreshPreview();
                        }
                    })).get().setDisabled(i === 0);

                    ctrl.button(Icon.right, Styles.cleari, 16, run(function() {
                        var updated = storage.getColors();
                        if (i < updated.length - 1) {
                            var tmp = updated[i + 1];
                            updated[i + 1] = updated[i];
                            updated[i] = tmp;
                            storage.setColors(updated);
                            rebuildSwatches();
                            rebuildGradientBar();
                            refreshPreview();
                        }
                    })).get().setDisabled(i === colors.length - 1);

                    ctrl.button(Icon.trash, Styles.cleari, 16, run(function() {
                        var updated = storage.getColors();
                        if (updated.length > 1) {
                            updated.splice(i, 1);
                            storage.setColors(updated);
                            rebuildSwatches();
                            rebuildGradientBar();
                            refreshPreview();
                        }
                    })).get().setDisabled(colors.length <= 1);
                })).padTop(4);

                swatchesTable.add(card).pad(4);
                if ((i + 1) % 4 === 0) {
                    swatchesTable.row();
                }
            })(idx, colors[idx]);
        }

        // Add Color button
        if (colors.length < storage.MAX_COLORS) {
            swatchesTable.button(tr("cg.addColor", "Add Color"), Icon.add, Styles.flatt, run(function() {
                var current = storage.getColors();
                var seedHex = current.length > 0 ? current[current.length - 1] : "4CC9F0";
                pickColor(seedHex, function(newHex) {
                    var updated = storage.getColors();
                    updated.push(newHex);
                    storage.setColors(updated);
                    rebuildSwatches();
                    rebuildGradientBar();
                    refreshPreview();
                });
            })).size(96, 86).pad(4);
        }
    }

    // 1. Live Preview Box
    root.table(Tex.button, cons(function(box) {
        box.margin(12).left();
        box.add("[accent]" + tr("cg.preview", "Live Preview")).left().row();

        box.table(Tex.pane, cons(function(inner) {
            inner.margin(10).left();
            previewLabel = inner.add("").left().wrap().growX().get();
        })).growX().padTop(6).row();

        box.table(cons(function(meta) {
            meta.left();
            meta.add("[lightgray]" + tr("cg.previewSample", "Preview Text") + ": ").padRight(6);
            var sampleField = meta.field(storage.getPreviewSample(), cons(function(text) {
                storage.setPreviewSample(text);
                refreshPreview();
            })).growX().get();
            sampleField.setMaxLength(80);
            lengthLabel = meta.add("").right().padLeft(10).get();
        })).growX().padTop(6).row();
    })).growX().row();

    // 2. Main Toggles
    root.table(Tex.button, cons(function(toggles) {
        toggles.margin(10).left();
        toggles.defaults().left().pad(3);

        toggles.check(tr("cg.enabled", "Enable Chat Formatting"), storage.getConfig().enabled, boolc(function(v) {
            storage.setEnabled(v);
            refreshPreview();
        })).row();

        toggles.check(tr("cg.gradientEnabled", "Enable Color Gradient"), storage.getConfig().gradientEnabled, boolc(function(v) {
            storage.setGradientEnabled(v);
            rebuildGradientBar();
            refreshPreview();
        })).row();

        toggles.check(tr("cg.gradientPrefix", "Apply Gradient to Prefix"), storage.getConfig().gradientPrefix, boolc(function(v) {
            storage.setGradientPrefix(v);
            refreshPreview();
        })).row();

        toggles.check(tr("cg.gradientPostfix", "Apply Gradient to Postfix"), storage.getConfig().gradientPostfix, boolc(function(v) {
            storage.setGradientPostfix(v);
            refreshPreview();
        })).row();

        toggles.check(tr("cg.reverseGradient", "Reverse Gradient Direction"), storage.getConfig().reverseGradient, boolc(function(v) {
            storage.setReverseGradient(v);
            rebuildGradientBar();
            refreshPreview();
        })).row();
    })).growX().row();

    // 3. Prefix & Postfix Inputs
    root.table(Tex.button, cons(function(affix) {
        affix.margin(10).left();
        var cfg = storage.getConfig();

        affix.add("[accent]" + tr("cg.prefix", "Prefix")).left().padBottom(4).row();
        var prefixField = affix.field(cfg.prefix, cons(function(text) {
            storage.setPrefix(text);
            refreshPreview();
        })).growX().padBottom(8).get();
        prefixField.setMessageText(tr("cg.prefixPlaceholder", "e.g. [gold]*[] "));
        prefixField.setMaxLength(60);
        affix.row();

        affix.add("[accent]" + tr("cg.postfix", "Postfix")).left().padBottom(4).row();
        var postfixField = affix.field(cfg.postfix, cons(function(text) {
            storage.setPostfix(text);
            refreshPreview();
        })).growX().get();
        postfixField.setMessageText(tr("cg.postfixPlaceholder", "e.g.  [cyan]*[]"));
        postfixField.setMaxLength(60);
    })).growX().row();

    // 4. Gradient Colors Palette & Visual Gradient Strip
    root.table(Tex.button, cons(function(pal) {
        pal.margin(10).left();
        pal.add("[accent]" + tr("cg.colors", "Gradient Colors")).left().padBottom(6).row();

        gradientBarTable = pal.table().growX().height(12).padBottom(8).get();
        pal.row();

        swatchesTable = pal.table().left().get();
        pal.row();
    })).growX().row();

    // 5. Presets
    root.table(Tex.button, cons(function(presetsBox) {
        presetsBox.margin(10).left();
        presetsBox.add("[accent]" + tr("cg.presets", "Presets")).left().padBottom(6).row();

        presetsBox.table(cons(function(grid) {
            for (var p = 0; p < storage.PRESETS.length; p++) {
                (function(preset, idx) {
                    var label = formatter.applyGradient(
                        tr(preset.key, preset.fallback),
                        preset.colors,
                        150
                    );
                    grid.button(label, Styles.flatt, run(function() {
                        storage.setColors(preset.colors.slice());
                        storage.setGradientEnabled(true);
                        rebuildSwatches();
                        rebuildGradientBar();
                        refreshPreview();
                    })).size(128, 42).pad(3);

                    if ((idx + 1) % 4 === 0) {
                        grid.row();
                    }
                })(storage.PRESETS[p], p);
            }
        })).left();
    })).growX().row();

    // 6. Hint
    root.add("[lightgray]" + tr("cg.hint", "Tip: type [accent]/cg[] in chat to open this window anytime."))
        .wrap().growX().center().padTop(4);

    rebuildSwatches();
    rebuildGradientBar();
    refreshPreview();
}

function boolc(fn) {
    return new Boolc({ get: fn });
}

function rebuildDialogBody() {
    if (!editorDialog) return;
    editorDialog.cont.clearChildren();
    editorDialog.cont.pane(cons(function(p) {
        p.margin(10);
        var width = Math.min(580, Core.graphics.getWidth() / Scl.scl(1) - 60);
        p.table(cons(function(inner) {
            buildEditorContent(inner);
        })).width(width);
    })).grow();
}

/**
 * Opens the standalone Chat Gradient editor dialog (callable from Settings or /cg in chat).
 */
function openEditorDialog() {
    if (!editorDialog) {
        editorDialog = new BaseDialog(tr("cg.title", "Chat Gradient"));
        editorDialog.addCloseButton();
        editorDialog.buttons.button(tr("cg.reset", "Reset Defaults"), Icon.refresh, run(function() {
            storage.resetAll();
            rebuildDialogBody();
            notifyRefresh();
        })).size(210, 64);
    }

    rebuildDialogBody();
    editorDialog.show();
}

/**
 * Registers the "Chat Gradient" category inside Mindustry's Settings menu.
 */
function registerSettingsCategory() {
    Vars.ui.settings.addCategory(tr("cg.title", "Chat Gradient"), Icon.chat, cons(function(table) {
        table.checkPref(storage.KEYS.enabled, true);
        table.checkPref(storage.KEYS.gradientEnabled, true);
        table.checkPref(storage.KEYS.gradientPrefix, false);
        table.checkPref(storage.KEYS.gradientPostfix, false);
        table.checkPref(storage.KEYS.reverseGradient, false);

        // Custom Setting entry survives SettingsTable.rebuild() on window resize / reset
        var customSetting = extend(SettingsMenuDialog.SettingsTable.Setting, "cg-editor-panel", {
            add: function(t) {
                var panelWidth = Math.min(520, Core.graphics.getWidth() / 1.2 / Scl.scl(1));

                t.table(Tex.button, cons(function(box) {
                    box.margin(10).left();
                    box.add("[accent]" + tr("cg.preview", "Live Preview")).left().row();

                    var previewLbl = box.add("").left().wrap().growX().padTop(4).padBottom(8).get();
                    box.row();

                    var lastPreviewKey = null;
                    function updateMiniPreview() {
                        var cfg = storage.getConfig();
                        var sample = storage.getPreviewSample();
                        if (!sample || sample.trim().length === 0) {
                            sample = tr("cg.previewDefault", "Hello, Mindustry!");
                        }
                        var key = cfg.enabled + "|" + cfg.gradientEnabled + "|" +
                            cfg.gradientPrefix + "|" + cfg.gradientPostfix + "|" +
                            cfg.reverseGradient + "|" + cfg.prefix + "|" +
                            cfg.postfix + "|" + cfg.colors.join(",") + "|" + sample;
                        if (key === lastPreviewKey) return;
                        lastPreviewKey = key;
                        previewLbl.setText(getPreviewPlayerTag() + formatter.formatMessage(sample, cfg));
                    }

                    previewLbl.update(run(updateMiniPreview));
                    updateMiniPreview();

                    box.button(tr("cg.openEditor", "Open Chat Gradient Editor"), Icon.settings, Styles.flatt, run(function() {
                        openEditorDialog();
                    })).growX().height(48).row();

                    box.add("[lightgray]" + tr("cg.commandsHint", "Commands: /cg (settings), /cg on, /cg off, /cg help"))
                        .fontScale(0.85).left().wrap().growX().padTop(6);
                })).width(panelWidth).left().padTop(8).row();
            }
        });

        table.pref(customSetting);
    }));
}

module.exports = {
    openEditorDialog: openEditorDialog,
    registerSettingsCategory: registerSettingsCategory,
    tr: tr
};
