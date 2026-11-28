const dialog = document.querySelector("#match-history");
const openButton = document.querySelector("#open-match-history");
const closeButton = document.querySelector("#close-match-history");
const summary = document.querySelector("#match-history-summary");
const totals = document.querySelector("#match-history-totals");
const sides = document.querySelector("#match-history-sides");
const status = document.querySelector("#match-history-status");
const list = document.querySelector("#match-history-list");
const saveError = document.querySelector("#match-history-error");

const databaseName = "gothello.preview56.matchHistory";
const storeName = "matches";
const dateFormat = new Intl.DateTimeFormat("ja-JP", {
  year: "numeric", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit",
});
const percentFormat = new Intl.NumberFormat("ja-JP", {
  style: "percent", maximumFractionDigits: 1,
});
const marks = ["空き", "○", "×"];
let loadGeneration = 0;

function openDatabase() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(databaseName, 1);
    let blocked = false;
    request.onupgradeneeded = () => request.result.createObjectStore(storeName, { keyPath: "id" });
    request.onsuccess = () => {
      if (blocked) request.result.close();
      else resolve(request.result);
    };
    request.onerror = () => reject(request.error);
    request.onblocked = () => {
      blocked = true;
      reject(new Error("対戦履歴へのアクセスがブロックされています。"));
    };
  });
}

async function withStore(mode, operation) {
  const db = await openDatabase();
  try {
    return await new Promise((resolve, reject) => {
      const transaction = db.transaction(storeName, mode);
      const request = operation(transaction.objectStore(storeName));
      transaction.oncomplete = () => resolve(request.result);
      transaction.onabort = () => reject(transaction.error);
    });
  } finally {
    db.close();
  }
}

export async function saveCompletedMatch(identity, match) {
  if (!identity) return;
  const endedAt = Date.now();
  const record = {
    id: identity.id,
    endedAt,
    duration: Math.max(0, endedAt - identity.startedAt),
    human: match.human,
    outcome: match.outcome,
    cells: match.cells,
    winning: match.winning,
    record: match.record,
  };
  try {
    await withStore("readwrite", store => store.put(record));
    showSaveError("");
    if (dialog.open) void refreshHistory();
  } catch {
    showSaveError("対戦履歴に保存できませんでした。");
  }
}

export async function removeCompletedMatch(identity) {
  if (!identity) return;
  try {
    await withStore("readwrite", store => store.delete(identity.id));
    showSaveError("");
    if (dialog.open) void refreshHistory();
  } catch {
    showSaveError("対戦履歴を更新できませんでした。");
  }
}

function showSaveError(message) {
  saveError.textContent = message;
  saveError.hidden = !message;
}

function result(match) {
  if (match.outcome === 3) return "引き分け";
  return match.outcome === match.human ? "勝ち" : "負け";
}

function renderSummary(matches) {
  let draws = 0;
  const played = [0, 0];
  const won = [0, 0];
  for (const match of matches) {
    const side = match.human - 1;
    played[side]++;
    if (match.outcome === 3) draws++;
    else if (match.outcome === match.human) won[side]++;
  }
  const wins = won[0] + won[1];
  const losses = matches.length - wins - draws;
  totals.textContent = `${matches.length}局 · ${wins}勝 ${losses}敗 ${draws}分 · 勝率${percentFormat.format(wins / matches.length)}`;
  sides.textContent = `先手 ${won[0]}勝／${played[0]}局 · 後手 ${won[1]}勝／${played[1]}局`;
}

function formatDuration(duration) {
  const seconds = Math.floor(duration / 1000);
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor(seconds / 60) % 60;
  return (hours ? `${hours}時間` : "") +
    (hours || minutes ? `${minutes}分` : "") + `${seconds % 60}秒`;
}

function renderBoard(match) {
  const board = document.createElement("div");
  board.className = "history-board";
  board.setAttribute("role", "img");
  const rows = [];
  for (let index = 0; index < 25; index++) {
    const cell = document.createElement("span");
    cell.className = "history-cell";
    if (match.winning & (1 << index)) cell.classList.add("winning");
    const mark = match.cells[index];
    if (mark) {
      const stone = document.createElement("span");
      stone.className = mark === 1 ? "stone circle" : "stone cross";
      cell.append(stone);
    }
    board.append(cell);
    if (index % 5 === 0) rows.push([]);
    rows.at(-1).push(marks[mark]);
  }
  const description = rows.map((row, index) => `${index + 1}行目 ${row.join("、")}`);
  board.setAttribute("aria-label", `最終盤面。${description.join("。")}`);
  return board;
}

function renderMatch(match) {
  const row = document.createElement("li");
  const info = document.createElement("div");
  const heading = document.createElement("div");
  heading.className = "history-row-heading";
  const date = document.createElement("time");
  date.dateTime = new Date(match.endedAt).toISOString();
  date.textContent = dateFormat.format(match.endedAt);
  const outcome = document.createElement("strong");
  outcome.textContent = result(match);
  if (match.outcome === match.human) outcome.className = "history-win";
  heading.append(date, outcome);

  const players = document.createElement("p");
  players.textContent = match.human === 1 ? "先手 ○ あなた ／ 後手 × AI" : "先手 ○ AI ／ 後手 × あなた";
  const duration = document.createElement("p");
  duration.textContent = `対戦時間 ${formatDuration(match.duration)}`;
  info.append(heading, players, duration);
  row.append(info, renderBoard(match));
  return row;
}

async function refreshHistory() {
  const generation = ++loadGeneration;
  try {
    const matches = await withStore("readonly", store => store.getAll());
    if (generation !== loadGeneration || !dialog.open) return;
    matches.sort((a, b) => b.endedAt - a.endedAt);
    summary.hidden = matches.length === 0;
    status.textContent = matches.length ? "" : "終了した対局はまだありません。";
    if (matches.length) renderSummary(matches);
    const rows = document.createDocumentFragment();
    for (const match of matches) rows.append(renderMatch(match));
    list.replaceChildren(rows);
  } catch {
    if (generation !== loadGeneration || !dialog.open) return;
    status.textContent = "対戦履歴を読み込めませんでした。";
  }
}

openButton.addEventListener("click", () => {
  summary.hidden = true;
  list.replaceChildren();
  status.textContent = "対戦履歴を読み込んでいます…";
  dialog.showModal();
  void refreshHistory();
});
closeButton.addEventListener("click", () => dialog.close());
dialog.addEventListener("click", event => {
  if (event.target === dialog) dialog.close();
});
dialog.addEventListener("close", () => openButton.focus());
