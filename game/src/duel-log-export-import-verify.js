// Developer log tools: export a full duel as JSON; import re-runs the
// duel from its seed and refuses any log whose hash or steps were tampered.
(function (global) {
  "use strict";
  var BA = global.BotArena = global.BotArena || {};

  function exportDuelLogJSON(log) {
    return JSON.stringify(log, null, 2);
  }
  function importAndVerifyDuelLog(jsonText) {
    var log;
    try { log = JSON.parse(jsonText); } catch (e) { return { ok: false, error: "Not valid JSON: " + e.message }; }
    if (!log || log.app !== "botarena-dispatch-duel") return { ok: false, error: "Refused: not a BotArena duel log." };
    if (typeof log.seed !== "string" || !log.botA || !log.botB || !log.hash)
      return { ok: false, error: "Refused: log is missing seed, bots or hash." };
    var recomputed = BA.hashDuelLog(log);
    if (recomputed !== log.hash)
      return { ok: false, error: "Refused: hash mismatch (log " + log.hash + " vs recomputed " + recomputed + "). Tampered log rejected." };
    var rerun = BA.runDuelSeatSwap(log.seed, BA.botById(log.botA), BA.botById(log.botB));
    if (rerun.hash !== log.hash)
      return { ok: false, error: "Refused: re-running seed " + log.seed + " gives hash " + rerun.hash + ", not " + log.hash + "." };
    return { ok: true, log: rerun, message: "Verified: hash " + rerun.hash + " recomputed and duel re-run from seed " + rerun.seed + " — identical." };
  }
  function downloadDuelLog(log) {
    var blob = new Blob([exportDuelLogJSON(log)], { type: "application/json" });
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "botarena-duel-seed-" + log.seed + "-" + log.hash + ".json";
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 500);
  }

  BA.exportDuelLogJSON = exportDuelLogJSON;
  BA.importAndVerifyDuelLog = importAndVerifyDuelLog;
  BA.downloadDuelLog = downloadDuelLog;
})(typeof window !== "undefined" ? window : globalThis);
