#target illustrator

function updateInfoBoxDimensionsSimpleAlert() {
    if (app.documents.length === 0) return;

    var doc = app.activeDocument;
    
    // 1. Locate the INFO layer
    var infoLayer = null;
    for (var l = 0; l < doc.layers.length; l++) {
        if (doc.layers[l].name.toUpperCase() === "INFO") {
            infoLayer = doc.layers[l];
            break;
        }
    }

    if (!infoLayer) {
        alert("INFO layer not found!");
        return;
    }

    // 2. Safely check for active selection or find guideline box
    var guideBox = null;
    var currentSelection = doc.selection || app.selection;

    if (currentSelection && currentSelection.length > 0) {
        for (var s = 0; s < currentSelection.length; s++) {
            if (currentSelection[s].layer === infoLayer && currentSelection[s].typename !== "TextFrame") {
                guideBox = currentSelection[s];
                break;
            }
        }
    }

    if (!guideBox) {
        for (var i = 0; i < infoLayer.pageItems.length; i++) {
            var item = infoLayer.pageItems[i];
            if (item.typename === "TextFrame" || item.hidden) continue;

            if (item.typename === "PathItem" || item.typename === "CompoundPathItem") {
                var bounds = item.geometricBounds;
                var w = Math.abs(bounds[2] - bounds[0]);
                var h = Math.abs(bounds[1] - bounds[3]);

                if (w > 72 && h > 72) {
                    guideBox = item;
                    break;
                }
            }
        }
    }

    if (!guideBox) {
        alert("Guideline box not found!");
        return;
    }

    // 3. Conditional .x5 decimal rule
    function formatDimension(ptVal) {
        var rawInches = ptVal / 72;
        var roundedTwoDec = (Math.round(rawInches * 100) / 100).toFixed(2);
        
        if (roundedTwoDec.charAt(roundedTwoDec.length - 1) === '5') {
            return roundedTwoDec;
        } else {
            return (Math.round(rawInches * 10) / 10).toFixed(1);
        }
    }

    // 4. Calculate Dimensions
    var boxBounds = guideBox.geometricBounds;
    var widthPt = Math.abs(boxBounds[2] - boxBounds[0]);
    var heightPt = Math.abs(boxBounds[1] - boxBounds[3]);

    var dimensionString = formatDimension(heightPt) + '"H x ' + formatDimension(widthPt) + '"W';

    // 5. Replace Text Frame Content
    var replaceCount = 0;
    var regexPattern = /\d+(\.\d+)?["']?\s*H\s*x\s*\d+(\.\d+)?["']?\s*W|X\.X["']?\s*H\s*x\s*X\.X["']?\s*W/gi;

    for (var t = 0; t < doc.textFrames.length; t++) {
        var tf = doc.textFrames[t];
        if (regexPattern.test(tf.contents)) {
            tf.contents = tf.contents.replace(regexPattern, dimensionString);
            replaceCount++;
        }
    }

    // Simple Popup Alert
    if (replaceCount > 0) {
        alert("Updated: " + dimensionString);
    } else {
        alert("No match found!");
    }
}

updateInfoBoxDimensionsSimpleAlert();