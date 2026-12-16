// Generated from game-native-intro-profile.cts by TypeScript 6.0.2; source-lf-sha256=5aefad5ac5cc11deeaacd2a385dbd87f3f767309ad44bef52e3ea7de56fa9cd4
"use strict";
// Ordered selection from the same reviewed DoL build. Never include extra
// functions by default. Explicit rows below differ even when a name matches.
// The complete serialized object is a persisted navigation contract.
const base = require('./game-native-profile.json');
const rows = new Map(base.functions.map(row => [row.name, row]));
function shared(name) {
    const row = rows.get(name);
    if (!row)
        throw Error('Missing reviewed native function: ' + name);
    return row;
}
module.exports = {
    "id": "dol051213-native-intro-v1",
    "terminalReviewed": true,
    "flags": {
        "autosaveDisabled": true,
        "ironmanmode": false,
        "engineAutosave": [
            "autosave"
        ],
        "updateStoryElements": true,
        "specialPassages": [
            {
                "name": "PassageReady",
                "exists": false
            },
            {
                "name": "PassageDone",
                "exists": false
            },
            {
                "name": "StoryDisplayTitle",
                "exists": false
            },
            {
                "name": "StoryBanner",
                "exists": false
            },
            {
                "name": "StorySubtitle",
                "exists": false
            },
            {
                "name": "StoryAuthor",
                "exists": false
            },
            {
                "name": "StoryMenu",
                "exists": false
            }
        ],
        "phaseShape": [
            {
                "name": "passageinit",
                "count": 3
            },
            {
                "name": "passagestart",
                "count": 3
            },
            {
                "name": "passagerender",
                "count": 3
            },
            {
                "name": "passagedisplay",
                "count": 2
            },
            {
                "name": "passageend",
                "count": 9
            },
            {
                "name": "passageoverride",
                "count": 0
            },
            {
                "name": "historyupdate",
                "count": 1
            },
            {
                "name": "window.historyupdate",
                "count": 0
            }
        ],
        "tableShape": [
            "ConflictChecker",
            "ImageLoaderHook",
            "ImageLoaderHookCore",
            "ModLoader DoL ImageLoaderHook",
            "ModSubUiAngularJs",
            "BeautySelectorAddon",
            "ImageLoaderHook2BeautySelectorAddon",
            "TweeReplacerLinker",
            "TweeReplacer",
            "I18nTweeReplacer",
            "ReplacePatcher",
            "TweePrefixPostfixAddon",
            "Diff3WayMerge",
            "DoLTimeWrapperAddon",
            "ModdedClothesAddon",
            "ModdedHairAddon",
            "ModdedFeatsAddon",
            "ModuleCssReplacer"
        ],
        "sc2Count": 7,
        "addonInitialized": [
            {
                "name": "ModdedClothesAddon",
                "isInit": true
            },
            {
                "name": "ModdedHairAddon",
                "isInit": true
            },
            {
                "name": "ModdedFeatsAddon",
                "isInit": true
            }
        ],
        "wearOutfit": "none",
        "possessed": false,
        "passout": false,
        "combat": false,
        "replayScene": false
    },
    "functions": [
        shared("jq.trigger"),
        shared("footer.processText"),
        shared("header.processText"),
        shared("config.onProcess"),
        shared("config.navigation"),
        shared("engine.isIdle"),
        shared("uibar.update"),
        { "name": "macro.maplebirchHeader", "mode": "identity", "meta": null, "functionName": null, "sha256": null },
        { "name": "macro.maplebirchFooter", "mode": "identity", "meta": null, "functionName": null, "sha256": null },
        { "name": "macro.CE_CheatExtendedVersion", "mode": "identity", "meta": null, "functionName": null, "sha256": null },
        { "name": "macro.CEstatebox", "mode": "identity", "meta": null, "functionName": null, "sha256": null },
        { "name": "macro.CE_sideBarIcon", "mode": "identity", "meta": null, "functionName": null, "sha256": null },
        { "name": "macro.CE_originalCheatButton", "mode": "identity", "meta": null, "functionName": null, "sha256": null },
        shared("macro.cleanupOnWardrobeExit"),
        { "name": "macro.pass", "mode": "identity", "meta": null, "functionName": "handler", "sha256": "0e6b57e36bf08b7fd71bb186f4ffa13a3b1c06bd0202e0137d6733fa1e06244e" },
        shared("event.passageinit.0"),
        shared("event.passageinit.1"),
        shared("event.passageinit.2"),
        shared("event.passagestart.0"),
        shared("event.passagestart.1"),
        shared("event.passagestart.2"),
        shared("event.passagerender.0"),
        shared("event.passagerender.1"),
        { "name": "event.passagerender.2", "mode": "event", "meta": { "phase": "passagerender", "namespace": "", "selector": null }, "functionName": "", "sha256": "840ecbdc94ee326e9e28c7a00c1932e3b2a76cce3e980a67577de852b803cbaf" },
        shared("event.passagedisplay.0"),
        shared("event.passagedisplay.1"),
        shared("event.passageend.0"),
        shared("event.passageend.1"),
        shared("event.passageend.2"),
        shared("event.passageend.3"),
        shared("event.passageend.4"),
        shared("event.passageend.5"),
        shared("event.passageend.6"),
        { "name": "event.passageend.7", "mode": "event", "meta": { "phase": "passageend", "namespace": "", "selector": null }, "functionName": "updateCaptionTooltip", "sha256": "b931f362bfb3518abf369fc4c5f04564537c2ec70e6383b92efcf1cdfb630fb9" },
        { "name": "event.passageend.8", "mode": "event", "meta": { "phase": "passageend", "namespace": "", "selector": null }, "functionName": "setBindings", "sha256": "9eb733e4b6c61cb1257834b1a2bff59b4adfa337dfd22a48ae695046ab26fc54" },
        shared("event.historyupdate.0"),
        shared("sc2.0.whenSC2PassageInit"),
        shared("sc2.0.whenSC2PassageStart"),
        shared("sc2.0.whenSC2PassageRender"),
        shared("sc2.0.whenSC2PassageDisplay"),
        shared("sc2.0.whenSC2PassageEnd"),
        shared("sc2.1.whenSC2PassageInit"),
        shared("sc2.1.whenSC2PassageStart"),
        shared("sc2.1.whenSC2PassageRender"),
        shared("sc2.1.whenSC2PassageDisplay"),
        shared("sc2.1.whenSC2PassageEnd"),
        shared("sc2.2.whenSC2PassageInit"),
        shared("sc2.2.whenSC2PassageStart"),
        shared("sc2.2.whenSC2PassageRender"),
        shared("sc2.2.whenSC2PassageDisplay"),
        shared("sc2.2.whenSC2PassageEnd"),
        shared("sc2.3.whenSC2PassageInit"),
        shared("sc2.3.whenSC2PassageStart"),
        shared("sc2.3.whenSC2PassageRender"),
        shared("sc2.3.whenSC2PassageDisplay"),
        shared("sc2.3.whenSC2PassageEnd"),
        shared("sc2.4.whenSC2PassageInit"),
        shared("sc2.4.whenSC2PassageStart"),
        shared("sc2.4.whenSC2PassageRender"),
        shared("sc2.4.whenSC2PassageDisplay"),
        shared("sc2.4.whenSC2PassageEnd"),
        shared("sc2.5.whenSC2PassageInit"),
        shared("sc2.5.whenSC2PassageStart"),
        shared("sc2.5.whenSC2PassageRender"),
        shared("sc2.5.whenSC2PassageDisplay"),
        shared("sc2.5.whenSC2PassageEnd"),
        shared("sc2.6.whenSC2PassageInit"),
        shared("sc2.6.whenSC2PassageStart"),
        shared("sc2.6.whenSC2PassageRender"),
        shared("sc2.6.whenSC2PassageDisplay"),
        shared("sc2.6.whenSC2PassageEnd"),
        shared("addon.0.whenSC2PassageInit"),
        shared("addon.0.whenSC2PassageStart"),
        shared("addon.0.whenSC2PassageRender"),
        shared("addon.0.whenSC2PassageDisplay"),
        shared("addon.0.whenSC2PassageEnd"),
        shared("addon.1.whenSC2PassageInit"),
        shared("addon.1.whenSC2PassageStart"),
        shared("addon.1.whenSC2PassageRender"),
        shared("addon.1.whenSC2PassageDisplay"),
        shared("addon.1.whenSC2PassageEnd"),
        shared("addon.2.whenSC2PassageInit"),
        shared("addon.2.whenSC2PassageStart"),
        shared("addon.2.whenSC2PassageRender"),
        shared("addon.2.whenSC2PassageDisplay"),
        shared("addon.2.whenSC2PassageEnd"),
        shared("addon.3.whenSC2PassageInit"),
        shared("addon.3.whenSC2PassageStart"),
        shared("addon.3.whenSC2PassageRender"),
        shared("addon.3.whenSC2PassageDisplay"),
        shared("addon.3.whenSC2PassageEnd"),
        shared("addon.4.whenSC2PassageInit"),
        shared("addon.4.whenSC2PassageStart"),
        shared("addon.4.whenSC2PassageRender"),
        shared("addon.4.whenSC2PassageDisplay"),
        shared("addon.4.whenSC2PassageEnd"),
        shared("addon.5.whenSC2PassageInit"),
        shared("addon.5.whenSC2PassageStart"),
        shared("addon.5.whenSC2PassageRender"),
        shared("addon.5.whenSC2PassageDisplay"),
        shared("addon.5.whenSC2PassageEnd"),
        shared("addon.6.whenSC2PassageInit"),
        shared("addon.6.whenSC2PassageStart"),
        shared("addon.6.whenSC2PassageRender"),
        shared("addon.6.whenSC2PassageDisplay"),
        shared("addon.6.whenSC2PassageEnd"),
        shared("addon.7.whenSC2PassageInit"),
        shared("addon.7.whenSC2PassageStart"),
        shared("addon.7.whenSC2PassageRender"),
        shared("addon.7.whenSC2PassageDisplay"),
        shared("addon.7.whenSC2PassageEnd"),
        shared("addon.8.whenSC2PassageInit"),
        shared("addon.8.whenSC2PassageStart"),
        shared("addon.8.whenSC2PassageRender"),
        shared("addon.8.whenSC2PassageDisplay"),
        shared("addon.8.whenSC2PassageEnd"),
        shared("addon.9.whenSC2PassageInit"),
        shared("addon.9.whenSC2PassageStart"),
        shared("addon.9.whenSC2PassageRender"),
        shared("addon.9.whenSC2PassageDisplay"),
        shared("addon.9.whenSC2PassageEnd"),
        shared("addon.10.whenSC2PassageInit"),
        shared("addon.10.whenSC2PassageStart"),
        shared("addon.10.whenSC2PassageRender"),
        shared("addon.10.whenSC2PassageDisplay"),
        shared("addon.10.whenSC2PassageEnd"),
        shared("addon.11.whenSC2PassageInit"),
        shared("addon.11.whenSC2PassageStart"),
        shared("addon.11.whenSC2PassageRender"),
        shared("addon.11.whenSC2PassageDisplay"),
        shared("addon.11.whenSC2PassageEnd"),
        shared("addon.12.whenSC2PassageInit"),
        shared("addon.12.whenSC2PassageStart"),
        shared("addon.12.whenSC2PassageRender"),
        shared("addon.12.whenSC2PassageDisplay"),
        shared("addon.12.whenSC2PassageEnd"),
        shared("addon.13.whenSC2PassageInit"),
        shared("addon.13.whenSC2PassageStart"),
        shared("addon.13.whenSC2PassageRender"),
        shared("addon.13.whenSC2PassageDisplay"),
        shared("addon.13.whenSC2PassageEnd"),
        shared("addon.14.whenSC2PassageInit"),
        shared("addon.14.whenSC2PassageStart"),
        shared("addon.14.whenSC2PassageRender"),
        shared("addon.14.whenSC2PassageDisplay"),
        shared("addon.14.whenSC2PassageEnd"),
        shared("addon.14.init"),
        shared("addon.15.whenSC2PassageInit"),
        shared("addon.15.whenSC2PassageStart"),
        shared("addon.15.whenSC2PassageRender"),
        shared("addon.15.whenSC2PassageDisplay"),
        shared("addon.15.whenSC2PassageEnd"),
        shared("addon.15.init"),
        shared("addon.16.whenSC2PassageInit"),
        shared("addon.16.whenSC2PassageStart"),
        shared("addon.16.whenSC2PassageRender"),
        shared("addon.16.whenSC2PassageDisplay"),
        shared("addon.16.whenSC2PassageEnd"),
        shared("addon.16.init"),
        shared("addon.17.whenSC2PassageInit"),
        shared("addon.17.whenSC2PassageStart"),
        shared("addon.17.whenSC2PassageRender"),
        shared("addon.17.whenSC2PassageDisplay"),
        shared("addon.17.whenSC2PassageEnd"),
        shared("addon.trigger")
    ],
    "texts": [
        {
            "name": "PassageHeader",
            "sha256": "7d83123d94875934a910e4439a9e891b969d04e4b812c4d9f28eb8771a498f10"
        },
        {
            "name": "PassageFooter",
            "sha256": "3b71277c51b6572c57e9b621901301d76e7c319222a4f1b48704a6a58f98f173"
        },
        {
            "name": "Bedroom",
            "sha256": "e8e33a839c2ff0d1786645843b9731a7a85da4a26e5f420fe09c9cb47ac705fc"
        },
        {
            "name": "StoryCaption",
            "sha256": "9a0f7db92f22c7e9044f0ecde9686e887e22b1767a996755d16c0c919db96573"
        }
    ],
    "receiving": {
        "passage": "Orphanage Intro",
        "sha256": "0eb51e2964110dc318fdbf444a09fc0244dab4aa2b0c4643e15c32c7d7c7aaa8",
        "tags": "[]"
    },
    "widgets": {
        "rentmod": "17e3057e6a8a4bb3f1760de599d61073c82f15935583b57f8688194ba80d0562",
        "npc": "64287c6a655299f9be367d887d18af1103d9eaa07133defa681e81dd8c999569",
        "person1": "0393a9d8959d53fa1ec9bfbb746e9d44590af3ffdcff638aa86d5b001be743b3",
        "endevent": "d4f1399360561f9a348b7707c6e41a6d53b708179a1d6aa7338869ecc392d845",
        "attitudes": "9f262cb60fcf3df09561b6b51144326cf0b8c3b5e4b159980900802d22a593ea"
    },
    "effectsSha256": "785faacd8076a0b9ddd93383324d8af1355e5a672b56b83e5b88ae500f36bda3",
    "handlerSha256": {
        "effects": "c290f6206a5a265f4ad5257834aa2525f4f0dc86b8a63c8dc1cfbcf0a276f8d1",
        "rentmod": "f4f6b6b947f76c84ea6f28f8f09a39e150ba3c4f25ec43dada16151d30f54c40",
        "npc": "f4f6b6b947f76c84ea6f28f8f09a39e150ba3c4f25ec43dada16151d30f54c40",
        "person1": "f4f6b6b947f76c84ea6f28f8f09a39e150ba3c4f25ec43dada16151d30f54c40",
        "endevent": "f4f6b6b947f76c84ea6f28f8f09a39e150ba3c4f25ec43dada16151d30f54c40",
        "attitudes": "f4f6b6b947f76c84ea6f28f8f09a39e150ba3c4f25ec43dada16151d30f54c40"
    }
};
