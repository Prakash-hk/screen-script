(function generateScreenLabelsWithMesh() {
    if (app.documents.length === 0) {
        showCustomErrorDialog("No Document Open", ["Please open an Illustrator document first!"], "SYSTEM");
        return;
    }

    var doc = app.activeDocument;
    var KNOWN_ORDER = [40, 60, 86, 110, 156, 195, 230, 305];

    var selectedType = null; // 'X' or 'P'
    var selectedVal = null;  // 1 through 10
    var selectedMesh = 156;  // Default Mesh Count for Color Screens
    var printBaseMeshEnabled = true; // Checkbox status for Underlay Base Mesh Badge

    var targetFont = getPreferredFont();

    // --- 1. SCRIPT UI WINDOW ---
    var win = new Window("dialog", "Screen Process & Mesh Generator");
    win.orientation = "column";
    win.alignChildren = ["fill", "top"];
    win.spacing = 16;
    win.margins = 20;

    var header = win.add("group");
    header.orientation = "column";
    header.alignChildren = ["center", "top"];
    header.spacing = 4;
    var title = header.add("statictext", undefined, "SELECT PROCESS METHOD & MESH");
    setSafeScriptUIFont(title, "dialog", "BOLD", 14);
    var subtitle = header.add("statictext", undefined, "Choose a process button below to generate screen labels");
    setSafeScriptUIFont(subtitle, "dialog", "ITALIC", 10);

    // PANEL 0: MESH SELECTION & BASE MESH TOGGLE
    var panelMesh = win.add("panel", undefined, "Mesh Badge Options");
    panelMesh.orientation = "column";
    panelMesh.alignChildren = ["fill", "top"];
    panelMesh.margins = [14, 16, 14, 14];
    panelMesh.spacing = 10;

    var chkPrintBaseMesh = panelMesh.add("checkbox", undefined, "Print Underlay Base Mesh Badge");
    chkPrintBaseMesh.value = true;
    setSafeScriptUIFont(chkPrintBaseMesh, "dialog", "REGULAR", 11);

    var meshRow = panelMesh.add("group");
    meshRow.orientation = "row";
    meshRow.alignChildren = ["left", "center"];
    meshRow.spacing = 10;

    var meshLbl = meshRow.add("statictext", undefined, "Color Mesh Count:");
    meshLbl.preferredSize.width = 120;
    setSafeScriptUIFont(meshLbl, "dialog", "BOLD", 11);

    var meshOptions = ["156 MESH", "40 MESH", "60 MESH", "86 MESH", "110 MESH", "195 MESH", "230 MESH", "305 MESH", "None"];
    var meshDropdown = meshRow.add("dropdownlist", undefined, meshOptions);
    meshDropdown.selection = 0;
    meshDropdown.preferredSize.width = 160;

    // PANEL 1: X PROCESS
    var panelX = win.add("panel", undefined, "X Process  (Includes Underlay Base)");
    panelX.orientation = "column";
    panelX.alignChildren = ["center", "top"];
    panelX.margins = [14, 18, 14, 14];
    panelX.spacing = 10;

    var xRow1 = panelX.add("group");
    xRow1.spacing = 8;
    var xRow2 = panelX.add("group");
    xRow2.spacing = 8;

    for (var i = 1; i <= 10; i++) {
        var pRow = (i <= 5) ? xRow1 : xRow2;
        var btnX = pRow.add("button", undefined, "X" + i);
        btnX.size = [58, 34];
        btnX.val = i;
        setSafeScriptUIFont(btnX, "dialog", "BOLD", 12);

        btnX.onClick = function() {
            selectedType = 'X';
            selectedVal = this.val;
            printBaseMeshEnabled = chkPrintBaseMesh.value;
            selectedMesh = parseMeshSelection(meshDropdown.selection.text);
            win.close();
        };
    }

    // PANEL 2: P PROCESS
    var panelP = win.add("panel", undefined, "P Process  (Color Screens Only)");
    panelP.orientation = "column";
    panelP.alignChildren = ["center", "top"];
    panelP.margins = [14, 18, 14, 14];
    panelP.spacing = 10;

    var pRow1 = panelP.add("group");
    pRow1.spacing = 8;
    var pRow2 = panelP.add("group");
    pRow2.spacing = 8;

    for (var j = 1; j <= 10; j++) {
        var parentRowP = (j <= 5) ? pRow1 : pRow2;
        var btnP = parentRowP.add("button", undefined, "P" + j);
        btnP.size = [58, 34];
        btnP.val = j;
        setSafeScriptUIFont(btnP, "dialog", "BOLD", 12);

        btnP.onClick = function() {
            selectedType = 'P';
            selectedVal = this.val;
            printBaseMeshEnabled = chkPrintBaseMesh.value;
            selectedMesh = parseMeshSelection(meshDropdown.selection.text);
            win.close();
        };
    }

    var divider = win.add("panel");
    divider.alignment = ["fill", "top"];
    divider.preferredSize.height = 2;

    var cancelBtn = win.add("button", undefined, "Cancel");
    cancelBtn.size = [120, 34];
    cancelBtn.alignment = ["center", "top"];
    setSafeScriptUIFont(cancelBtn, "dialog", "REGULAR", 11);
    cancelBtn.onClick = function() {
        win.close();
    };

    win.show();

    if (selectedType === null || selectedVal === null) return;

    var availableBadges = [];
    collectBadges(doc, availableBadges);
    availableBadges.sort(function (a, b) { return b.top - a.top; });

    // =========================================================================
    // 3. SPECIAL HANDLING FOR X2 PROCESS METHOD (INCLUDES DASHED LINE)
    // =========================================================================
    if (selectedType === 'X' && selectedVal === 2) {
        
        var targetLayerX2;
        try {
            targetLayerX2 = doc.layers.getByName("INFO");
        } catch (e) {
            targetLayerX2 = doc.layers.add();
            targetLayerX2.name = "INFO";
        }
        targetLayerX2.locked = false;
        targetLayerX2.visible = true;

        var baseDefinitions = [
            { name: "030-KOO-WHITEBASE", cmyk: [65, 0, 100, 0] },
            { name: "030-KO1-WHITEBASE", cmyk: [100, 0, 0, 0] },
            { name: "030-KO2-WHITEBASE", cmyk: [0, 100, 0, 0] }
        ];

        var baseSwatches = [];
        for (var bIdx = 0; bIdx < baseDefinitions.length; bIdx++) {
            var bDef = baseDefinitions[bIdx];
            var sw = getOrCreateSpotSwatch(doc, bDef.name, bDef.cmyk);
            baseSwatches.push(sw);
        }

        var sw1 = findSwatchForScreen(doc, 1, false);
        var sw2 = findSwatchForScreen(doc, 2, false);

        var missingX2 = [];
        if (!sw1) missingX2.push("SCREEN 1 -> Missing swatch starting with '010-I-'");
        if (!sw2) missingX2.push("SCREEN 2 -> Missing swatch starting with '020-I-'");

        if (missingX2.length > 0) {
            showCustomErrorDialog("Missing Color Swatches", missingX2, "X2");
            return;
        }

        var abIndexX2 = doc.artboards.getActiveArtboardIndex();
        var abBoundsX2 = doc.artboards[abIndexX2].artboardRect;
        var startXX2 = abBoundsX2[0] + (9.5 * 72);
        var startYX2 = abBoundsX2[1] - (1.5 * 72);

        var fontSizeX2 = 18;          
        var fontLeadingX2 = 17.2128;  
        var rowStepX2 = 17.2128;      

        var registrationColor = doc.swatches.getByName("[Registration]").color;

        // --- RENDER "SEQ. 001" HEADER ---
        var seqGroup = targetLayerX2.groupItems.add();
        var seqFrame = seqGroup.textFrames.add();
        seqFrame.contents = "SEQ. 001";
        seqFrame.note = "DELETE FOR DTS";
        formatText(seqFrame, registrationColor, targetFont, fontSizeX2, fontLeadingX2);
        seqFrame.left = startXX2;
        seqFrame.top = startYX2;

        var rowOffsetY = startYX2 - rowStepX2;

        // --- RENDER SCREEN 1 ---
        renderX2ScreenRow(1, sw1, startXX2, rowOffsetY, targetLayerX2, targetFont, fontSizeX2, fontLeadingX2, selectedMesh, availableBadges);

        // --- RENDER SCREEN 2 ---
        renderX2ScreenRow(2, sw2, startXX2, rowOffsetY - rowStepX2, targetLayerX2, targetFont, fontSizeX2, fontLeadingX2, selectedMesh, availableBadges);

        // --- RENDER SCREEN 3. BASE KO0 ---
        var currentY_KO0 = rowOffsetY - (2 * rowStepX2);
        renderX2BaseText(targetLayerX2, "SCREEN 3. BASE KO0", baseSwatches[0], startXX2, currentY_KO0, targetFont, fontSizeX2, fontLeadingX2);

        // --- DRAW DASHED SEPARATOR LINE (EXCLUSIVE TO X2) ---
        var lineY = currentY_KO0 - (rowStepX2 * 1.35); 
        var sepLine = targetLayerX2.pathItems.add();
        sepLine.setEntirePath([[startXX2, lineY], [startXX2 + 350, lineY]]);
        sepLine.filled = false;
        sepLine.stroked = true;
        sepLine.strokeColor = registrationColor;
        sepLine.strokeWidth = 0.9509;
        sepLine.dashArray = [2.8528, 2.8528]; 
        sepLine.note = "DELETE FOR DTS";

        // --- RENDER SCREEN 3. BASE KO1 & BASE KO2 (UNDER LINE) ---
        var underLineY = lineY - (rowStepX2 * 0.75);

        // BASE KO1
        var ko1Frame = renderX2BaseText(targetLayerX2, "SCREEN 3. BASE KO1", baseSwatches[1], startXX2, underLineY, targetFont, fontSizeX2, fontLeadingX2);
        
        var ko1Width = 180;
        try {
            var ko1B = getItemBounds(ko1Frame);
            ko1Width = (ko1B.right - ko1B.left);
        } catch(e) {}

        // BASE KO2 (Placed side-by-side next to KO1)
        var gapBetweenBases = 25;
        var ko2X = startXX2 + ko1Width + gapBetweenBases;
        renderX2BaseText(targetLayerX2, "SCREEN 3. BASE KO2", baseSwatches[2], ko2X, underLineY, targetFont, fontSizeX2, fontLeadingX2);

        app.redraw();
        return; 
    }

    // =========================================================================
    // STANDARD PROCESSES GENERATION (X1, X3-X10 & P1-P10) - NO DASHED LINE
    // =========================================================================
    var hasUnderlyBase = (selectedType === 'X');
    var totalScreens = hasUnderlyBase ? (selectedVal + 1) : selectedVal;
    var missingSwatches = [];
    var matchedSwatchesList = [];
    var extraBaseSwatches = [];

    var colorScreensCount = hasUnderlyBase ? (totalScreens - 1) : totalScreens;

    for (var c = 0; c < colorScreensCount; c++) {
        var screenNumC = c + 1;
        var colorSw = findSwatchForScreen(doc, screenNumC, false);

        if (!colorSw) {
            var valC = screenNumC * 10;
            var prefixStrC = (valC < 100) ? "0" + valC : "" + valC;
            missingSwatches.push("SCREEN " + screenNumC + " -> Missing swatch starting with '" + prefixStrC + "-I-'");
        } else {
            matchedSwatchesList.push(colorSw);
        }
    }

    if (missingSwatches.length > 0) {
        showCustomErrorDialog("Missing Color Swatches", missingSwatches, selectedType + selectedVal);
        return;
    }

    if (hasUnderlyBase) {
        var underlyScreenNum = totalScreens;
        var expectedUnderlyVal = underlyScreenNum * 10;
        var expectedUnderlyPrefix = (expectedUnderlyVal < 100 ? "0" + expectedUnderlyVal : "" + expectedUnderlyVal) + "-";
        var expectedBaseName = expectedUnderlyPrefix + "Underlay Base";

        var baseSwatches = findUnderlyBaseSwatches(doc, underlyScreenNum);

        if (baseSwatches.length === 0) {
            var createdBase = createUnderlayBaseSwatch(doc, expectedBaseName);
            matchedSwatchesList.push(createdBase);
        } else {
            var primaryBase = baseSwatches[0];

            if (primaryBase.name.indexOf(expectedUnderlyPrefix) !== 0 || /UNDERLA?Y\s*BASE/i.test(primaryBase.name) === false) {
                var shouldChange = askToRenameSwatch(primaryBase.name, expectedBaseName, underlyScreenNum, selectedVal);
                if (shouldChange) {
                    renameSwatchSafely(primaryBase, expectedBaseName);
                }
            }

            matchedSwatchesList.push(primaryBase);

            if (baseSwatches.length > 1) {
                extraBaseSwatches = baseSwatches.slice(1);
            }
        }
    }

    var targetLayer;
    try {
        targetLayer = doc.layers.getByName("INFO");
    } catch (e) {
        targetLayer = doc.layers.add();
        targetLayer.name = "INFO";
    }
    targetLayer.locked = false;
    targetLayer.visible = true;

    var abIndex = doc.artboards.getActiveArtboardIndex();
    var abBounds = doc.artboards[abIndex].artboardRect;

    var startX = abBounds[0] + (9.5 * 72);
    var startY = abBounds[1] - (1.5 * 72);

    var fontSize = 18;          
    var fontLeading = 17.2128;  
    var rowStep = 17.2128;      

    for (var k = 0; k < totalScreens; k++) {
        var screenNum = k + 1;
        var currentY = startY - (k * rowStep);
        var isUnderlyBase = hasUnderlyBase && (k === totalScreens - 1);

        var matchedSwatch = matchedSwatchesList[k];
        var screenColor = matchedSwatch ? matchedSwatch.color : null;

        var textGroup = targetLayer.groupItems.add();

        if (isUnderlyBase) {
            var baseFrame = textGroup.textFrames.add();
            var baseLabel = matchedSwatch ? getUnderlayBaseLabel(matchedSwatch.name) : "UNDERLAY BASE";

            baseFrame.contents = ("SCREEN " + screenNum + ". " + baseLabel).toUpperCase();
            baseFrame.note = "";
            formatText(baseFrame, screenColor, targetFont, fontSize, fontLeading);

            baseFrame.left = startX;
            baseFrame.top = currentY;

            var baseBadgeCopy = null;
            if (printBaseMeshEnabled && availableBadges.length > 0) {
                var baseMesh = 110; 
                var baseBadgeIdx = indexOfNum(KNOWN_ORDER, baseMesh);
                if (baseBadgeIdx !== -1 && baseBadgeIdx < availableBadges.length) {
                    var srcBaseBadge = availableBadges[baseBadgeIdx];
                    baseBadgeCopy = srcBaseBadge.duplicate(targetLayer, ElementPlacement.PLACEATEND);

                    if (screenColor) recolorBadge(baseBadgeCopy, screenColor);

                    var baseB = getItemBounds(baseFrame);
                    baseBadgeCopy.left = baseB.right + 6;
                    baseBadgeCopy.top = (currentY - 9) + (baseBadgeCopy.height / 2);
                }
            }

        } else {
            var rightTextContent = "";
            if (matchedSwatch) {
                rightTextContent = parseSwatchText(matchedSwatch.name).toUpperCase();
            }

            var leftFrame = textGroup.textFrames.add();
            leftFrame.contents = ("SCREEN " + screenNum + ". ").toUpperCase();
            leftFrame.note = "";
            formatText(leftFrame, screenColor, targetFont, fontSize, fontLeading);

            leftFrame.left = startX;
            leftFrame.top = currentY;

            var rightFrame = textGroup.textFrames.add();
            rightFrame.contents = rightTextContent.toUpperCase();
            formatText(rightFrame, screenColor, targetFont, fontSize, fontLeading);

            var leftWidth = 108; 
            try {
                var leftB = getItemBounds(leftFrame);
                leftWidth = (leftB.right - leftB.left);
                if (isNaN(leftWidth) || leftWidth <= 0) leftWidth = 108;
            } catch (err) {}

            rightFrame.left = startX + leftWidth;
            rightFrame.top = currentY;
            rightFrame.note = "DELETE FOR DTS";

            var targetMesh = selectedMesh;
            if (matchedSwatch && is800SeriesPMS(matchedSwatch.name)) {
                targetMesh = 60;
            }

            var badgeCopy = null;
            if (targetMesh !== null && availableBadges.length > 0) {
                var badgeIdx = indexOfNum(KNOWN_ORDER, targetMesh);
                if (badgeIdx !== -1 && badgeIdx < availableBadges.length) {
                    var srcBadge = availableBadges[badgeIdx];
                    badgeCopy = srcBadge.duplicate(targetLayer, ElementPlacement.PLACEATEND);
                    
                    if (screenColor) recolorBadge(badgeCopy, screenColor);

                    var rightB = getItemBounds(rightFrame);
                    badgeCopy.left = rightB.right + 6;
                    badgeCopy.top = (currentY - 9) + (badgeCopy.height / 2);
                }
            }
        }
    }

    // --- EXTRA BASE SWATCHES (FOR STANDARD MULTI-BASE PROCESSES IF ANY) ---
    if (hasUnderlyBase && extraBaseSwatches.length > 0) {
        var baseScreenNum = totalScreens;
        var lastY = startY - ((totalScreens - 1) * rowStep);
        var lineY = lastY - (rowStep * 0.7);

        var sepLineStd = targetLayer.pathItems.add();
        sepLineStd.setEntirePath([[startX, lineY], [startX + 350, lineY]]);
        sepLineStd.filled = false;
        sepLineStd.stroked = true;

        var greyColor = new RGBColor();
        greyColor.red = 150;
        greyColor.green = 150;
        greyColor.blue = 150;
        sepLineStd.strokeColor = greyColor;
        sepLineStd.strokeWidth = 0.75;
        sepLineStd.dashArray = [2, 2];

        var extraRowY = lineY - (rowStep * 0.6);
        var currentX = startX;

        for (var b = 0; b < extraBaseSwatches.length; b++) {
            var extraSw = extraBaseSwatches[b];
            var extraLabel = getUnderlayBaseLabel(extraSw.name);

            var exGroup = targetLayer.groupItems.add();
            var exFrame = exGroup.textFrames.add();
            exFrame.contents = ("SCREEN " + baseScreenNum + ". " + extraLabel).toUpperCase();
            exFrame.note = "";
            formatText(exFrame, extraSw.color, targetFont, fontSize, fontLeading);

            exFrame.left = currentX;
            exFrame.top = extraRowY;

            var frameWidth = 160;
            try {
                var exB = getItemBounds(exFrame);
                frameWidth = (exB.right - exB.left);
                if (isNaN(frameWidth) || frameWidth <= 0) frameWidth = 160;
            } catch (err) {}

            currentX += frameWidth + 25; 
        }
    }

    app.redraw();

    // =========================================================================
    // RENDER HELPERS
    // =========================================================================

    function renderX2ScreenRow(screenNum, matchedSwatch, startX, currentY, targetLayer, targetFont, fontSize, fontLeading, selectedMesh, availableBadges) {
        var screenColor = matchedSwatch ? matchedSwatch.color : null;
        var textGroup = targetLayer.groupItems.add();

        var leftFrame = textGroup.textFrames.add();
        leftFrame.contents = ("SCREEN " + screenNum + ". ").toUpperCase();
        leftFrame.note = "";
        formatText(leftFrame, screenColor, targetFont, fontSize, fontLeading);
        leftFrame.left = startX;
        leftFrame.top = currentY;

        var rightTextContent = parseSwatchText(matchedSwatch.name).toUpperCase();
        var rightFrame = textGroup.textFrames.add();
        rightFrame.contents = rightTextContent;
        formatText(rightFrame, screenColor, targetFont, fontSize, fontLeading);

        var leftWidth = 108; 
        try {
            var leftB = getItemBounds(leftFrame);
            leftWidth = (leftB.right - leftB.left);
        } catch (err) {}

        rightFrame.left = startX + leftWidth;
        rightFrame.top = currentY;
        rightFrame.note = "DELETE FOR DTS";

        var targetMesh = selectedMesh;
        if (matchedSwatch && is800SeriesPMS(matchedSwatch.name)) targetMesh = 60;

        var badgeCopy = null;
        if (targetMesh !== null && availableBadges.length > 0) {
            var badgeIdx = indexOfNum(KNOWN_ORDER, targetMesh);
            if (badgeIdx !== -1 && badgeIdx < availableBadges.length) {
                var srcBadge = availableBadges[badgeIdx];
                badgeCopy = srcBadge.duplicate(targetLayer, ElementPlacement.PLACEATEND);
                if (screenColor) recolorBadge(badgeCopy, screenColor);

                var rightB = getItemBounds(rightFrame);
                badgeCopy.left = rightB.right + 6;
                badgeCopy.top = (currentY - 9) + (badgeCopy.height / 2);
            }
        }
    }

    function renderX2BaseText(parentLayer, labelText, swatchObj, posX, posY, fontObj, fontSize, fontLeading) {
        var group = parentLayer.groupItems.add();
        var frame = group.textFrames.add();
        frame.contents = labelText.toUpperCase();
        frame.note = "DELETE FOR DTS";
        
        var swColor = swatchObj ? swatchObj.color : null;
        formatText(frame, swColor, fontObj, fontSize, fontLeading);

        frame.left = posX;
        frame.top = posY;

        return frame;
    }

    function getOrCreateSpotSwatch(docRef, swatchName, cmykValues) {
        try {
            return docRef.swatches.getByName(swatchName);
        } catch (e) {
            var spot = docRef.spots.add();
            spot.name = swatchName;
            spot.colorType = ColorModel.SPOT;

            var cmykColor = new CMYKColor();
            cmykColor.cyan = cmykValues[0];
            cmykColor.magenta = cmykValues[1];
            cmykColor.yellow = cmykValues[2];
            cmykColor.black = cmykValues[3];

            spot.color = cmykColor;
            return docRef.swatches.getByName(swatchName);
        }
    }

    function getItemBounds(item) {
        try {
            var bounds = item.visibleBounds;
            return {
                left: bounds[0],
                top: bounds[1],
                right: bounds[2],
                bottom: bounds[3]
            };
        } catch(e) {
            return {
                left: item.left,
                top: item.top,
                right: item.left + item.width,
                bottom: item.top - item.height
            };
        }
    }

    function is800SeriesPMS(swatchName) {
        if (!swatchName) return false;
        var cleanName = swatchName.replace(/^[0-9]{3}[-_I\s]*/i, "");
        return /\b8\d{2,3}\b/.test(cleanName);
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

    function askToRenameSwatch(oldName, newName, screenNum, processVal) {
        var dlg = new Window("dialog", "Underlay Base Swatch Confirmation");
        dlg.orientation = "column";
        dlg.alignChildren = ["fill", "top"];
        dlg.spacing = 16;
        dlg.margins = 20;
        dlg.preferredSize.width = 360;

        var titleBox = dlg.add("statictext", undefined, "UNDERLAY BASE SWATCH MISMATCH");
        setSafeScriptUIFont(titleBox, "dialog", "BOLD", 13);
        titleBox.alignment = ["center", "top"];

        var subText = dlg.add("statictext", undefined, "Process Selected: X" + processVal + " (SCREEN " + screenNum + ". is Underlay Base)");
        setSafeScriptUIFont(subText, "dialog", "REGULAR", 11);
        subText.alignment = ["center", "top"];

        var card = dlg.add("panel", undefined, " Swatch Details ");
        card.orientation = "column";
        card.alignChildren = ["fill", "top"];
        card.margins = [16, 18, 16, 16];
        card.spacing = 10;

        var row1 = card.add("group");
        row1.orientation = "row";
        row1.alignChildren = ["left", "center"];
        var lbl1 = row1.add("statictext", undefined, "Current Swatch Name:");
        lbl1.preferredSize.width = 150;
        setSafeScriptUIFont(lbl1, "dialog", "BOLD", 11);
        var val1 = row1.add("statictext", undefined, "\"" + oldName + "\"");
        setSafeScriptUIFont(val1, "dialog", "REGULAR", 11);

        var row2 = card.add("group");
        row2.orientation = "row";
        row2.alignChildren = ["left", "center"];
        var lbl2 = row2.add("statictext", undefined, "Proposed Swatch Name:");
        lbl2.preferredSize.width = 150;
        setSafeScriptUIFont(lbl2, "dialog", "BOLD", 11);
        var val2 = row2.add("statictext", undefined, "\"" + newName + "\"");
        setSafeScriptUIFont(val2, "dialog", "BOLD", 11);

        var prompt = dlg.add("statictext", undefined, "Would you like to change the swatch name to match SCREEN " + screenNum + ".?", { multiline: true });
        prompt.alignment = ["center", "top"];
        prompt.preferredSize.width = 320;

        var btnGroup = dlg.add("group");
        btnGroup.orientation = "row";
        btnGroup.spacing = 15;
        btnGroup.alignment = ["center", "top"];

        var changeBtn = btnGroup.add("button", undefined, "Change Name");
        changeBtn.size = [150, 36];
        setSafeScriptUIFont(changeBtn, "dialog", "REGULAR", 11);

        var keepBtn = btnGroup.add("button", undefined, "Keep Original");
        keepBtn.size = [150, 36];
        setSafeScriptUIFont(keepBtn, "dialog", "REGULAR", 11);

        var userChoice = false;

        changeBtn.onClick = function() {
            userChoice = true;
            dlg.close();
        };

        keepBtn.onClick = function() {
            userChoice = false;
            dlg.close();
        };

        dlg.show();
        return userChoice;
    }

    function showCustomErrorDialog(titleStr, itemsList, processTag) {
        var dlg = new Window("dialog", titleStr);
        dlg.orientation = "column";
        dlg.alignChildren = ["fill", "top"];
        dlg.spacing = 16;
        dlg.margins = 20;
        dlg.preferredSize.width = 380;

        var header = dlg.add("statictext", undefined, "SWATCH ERROR NOTIFICATION");
        setSafeScriptUIFont(header, "dialog", "BOLD", 13);
        header.alignment = ["center", "top"];

        var card = dlg.add("panel", undefined, " Missing Swatches (" + processTag + ") ");
        card.orientation = "column";
        card.alignChildren = ["left", "top"];
        card.margins = [16, 18, 16, 14];
        card.spacing = 6;

        for (var i = 0; i < itemsList.length; i++) {
            var item = card.add("statictext", undefined, "\u2022  " + itemsList[i]);
            setSafeScriptUIFont(item, "dialog", "REGULAR", 11);
        }

        var footerNote = card.add("statictext", undefined, "Please verify color swatches start with expected prefix");
        footerNote.alignment = ["left", "top"];
        setSafeScriptUIFont(footerNote, "dialog", "ITALIC", 10);

        var okBtn = dlg.add("button", undefined, "OK");
        okBtn.size = [120, 34];
        okBtn.alignment = ["center", "top"];

        okBtn.onClick = function() { dlg.close(); };
        dlg.show();
    }

    function renameSwatchSafely(swatchObj, newName) {
        try {
            if (swatchObj.color && swatchObj.color.typename === "SpotColor") {
                swatchObj.color.spot.name = newName;
            } else {
                swatchObj.name = newName;
            }
        } catch (e) {
            try { swatchObj.name = newName; } catch (err) {}
        }
    }

    function createUnderlayBaseSwatch(document, swatchName) {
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

    function findUnderlyBaseSwatches(document, screenNum) {
        var val = screenNum * 10;
        var numPrefix = (val < 100) ? "0" + val : "" + val;
        var foundBases = [];

        for (var s = 0; s < document.swatches.length; s++) {
            var sw = document.swatches[s];
            var swNameUpper = sw.name.toUpperCase();
            
            var hasPrefix = (swNameUpper.indexOf(numPrefix + "-") === 0);
            var isBase = (swNameUpper.indexOf("UNDERLAY BASE") !== -1 || 
                          swNameUpper.indexOf("UNDERLY BASE") !== -1 || 
                          swNameUpper.indexOf("UNDERY BASE") !== -1);

            if (hasPrefix && isBase) {
                foundBases.push(sw);
            }
        }

        if (foundBases.length === 0) {
            for (var j = 0; j < document.swatches.length; j++) {
                var sw2 = document.swatches[j];
                var nameUpper = sw2.name.toUpperCase();
                if (nameUpper.indexOf("UNDERLAY BASE") !== -1 || 
                    nameUpper.indexOf("UNDERLY BASE") !== -1 || 
                    nameUpper.indexOf("UNDERY BASE") !== -1) {
                    foundBases.push(sw2);
                }
            }
        }

        return foundBases;
    }

    function findSwatchForScreen(document, screenNum, isUnderlyBase) {
        if (isUnderlyBase) {
            var bases = findUnderlyBaseSwatches(document, screenNum);
            return (bases.length > 0) ? bases[0] : null;
        }

        var val = screenNum * 10;
        var numPrefix = (val < 100) ? "0" + val : "" + val;

        for (var s = 0; s < document.swatches.length; s++) {
            var sw = document.swatches[s];
            var swNameUpper = sw.name.toUpperCase();
            
            if (swNameUpper.indexOf(numPrefix + "-I-") === 0) {
                return sw;
            }
        }
        return null;
    }

    function getUnderlayBaseLabel(swatchName) {
        var upper = swatchName.toUpperCase();
        if (/UNDERLA?Y\s*BASE/i.test(upper)) {
            return "UNDERLAY BASE";
        }
        return parseSwatchText(swatchName);
    }

    function parseSwatchText(swatchName) {
        var text = swatchName;
        text = text.replace(/^[0-9]{3}[-_I\s]*/i, "");
        text = text.replace(/\s*\([^)]*\)/g, "");
        text = text.replace(/\s+[C|U]$/i, "");
        text = text.replace(/^\s+|\s+$/g, '');

        if (text.indexOf("-") !== -1) {
            var parts = text.split("-");
            if (parts.length >= 2) {
                var initial = parts[0].replace(/^\s+|\s+$/g, '').toUpperCase();
                var colorName = parts.slice(1).join("-").replace(/^\s+|\s+$/g, '').toUpperCase();
                return (colorName + " - " + initial).toUpperCase();
            }
        }

        return text.toUpperCase();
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