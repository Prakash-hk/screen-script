#target illustrator

(function generateSortedSwatchTilesAndLabels() {
    if (app.documents.length === 0) {
        showCustomErrorDialog("No Document Open", ["Please open an Illustrator document first!"], "SYSTEM");
        return;
    }

    var doc = app.activeDocument;
    var KNOWN_ORDER = [40, 60, 86, 110, 156, 195, 230, 305];

    var garmentSwatch = findGarmentSwatch(doc);

    var selectedMesh = null;
    var includeUnderlay = true;
    var shouldGenerate = false;

    var targetFont = getPreferredFont();

    // --- 1. SCRIPT UI WINDOW ---
    var win = new Window("dialog", "Swatch Panel & Label Generator");
    win.orientation = "column";
    win.alignChildren = ["fill", "top"];
    win.spacing = 16;
    win.margins = 20;
    win.preferredSize.width = 400;

    // PANEL 0: UNDERLAY & MESH OPTIONS
    var panelMesh = win.add("panel", undefined, "Underlay & Mesh Badge Options");
    panelMesh.orientation = "column";
    panelMesh.alignChildren = ["fill", "top"];
    panelMesh.margins = [14, 16, 14, 14];
    panelMesh.spacing = 10;

    var chkWithUnderlay = panelMesh.add("checkbox", undefined, "With Underlay (Screen 1 = UNDERLAY, 110 Mesh)");
    chkWithUnderlay.value = true;
    setSafeScriptUIFont(chkWithUnderlay, "dialog", "BOLD", 11);

    var chkWithoutUnderlay = panelMesh.add("checkbox", undefined, "Without Underlay");
    chkWithoutUnderlay.value = false;
    setSafeScriptUIFont(chkWithoutUnderlay, "dialog", "BOLD", 11);

    chkWithUnderlay.onClick = function() {
        if (chkWithUnderlay.value) {
            chkWithoutUnderlay.value = false;
        } else if (!chkWithoutUnderlay.value) {
            chkWithUnderlay.value = true;
        }
    };

    chkWithoutUnderlay.onClick = function() {
        if (chkWithoutUnderlay.value) {
            chkWithUnderlay.value = false;
        } else if (!chkWithUnderlay.value) {
            chkWithoutUnderlay.value = true;
        }
    };

    var meshRow = panelMesh.add("group");
    meshRow.orientation = "row";
    meshRow.alignChildren = ["left", "center"];
    meshRow.spacing = 10;

    var meshLbl = meshRow.add("statictext", undefined, "Color Mesh Count:");
    meshLbl.preferredSize.width = 115;
    setSafeScriptUIFont(meshLbl, "dialog", "BOLD", 11);

    var meshOptions = ["None", "40 MESH", "60 MESH", "86 MESH", "110 MESH", "156 MESH", "195 MESH", "230 MESH", "305 MESH"];
    var meshDropdown = meshRow.add("dropdownlist", undefined, meshOptions);
    meshDropdown.selection = 0; // "None"
    meshDropdown.preferredSize.width = 160;
    meshLbl.enabled = true;
    meshDropdown.enabled = true;

    // ACTION BUTTONS
    var btnRow = win.add("group");
    btnRow.orientation = "row";
    btnRow.spacing = 12;
    btnRow.alignment = ["center", "top"];

    var okBtn = btnRow.add("button", undefined, "Generate");
    okBtn.size = [125, 34];
    setSafeScriptUIFont(okBtn, "dialog", "BOLD", 11);

    var cancelBtn = btnRow.add("button", undefined, "Cancel");
    cancelBtn.size = [110, 34];
    setSafeScriptUIFont(cancelBtn, "dialog", "REGULAR", 11);

    okBtn.onClick = function() {
        includeUnderlay = chkWithUnderlay.value && !chkWithoutUnderlay.value;
        selectedMesh = meshDropdown.selection ? parseMeshSelection(meshDropdown.selection.text) : null;
        shouldGenerate = true;
        win.close();
    };

    cancelBtn.onClick = function() {
        shouldGenerate = false;
        win.close();
    };

    win.show();

    if (!shouldGenerate) return;

    // --- 2. SELECT ALL UNUSED SWATCHES AND DELETE BEFORE RUNNING SCREENS ---
    selectAndDeleteUnusedSwatches(doc, includeUnderlay, garmentSwatch);

    // Refresh garment swatch reference if needed
    garmentSwatch = findGarmentSwatch(doc);

    // --- 3. COLLECT TARGET SWATCHES AFTER UNUSED CLEANUP ---
    var collected = collectTargetSwatches(doc);
    var regularSwatches = collected.regular;
    var lastWhiteSwatch = collected.singleWhite;
    var series8000Swatches = collected.series8000;

    // Sort regular non-white swatches from light to dark
    regularSwatches.sort(function (a, b) {
        return getLightnessScore(b.swatch) - getLightnessScore(a.swatch);
    });

    // Sort 800 / 8000 series swatches from light to dark
    series8000Swatches.sort(function (a, b) {
        return getLightnessScore(b.swatch) - getLightnessScore(a.swatch);
    });

    // --- 4. RESOLVE UNDERLAY SWATCH WHEN ENABLED ---
    var underlaySwatch = null;
    if (includeUnderlay) {
        var defaultUnderlayName = "UNDERLAY";
        var baseSwatches = findUnderlySwatches(doc);
        underlaySwatch = (baseSwatches.length > 0)
            ? baseSwatches[0]
            : createUnderlaySwatch(doc, defaultUnderlayName);
    }

    // --- 5. BUILD SCREEN PRINT LIST: 1) UNDERLAY, 2) LIGHT-TO-DARK, 3) WHITE, 4) 800/8000 LAST ---
    var rowsToPrint = [];

    // 1. UNDERLAY first (only when With Underlay is ticked, defaulting to 110 Mesh)
    if (includeUnderlay && underlaySwatch) {
        rowsToPrint.push({
            swatch: underlaySwatch,
            type: "UNDERLAY",
            label: "UNDERLAY",
            note: "",
            forcedMesh: 110
        });
    }

    // 2. Light-to-dark regular PMS / BLACK swatches
    for (var m = 0; m < regularSwatches.length; m++) {
        var item = regularSwatches[m];
        rowsToPrint.push({
            swatch: item.swatch,
            type: item.type,
            label: formatLabelText(item.swatch ? item.swatch.name : "", item.type),
            note: (item.type === "PMS") ? "PMS" : "DELETE FOR DTS",
            forcedMesh: null
        });
    }

    // 3. Single WHITE swatch (when present)
    if (lastWhiteSwatch) {
        rowsToPrint.push({
            swatch: lastWhiteSwatch,
            type: "WHITE",
            label: formatLabelText(lastWhiteSwatch.name, "WHITE"),
            note: "DELETE FOR DTS",
            forcedMesh: null
        });
    }

    // 4. 800 / 8000 series PMS swatches placed AFTER WHITE (or last if no WHITE), using 86 Mesh
    for (var s8 = 0; s8 < series8000Swatches.length; s8++) {
        var item8 = series8000Swatches[s8];
        rowsToPrint.push({
            swatch: item8.swatch,
            type: item8.type,
            label: formatLabelText(item8.swatch ? item8.swatch.name : "", item8.type),
            note: (item8.type === "PMS") ? "PMS" : "DELETE FOR DTS",
            forcedMesh: 86
        });
    }

    // --- 6. BUILD SWATCH PANEL ORDER: [UNDERLAY if ticked] > LIGHT-TO-DARK > WHITE > 800/8000 > GARMENT LAST ---
    var panelOrderSwatches = [];
    for (var r = 0; r < rowsToPrint.length; r++) {
        if (rowsToPrint[r].swatch) {
            panelOrderSwatches.push(rowsToPrint[r].swatch);
        }
    }
    if (garmentSwatch) {
        panelOrderSwatches.push(garmentSwatch);
    }
    sortSwatchTiles(doc, panelOrderSwatches);

    // --- 7. COLLECT BADGES ---
    var availableBadges = [];
    collectBadges(doc, availableBadges);
    availableBadges.sort(function (a, b) { return b.top - a.top; });

    // --- 8. TARGET 'INFO' LAYER ---
    var targetLayer;
    try {
        targetLayer = doc.layers.getByName("INFO");
    } catch (e) {
        targetLayer = doc.layers.add();
        targetLayer.name = "INFO";
    }
    targetLayer.locked = false;
    targetLayer.visible = true;

    // --- 9. GENERATE LAYOUT ON 'INFO' LAYER ---
    var abIndex = doc.artboards.getActiveArtboardIndex();
    var abBounds = doc.artboards[abIndex].artboardRect;

    var startX = abBounds[0] + (9.5 * 72);
    var startY = abBounds[1] - (1.5 * 72);

    var fontSize = 18;
    var fontLeading = 17.2128;
    var rowStep = 17.2128;

    for (var k = 0; k < rowsToPrint.length; k++) {
        var screenNum = k + 1;
        var currentY = startY - (k * rowStep);
        var rowInfo = rowsToPrint[k];
        var swObj = rowInfo.swatch;
        var swType = rowInfo.type; // "UNDERLAY", "PMS", "BLACK", or "WHITE"
        var screenColor = swObj ? swObj.color : null;
        var isWhite = (swType === "WHITE");

        var textGroup = targetLayer.groupItems.add();

        var leftFrame = textGroup.textFrames.add();
        leftFrame.contents = "SCREEN " + screenNum + ". ";
        leftFrame.note = "";
        formatText(leftFrame, screenColor, targetFont, fontSize, fontLeading);
        leftFrame.left = startX;
        leftFrame.top = currentY;

        var rightFrame = textGroup.textFrames.add();
        rightFrame.contents = rowInfo.label.toUpperCase();
        formatText(rightFrame, screenColor, targetFont, fontSize, fontLeading);

        var leftWidth = 108;
        try {
            var leftB = getItemBounds(leftFrame);
            leftWidth = (leftB.right - leftB.left);
            if (isNaN(leftWidth) || leftWidth <= 0) leftWidth = 108;
        } catch (err) {}

        rightFrame.left = startX + leftWidth;
        rightFrame.top = currentY;
        rightFrame.note = rowInfo.note;

        // ATTACH MESH BADGE
        var targetMesh = null;
        if (swType === "UNDERLAY") {
            targetMesh = rowInfo.forcedMesh;
        } else if (rowInfo.forcedMesh !== null) {
            targetMesh = rowInfo.forcedMesh;
        } else {
            targetMesh = selectedMesh;
            if (swObj && is800Or8000SeriesPMS(swObj.name)) {
                targetMesh = 86;
            }
        }

        var badgeCopy = null;
        if (targetMesh !== null && availableBadges.length > 0) {
            var badgeIdx = indexOfNum(KNOWN_ORDER, targetMesh);
            if (badgeIdx !== -1 && badgeIdx < availableBadges.length) {
                var srcBadge = availableBadges[badgeIdx];
                badgeCopy = srcBadge.duplicate(targetLayer, ElementPlacement.PLACEATEND);

                if (screenColor) {
                    recolorBadge(badgeCopy, screenColor);
                }

                var rightB = getItemBounds(rightFrame);
                var badgeGap = 6;

                badgeCopy.left = rightB.right + badgeGap;

                var textCenterY = currentY - 9;
                badgeCopy.top = textCenterY + (badgeCopy.height / 2);
            }
        }

        // BACKGROUND BOX FOR WHITE SWATCH
        if (isWhite && garmentSwatch) {
            app.redraw();

            var lB = getItemBounds(leftFrame);
            var fitLeft = lB.left;
            var fitRight = lB.right;

            var rB = getItemBounds(rightFrame);
            if (rB.right > fitRight) fitRight = rB.right;

            if (badgeCopy) {
                var badgeB = getItemBounds(badgeCopy);
                if (badgeB.right > fitRight) fitRight = badgeB.right;
            }

            createFitBox(garmentSwatch, fitLeft, fitRight, targetLayer, currentY);
        }
    }

    app.redraw();

    // =========================================================================
    // SELECT ALL UNUSED SWATCHES AND DELETE
    // =========================================================================

    function selectAndDeleteUnusedSwatches(document, keepUnderlay, protectGarment) {
        if (!document || !document.swatches) return;

        var usedColorKeys = collectUsedColorKeys(document);
        var unusedCandidates = [];

        for (var i = 0; i < document.swatches.length; i++) {
            var sw = document.swatches[i];
            if (!sw || !sw.name) continue;
            if (sw.name === "[None]" || sw.name === "[Registration]") continue;
            if (protectGarment && sw === protectGarment) continue;
            if (keepUnderlay && isUnderlaySwatchObj(sw)) continue;

            if (!isSwatchUsedInDocument(sw, usedColorKeys)) {
                unusedCandidates.push(sw);
            }
        }

        try {
            for (var s = 0; s < document.swatches.length; s++) {
                try { document.swatches[s].selected = false; } catch (eSel) {}
            }
            for (var u = 0; u < unusedCandidates.length; u++) {
                try { unusedCandidates[u].selected = true; } catch (eSel2) {}
            }
            if (typeof document.swatches.removeSelected === "function") {
                document.swatches.removeSelected();
                return;
            }
        } catch (eRemSel) {}

        for (var d = unusedCandidates.length - 1; d >= 0; d--) {
            try {
                unusedCandidates[d].remove();
            } catch (eRem) {}
        }
    }

    function collectUsedColorKeys(document) {
        var keys = {};
        if (!document || !document.pageItems) return keys;

        function recordColor(col) {
            if (!col) return;
            var key = getColorSignature(col);
            if (key) keys[key] = true;
        }

        function scanItems(items) {
            for (var i = 0; i < items.length; i++) {
                var it = items[i];
                try {
                    if (it.filled && it.fillColor) recordColor(it.fillColor);
                    if (it.stroked && it.strokeColor) recordColor(it.strokeColor);

                    if (it.typename === "TextFrame" && it.textRange && it.textRange.characterAttributes) {
                        var ca = it.textRange.characterAttributes;
                        if (ca.fillColor) recordColor(ca.fillColor);
                        if (ca.strokeColor) recordColor(ca.strokeColor);
                    } else if (it.typename === "GroupItem" && it.pageItems) {
                        scanItems(it.pageItems);
                    } else if (it.typename === "CompoundPathItem" && it.pathItems) {
                        scanItems(it.pathItems);
                    }
                } catch (eItem) {}
            }
        }

        scanItems(document.pageItems);
        return keys;
    }

    function isSwatchUsedInDocument(swatchObj, usedColorKeys) {
        if (!swatchObj || !swatchObj.color) return true;
        var sig = getColorSignature(swatchObj.color);
        if (sig && usedColorKeys[sig]) {
            return true;
        }
        return false;
    }

    function getColorSignature(col) {
        if (!col || !col.typename) return "";
        if (col.typename === "SpotColor" && col.spot) {
            return "SPOT:" + col.spot.name + ":" + Math.round((col.tint || 100) * 100);
        }
        if (col.typename === "CMYKColor") {
            return "CMYK:" +
                Math.round(col.cyan * 100) + "," +
                Math.round(col.magenta * 100) + "," +
                Math.round(col.yellow * 100) + "," +
                Math.round(col.black * 100);
        }
        if (col.typename === "RGBColor") {
            return "RGB:" +
                Math.round(col.red * 100) + "," +
                Math.round(col.green * 100) + "," +
                Math.round(col.blue * 100);
        }
        if (col.typename === "GrayColor") {
            return "GRAY:" + Math.round(col.gray * 100);
        }
        if (col.typename === "LabColor") {
            return "LAB:" +
                Math.round(col.l * 100) + "," +
                Math.round(col.a * 100) + "," +
                Math.round(col.b * 100);
        }
        return col.typename;
    }

    // =========================================================================
    // SORT SWATCH TILES IN SWATCHES PANEL
    // =========================================================================

    function sortSwatchTiles(document, orderedSwatches) {
        if (!document || !document.swatches || !orderedSwatches || orderedSwatches.length === 0) return;

        var uniqueList = [];
        for (var u = 0; u < orderedSwatches.length; u++) {
            var cand = orderedSwatches[u];
            if (!cand) continue;
            if (cand.name === "[None]" || cand.name === "[Registration]") continue;

            var alreadyIn = false;
            for (var ex = 0; ex < uniqueList.length; ex++) {
                if (uniqueList[ex] === cand) {
                    alreadyIn = true;
                    break;
                }
            }
            if (!alreadyIn) {
                uniqueList.push(cand);
            }
        }
        if (uniqueList.length === 0) return;

        var anchorSwatch = null;
        for (var i = 0; i < document.swatches.length; i++) {
            var swName = document.swatches[i].name;
            if (swName !== "[None]" && swName !== "[Registration]") {
                anchorSwatch = document.swatches[i];
                break;
            }
        }

        if (anchorSwatch) {
            for (var r = uniqueList.length - 1; r >= 0; r--) {
                var targetSw = uniqueList[r];
                if (targetSw === anchorSwatch) continue;
                try {
                    targetSw.move(anchorSwatch, ElementPlacement.PLACEBEFORE);
                    anchorSwatch = targetSw;
                } catch (e) {}
            }
        } else {
            for (var p = 0; p < uniqueList.length; p++) {
                try {
                    uniqueList[p].move(document, ElementPlacement.PLACEATEND);
                } catch (e) {}
            }
        }
    }

    // =========================================================================
    // LIGHT-TO-DARK COLOR VALUE HELPER
    // =========================================================================

    function getLightnessScore(swatchObj) {
        if (!swatchObj || !swatchObj.color) return 0;

        var col = swatchObj.color;
        if (col.typename === "SpotColor") {
            col = col.spot.color;
        }

        if (col.typename === "RGBColor") {
            return (0.2126 * col.red) + (0.7152 * col.green) + (0.0722 * col.blue);
        } else if (col.typename === "CMYKColor") {
            var c = Math.max(0, Math.min(100, col.cyan)) / 100;
            var m = Math.max(0, Math.min(100, col.magenta)) / 100;
            var y = Math.max(0, Math.min(100, col.yellow)) / 100;
            var k = Math.max(0, Math.min(100, col.black)) / 100;

            var r = 255 * (1 - c) * (1 - k);
            var g = 255 * (1 - m) * (1 - k);
            var b = 255 * (1 - y) * (1 - k);
            return (0.2126 * r) + (0.7152 * g) + (0.0722 * b);
        } else if (col.typename === "GrayColor") {
            var grayVal = Math.max(0, Math.min(100, col.gray));
            return ((100 - grayVal) / 100) * 255;
        } else if (col.typename === "LabColor") {
            return (Math.max(0, Math.min(100, col.l)) / 100) * 255;
        }

        return 127.5;
    }

    // =========================================================================
    // UNDERLAY & SWATCH DETECTION HELPERS
    // =========================================================================

    function findUnderlySwatches(document) {
        var foundBases = [];
        for (var s = 0; s < document.swatches.length; s++) {
            var sw = document.swatches[s];
            var nameUpper = sw.name.toUpperCase();
            if (nameUpper === "UNDERLAY" || /\bUNDERLAY\b/.test(nameUpper)) {
                foundBases.push(sw);
            }
        }
        return foundBases;
    }

    function createUnderlaySwatch(document, swatchName) {
        var spot;
        try {
            spot = document.spots.getByName(swatchName);
        } catch (e) {
            spot = document.spots.add();
            spot.name = swatchName;
        }

        spot.colorType = ColorModel.SPOT;

        var cmykColor = new CMYKColor();
        cmykColor.cyan = 6.16;
        cmykColor.magenta = 25.62;
        cmykColor.yellow = 10.65;
        cmykColor.black = 0;

        spot.color = cmykColor;

        try {
            return document.swatches.getByName(swatchName);
        } catch (err) {
            for (var i = 0; i < document.swatches.length; i++) {
                if (document.swatches[i].name === swatchName) {
                    return document.swatches[i];
                }
            }
        }
        return null;
    }

    function collectTargetSwatches(document) {
        var regular = [];
        var singleWhite = null;
        var series8000 = [];

        for (var i = 0; i < document.swatches.length; i++) {
            var sw = document.swatches[i];
            if (isExcludedPMS234C(sw) || isGarmentSwatch(sw) || isUnderlaySwatchObj(sw)) {
                continue;
            }
            var detectedType = classifySwatch(sw);
            if (detectedType === "WHITE") {
                if (!singleWhite) {
                    singleWhite = sw;
                }
            } else if (detectedType !== null) {
                var entry = {
                    swatch: sw,
                    type: detectedType
                };
                if (detectedType === "PMS" && is800Or8000SeriesPMS(sw.name)) {
                    series8000.push(entry);
                } else {
                    regular.push(entry);
                }
            }
        }

        return {
            regular: regular,
            singleWhite: singleWhite,
            series8000: series8000
        };
    }

    function isUnderlaySwatchObj(swatchObj) {
        if (!swatchObj || !swatchObj.name) return false;
        var nameUpper = swatchObj.name.toUpperCase();
        return (nameUpper === "UNDERLAY" || /\bUNDERLAY\b/.test(nameUpper));
    }

    function isGarmentSwatch(swatchObj) {
        if (!swatchObj || !swatchObj.name) return false;
        var swNameUpper = swatchObj.name.toUpperCase();
        return (swNameUpper.indexOf("G01-") === 0 || swNameUpper.indexOf("GARMENT") !== -1);
    }

    function isExcludedPMS234C(swatchObj) {
        if (!swatchObj || !swatchObj.name) return false;
        var normalized = swatchObj.name.toUpperCase().replace(/\s+/g, " ");
        return /\bPMS\s*234\s*C\b/.test(normalized);
    }

    function formatLabelText(rawName, swType) {
        if (!rawName) return "";
        var cleaned = rawName.replace(/^\s+|\s+$/g, "").toUpperCase();

        if (/UNDERLA?Y\s*BASE/i.test(cleaned) || /\bUNDERLAY\b/i.test(cleaned)) {
            return "UNDERLAY";
        }

        cleaned = cleaned.replace(/\(\s*MUTE\s*\)/gi, " ");
        cleaned = cleaned.replace(/\bMUTE\b/gi, " ");

        if (swType === "PMS") {
            cleaned = cleaned.replace(/(\d+)\s*C\b/g, "$1").replace(/\s+C$/i, "");
        }

        cleaned = cleaned.replace(/\s{2,}/g, " ").replace(/^\s+|\s+$/g, "");
        return cleaned;
    }

    function classifySwatch(swatchObj) {
        if (!swatchObj || !swatchObj.name) return null;

        if (isWhiteSwatch(swatchObj)) {
            return "WHITE";
        }
        if (isPMSSwatch(swatchObj)) {
            return "PMS";
        }
        if (isBlackSwatch(swatchObj)) {
            return "BLACK";
        }
        return null;
    }

    function isPMSSwatch(swatchObj) {
        if (!swatchObj || !swatchObj.name) return false;
        var nameUpper = swatchObj.name.toUpperCase();

        if (/\bPMS\b/i.test(nameUpper) || /\bPANTONE\b/i.test(nameUpper)) {
            return true;
        }
        if (/\b\d{3,4}\s*[CU]\b/i.test(nameUpper)) {
            return true;
        }
        return false;
    }

    function isWhiteSwatch(swatchObj) {
        if (!swatchObj) return false;
        var swNameUpper = swatchObj.name.toUpperCase();

        if (swNameUpper.indexOf("WHITE") !== -1) {
            return true;
        }

        var col = swatchObj.color;
        if (col.typename === "SpotColor") {
            col = col.spot.color;
        }

        if (col.typename === "CMYKColor") {
            return (col.cyan === 0 && col.magenta === 0 && col.yellow === 0 && col.black === 0);
        } else if (col.typename === "RGBColor") {
            return (col.red === 255 && col.green === 255 && col.blue === 255);
        } else if (col.typename === "GrayColor") {
            return (col.gray === 0);
        }

        return false;
    }

    function isBlackSwatch(swatchObj) {
        if (!swatchObj) return false;
        var swNameUpper = swatchObj.name.toUpperCase();

        if (/\bBLACK\b/i.test(swNameUpper)) {
            return true;
        }

        var col = swatchObj.color;
        if (col.typename === "SpotColor") {
            col = col.spot.color;
        }

        if (col.typename === "CMYKColor") {
            return (col.cyan === 0 && col.magenta === 0 && col.yellow === 0 && col.black === 100);
        } else if (col.typename === "RGBColor") {
            return (col.red === 0 && col.green === 0 && col.blue === 0);
        } else if (col.typename === "GrayColor") {
            return (col.gray === 100);
        }

        return false;
    }

    function is800Or8000SeriesPMS(swatchName) {
        if (!swatchName) return false;
        return /\b8\d{2,3}\b/.test(swatchName.toUpperCase());
    }

    // =========================================================================
    // GENERAL HELPERS
    // =========================================================================

    function getItemBounds(item) {
        try {
            var bounds = item.visibleBounds;
            return {
                left: bounds[0],
                top: bounds[1],
                right: bounds[2],
                bottom: bounds[3]
            };
        } catch (e) {
            return {
                left: item.left,
                top: item.top,
                right: item.left + item.width,
                bottom: item.top - item.height
            };
        }
    }

    function createFitBox(boxSwatch, left, right, parentLayer, currentY) {
        if (!boxSwatch) return;

        var workLayer = parentLayer || doc.activeLayer;

        var paddingX = 3;
        var boxLeft = left - paddingX;
        var boxWidth = (right - left) + (paddingX * 2);

        var boxHeight = 15.9336;
        var textCenterY = currentY - 9;
        var boxTop = textCenterY + (boxHeight / 2);

        var box = workLayer.pathItems.rectangle(boxTop, boxLeft, boxWidth, boxHeight);
        box.stroked = false;
        box.filled = true;
        box.fillColor = boxSwatch.color;
        box.note = "DELETE FOR DTS";

        box.showCenter = true;
        box.zOrder(ZOrderMethod.SENDTOBACK);
    }

    function recolorBadge(item, color) {
        if (!color) return;

        if (item.typename === "GroupItem") {
            for (var i = 0; i < item.pageItems.length; i++) {
                recolorBadge(item.pageItems[i], color);
            }
        } else if (item.typename === "PathItem") {
            if (item.filled) item.fillColor = color;
            if (item.stroked) item.strokeColor = color;
        } else if (item.typename === "CompoundPathItem") {
            for (var j = 0; j < item.pathItems.length; j++) {
                if (item.pathItems[j].filled) item.pathItems[j].fillColor = color;
                if (item.pathItems[j].stroked) item.pathItems[j].strokeColor = color;
            }
        } else if (item.typename === "TextFrame") {
            item.textRange.characterAttributes.fillColor = color;
        }
    }

    function parseMeshSelection(str) {
        if (!str || str === "None") return null;
        var num = parseInt(str, 10);
        return isNaN(num) ? null : num;
    }

    function collectBadges(container, results) {
        for (var i = 0; i < container.pageItems.length; i++) {
            var item = container.pageItems[i];
            if (item.typename === "GroupItem" && isBadgeGroup(item)) {
                results.push(item);
            }
        }
    }

    function isBadgeGroup(group) {
        var hasCompound = false, hasPath = false;
        for (var i = 0; i < group.pageItems.length; i++) {
            var t = group.pageItems[i].typename;
            if (t === "CompoundPathItem") hasCompound = true;
            if (t === "PathItem") hasPath = true;
        }
        if (!hasCompound || !hasPath) return false;

        var w = group.width;
        var h = group.height;
        if (h <= 0) return false;

        var ratio = w / h;
        return (ratio >= 1.4 && w < 150 && h < 50);
    }

    function indexOfNum(arr, val) {
        for (var i = 0; i < arr.length; i++) {
            if (arr[i] === val) return i;
        }
        return -1;
    }

    function findGarmentSwatch(document) {
        for (var i = 0; i < document.swatches.length; i++) {
            var sw = document.swatches[i];
            var swNameUpper = sw.name.toUpperCase();
            if (swNameUpper.indexOf("G01-") === 0 || swNameUpper.indexOf("GARMENT") !== -1) {
                return sw;
            }
        }
        return null;
    }

    function showCustomErrorDialog(titleStr, itemsList, processTag) {
        var dlg = new Window("dialog", titleStr);
        dlg.orientation = "column";
        dlg.alignChildren = ["fill", "top"];
        dlg.spacing = 16;
        dlg.margins = 20;
        dlg.preferredSize.width = 360;

        var header = dlg.add("statictext", undefined, titleStr.toUpperCase());
        setSafeScriptUIFont(header, "dialog", "BOLD", 13);
        header.alignment = ["center", "top"];

        var card = dlg.add("panel", undefined, " Details (" + processTag + ") ");
        card.orientation = "column";
        card.alignChildren = ["left", "top"];
        card.margins = [16, 18, 16, 14];
        card.spacing = 6;

        for (var i = 0; i < itemsList.length; i++) {
            var item = card.add("statictext", undefined, "\u2022  " + itemsList[i]);
            setSafeScriptUIFont(item, "dialog", "REGULAR", 11);
        }

        var okBtn = dlg.add("button", undefined, "OK");
        okBtn.size = [120, 34];
        okBtn.alignment = ["center", "top"];

        okBtn.onClick = function() { dlg.close(); };
        dlg.show();
    }

    function getPreferredFont() {
        try { return app.textFonts.getByName("HelveticaNeue-Bold"); } catch (e) {}
        try { return app.textFonts.getByName("MyriadPro-Bold"); } catch (e) {}

        for (var f = 0; f < app.textFonts.length; f++) {
            var fontName = app.textFonts[f].name;
            if (fontName.indexOf("Helvetica") !== -1 || fontName.indexOf("Myriad") !== -1) {
                return app.textFonts[f];
            }
        }
        return null;
    }

    function formatText(frame, color, fontObj, size, leading) {
        var tr = frame.textRange;
        tr.characterAttributes.size = size;
        tr.characterAttributes.leading = leading;

        try { tr.characterAttributes.tracking = 0; } catch (e) {}
        try { tr.characterAttributes.autoKerning = AutoKerningType.OPTICAL; } catch (e) {}

        if (color) {
            try { tr.characterAttributes.fillColor = color; } catch (e) {}
        }
        if (fontObj) {
            try { tr.characterAttributes.textFont = fontObj; } catch (e) {}
        }
    }

    function setSafeScriptUIFont(element, fontType, style, size) {
        try {
            element.graphics.font = ScriptUI.newFont(fontType, style, size);
        } catch (e) {}
    }
})();