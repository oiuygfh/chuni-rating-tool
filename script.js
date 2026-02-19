// =============================
// 0) songs.json を読み込む
// =============================
let SONG_DB = [];

fetch("songs.json")
  .then(res => {
    if (!res.ok) throw new Error("songs.json を読み込めませんでした");
    return res.json();
  })
  .then(data => {
    if (!Array.isArray(data)) throw new Error("songs.json は配列(JSON)にしてね");
    SONG_DB = data;
    initAfterDbLoaded();
  })
  .catch(err => {
    alert(err.message);
    console.error(err);
  });

// =============================
// 1) レート計算
// =============================
function calcBonus(score) {
  if (score < 975000) return null;

  if (score < 990000) {
    const steps = Math.floor((score - 975000) / 250);
    return steps * 0.01;
  }
  if (score < 1000000) {
    const steps = Math.floor((score - 990000) / 250);
    return 0.6 + steps * 0.01;
  }
  if (score < 1005000) {
    const steps = Math.floor((score - 1000000) / 100);
    return 1.0 + steps * 0.01;
  }
  if (score < 1007500) {
    const steps = Math.floor((score - 1005000) / 50);
    return 1.5 + steps * 0.01;
  }
  if (score < 1009000) {
    const steps = Math.floor((score - 1007500) / 100);
    return 2.0 + steps * 0.01;
  }
  return 2.15;
}

function calcRate(levelConst, score) {
  const bonus = calcBonus(score);
  if (bonus === null) return null;
  return levelConst + bonus;
}

// =============================
// 2) ローカル保存
// =============================
const LS_KEY = "chuni_rating_state_v1";
const BEST_N = 30;
const NEW_N = 20;
const TOTAL_N = 50;

function loadState() {
  try { return JSON.parse(localStorage.getItem(LS_KEY)) ?? { charts: [] }; }
  catch { return { charts: [] }; }
}
function saveState(state) {
  localStorage.setItem(LS_KEY, JSON.stringify(state));
}
let state = loadState();

// =============================
// 3) DOMヘルパ
// =============================
const $ = (id) => document.getElementById(id);

function escapeHtml(str) {
  return String(str)
    .replaceAll("&","&amp;")
    .replaceAll("<","&lt;")
    .replaceAll(">","&gt;")
    .replaceAll('"',"&quot;")
    .replaceAll("'","&#039;");
}

function fmtDiff(diff) {
  if (diff === "expert") return "EXP";
  if (diff === "master") return "MAS";
  if (diff === "ultima") return "ULT";
  return diff || "-";
}

function getUUID() {
  return (crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random());
}

function normalize(s){ return String(s || "").toLowerCase(); }

// =============================
// 4) サジェスト
// =============================
let pickedTitle = null;

function renderSuggest(query) {
  // console.log("renderSuggest called");
  const box = $("suggestBox");
  const q = normalize(query).trim();
  if (!q) { box.style.display = "none"; box.innerHTML = ""; return; }

  const hits = SONG_DB
    .filter(s => normalize(s.title).includes(q))
    .slice(0, 20);

  if (!hits.length) { box.style.display = "none"; box.innerHTML = ""; return; }

  box.innerHTML = "";
  for (const s of hits) {
    const div = document.createElement("div");
    div.className = "suggestItem";
    div.textContent = s.title;
    div.addEventListener("click", () => {
      pickedTitle = s.title;
      $("songInput").value = s.title;
      box.style.display = "none";
      box.innerHTML = "";
      $("pickedSongMsg").textContent = `選択中：${s.title}`;
      updateAutoLevel();
    });
    box.appendChild(div);
  }
  box.style.display = "block";
}

// document.addEventListener("click", (e) => {
//   const box = $("suggestBox");
//   const wrap = box.parentElement;
//   if (wrap && !wrap.contains(e.target)) box.style.display = "none";
// });

document.addEventListener("click", (e) => {
  const box = $("suggestBox");
  if (!box) return;
  const wrap = box.closest(".suggestWrap") || box.parentElement;
  if (wrap && !wrap.contains(e.target)) box.style.display = "none";
});

function findSong(title) {
  return SONG_DB.find(s => s.title === title) || null;
}

function updateAutoLevel() {
  const title = pickedTitle;
  const diff = $("diffSelect").value;
  const song = title ? findSong(title) : null;

  let lv = null;
  if (song) lv = song[diff];

  $("autoLevel").value = (lv === null || lv === undefined) ? "（定数なし）" : Number(lv).toFixed(1);
}

// =============================
// 5) 集計（曲数不足でも固定で割る）
// =============================
function getSorted(bucket) {
  return state.charts
    .filter(x => x.bucket === bucket)
    .map(x => ({ ...x, rate: calcRate(Number(x.level), Number(x.score)) }))
    .filter(x => x.rate !== null)
    .sort((a,b) => b.rate - a.rate);
}

function sumTop(list, n) {
  const top = list.slice(0, n);
  return top.reduce((acc, x) => acc + x.rate, 0);
}

function fixedAvgTop(list, n) {
  if (!list.length) return null;
  return sumTop(list, n) / n;
}

function renderBucket(bucket, n, avgId, detailId, countId, listBodyId) {
  const sorted = getSorted(bucket);
  const top = sorted.slice(0, n);
  const avg = fixedAvgTop(sorted, n);

  $(countId).textContent = `${top.length}/${n}`;

  if (avg === null) {
    $(avgId).textContent = "-";
    // $(detailId).textContent = "まだ曲がありません。";
  } else {
    $(avgId).textContent = avg.toFixed(4);
    // $(detailId).textContent = `上位${top.length}曲の合計 ÷ ${n}`;
  }

  const tbody = $(listBodyId);
  tbody.innerHTML = "";
  sorted.forEach((x, idx) => {
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td class="center col-rank">${idx + 1}</td>
      <td class="title">${escapeHtml(x.title || "(無題)")}</td>
      <td class="center col-diff">${fmtDiff(x.diff)}</td>
      <td class="num col-level">${Number(x.level).toFixed(1)}</td>
      <td class="num col-score">${Number(x.score)}</td>
      <td class="num col-rate">${x.rate.toFixed(3)}</td>
    `;
    tr.style.cursor = "pointer";
    tr.title = "クリックで削除";
    tr.addEventListener("click", () => {
      const i = state.charts.findIndex(z => z.id === x.id);
      if (i >= 0) {
        state.charts.splice(i, 1);
        saveState(state);
        renderAll();
      }
    });
    tbody.appendChild(tr);
  });

  return { avg, sum: sumTop(sorted, n), topCount: top.length };
}

function renderOverallAndTarget(best, neu) {
  const bestAvg = best.avg;
  const newAvg = neu.avg;

  const overall = (bestAvg !== null && newAvg !== null) ? (bestAvg + newAvg) / 2 : null;
  // $("overallRating").textContent = (overall === null) ? "-" : overall.toFixed(4);

  const overall50 = ((best.sum + neu.sum) > 0) ? ((best.sum + neu.sum) / TOTAL_N) : null;
  $("overall50").textContent = (overall50 === null) ? "-" : overall50.toFixed(4);

  $("overallInfo").textContent = (bestAvg === null && newAvg === null)
    ? "旧/新ともに未入力"
    : (bestAvg === null || newAvg === null)
      ? "旧 or 新 が不足"
      : "OK";

  const target = Number($("targetOverall").value);
  if (!Number.isFinite(target)) {
    $("needNewAvg").value = "";
    $("needNewMsg").textContent = "";
    return;
  }

  if (bestAvg === null) {
    $("needNewAvg").value = "";
    // $("needNewMsg").textContent = "旧枠平均がまだ出てない（旧枠を追加してね）";
    return;
  }

  const needNew = 2 * target - bestAvg;
  $("needNewAvg").value = needNew.toFixed(4);

  if (newAvg === null) {
    $("needNewMsg").textContent = "新曲枠がまだ無いので必要平均だけ表示中";
  } else {
    const diff = needNew - newAvg;
    $("needNewMsg").textContent = (diff <= 0)
      ? `現在の新曲枠平均(${newAvg.toFixed(4)})で到達済`
      : `必要新曲枠平均 +${diff.toFixed(4)} `;
  }
}

function renderAll() {
  const best = renderBucket("best", BEST_N, "bestAvg", "bestDetail", "bestCountInfo", "bestList");
  const neu  = renderBucket("new",  NEW_N,  "newAvg",  "newDetail",  "newCountInfo",  "newList");
  renderOverallAndTarget(best, neu);
}

// =============================
// 6) イベント登録（DB読み込み後）
// =============================
function initAfterDbLoaded() {
  // 入力イベント
  $("songInput").addEventListener("input", (e) => {
    pickedTitle = null;
    $("pickedSongMsg").textContent = "";
    updateAutoLevel();
    renderSuggest(e.target.value);
  });
  $("diffSelect").addEventListener("change", updateAutoLevel);
  $("targetOverall").addEventListener("input", renderAll);

  $("addFromDbBtn").addEventListener("click", () => {
    const title = pickedTitle;
    const diff = $("diffSelect").value;
    const bucket = $("bucketSelect").value;
    const score = Number($("scoreInput").value);

    if (!title) { alert("曲名候補"); return; }
    if (!Number.isFinite(score) || score <= 0) { alert("スコアを入れてね"); return; }

    const song = findSong(title);
    if (!song) { alert("曲データなし"); return; }

    const level = song[diff];
    if (level === null || level === undefined) { alert("その難易度の定数が未登録"); return; }

    const rate = calcRate(Number(level), Math.floor(score));
    if (rate === null) { alert("975,000未満の計算は未対応です"); return; }

    state.charts.push({
      id: getUUID(),
      title,
      diff,
      bucket,
      level: Number(level),
      score: Math.floor(score),
      source: "db"
    });
    saveState(state);
    $("scoreInput").value = "";
    renderAll();
  });

  $("addManualBtn").addEventListener("click", () => {
    const title = $("manualTitle").value.trim();
    const level = Number($("manualLevel").value);
    const score = Number($("manualScore").value);
    const bucket = $("manualBucket").value;

    if (!Number.isFinite(level) || level <= 0) { alert("定数を入力"); return; }
    if (!Number.isFinite(score) || score <= 0) { alert("スコアを入力"); return; }

    const rate = calcRate(level, Math.floor(score));
    if (rate === null) { alert("975,000未満の計算は未対応です"); return; }

    state.charts.push({
      id: getUUID(),
      title: title || "(無題)",
      diff: "manual",
      bucket,
      level: Number(level),
      score: Math.floor(score),
      source: "manual"
    });
    saveState(state);

    $("manualTitle").value = "";
    $("manualLevel").value = "";
    $("manualScore").value = "";
    renderAll();
  });

  $("clearBtn").addEventListener("click", () => {
    if (!confirm("入力内容を全て消しますか？（ブラウザ保存も消える）")) return;
    state = { charts: [] };
    saveState(state);
    renderAll();
  });

  updateAutoLevel();
  renderAll();
}
