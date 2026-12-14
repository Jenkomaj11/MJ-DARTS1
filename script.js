
let scores = [501, 501];
let names = ["Maj", "Igralec 2"];
let currentPlayer = 0;
let multiplier = 1;
let darts = [];
let turnStart = 501;
let points = [0, 0];
let dartCounts = [0, 0];
let history = [];
let gameOver = false;
let bust = false;
let timer = null;

const el = id => document.getElementById(id);

function createButtons() {
    for (let i = 1; i <= 20; i++) {
        const button = document.createElement("button");
        button.textContent = i;
        button.onclick = () => addDart(i, multiplier);
        el("numbers").appendChild(button);
    }
}

function setMultiplier(value) {
    multiplier = value;

    ["single", "double", "triple"].forEach((id, i) => {
        el(id).classList.toggle("selected", i + 1 === value);
    });
}

function saveState() {
    history.push(JSON.stringify({
        scores,
        names,
        currentPlayer,
        multiplier,
        darts,
        turnStart,
        points,
        dartCounts,
        gameOver,
        bust
    }));
}

function addDart(number, mult) {
    if (gameOver || bust || darts.length >= 3) return;

    saveState();

    const value = number * mult;
    const remaining = scores[currentPlayer] - value;

    let label = number === 0 ? "MISS" :
        number === 25 && mult === 2 ? "BULL" :
        mult === 3 ? "T" + number :
        mult === 2 ? "D" + number :
        String(number);

    darts.push({ label, value });

    const invalidFinish = remaining === 0 && mult !== 2;

    if (remaining < 0 || remaining === 1 || invalidFinish) {
        scores[currentPlayer] = turnStart;
        bust = true;

        updateDisplay();
        scheduleNext();
        return;
    }

    scores[currentPlayer] = remaining;

    if (remaining === 0) {
        gameOver = true;
        updateDisplay();
        return;
    }

    setMultiplier(1);
    updateDisplay();

    if (darts.length === 3) {
        scheduleNext();
    }
}

function scheduleNext() {
    clearTimeout(timer);
    timer = setTimeout(nextPlayer, 1800);
}

function nextPlayer() {
    if (gameOver || darts.length === 0) return;

    clearTimeout(timer);
    saveState();

    points[currentPlayer] += turnStart - scores[currentPlayer];

    dartCounts[currentPlayer] += bust ? 3 : darts.length;

    currentPlayer = 1 - currentPlayer;
    turnStart = scores[currentPlayer];

    darts = [];
    bust = false;

    setMultiplier(1);
    updateDisplay();
}

function updateDisplay() {
    for (let i = 0; i < 2; i++) {
        el("score" + i).textContent = scores[i];
        el("playerName" + i).textContent = names[i];

        el("player" + i).classList.toggle(
            "active", i === currentPlayer
        );

        let totalPoints = points[i];
        let totalDarts = dartCounts[i];

        if (i === currentPlayer) {
            totalPoints += turnStart - scores[i];
            totalDarts += bust ? 3 : darts.length;
        }

        const average = totalDarts > 0
            ? (totalPoints / totalDarts * 3).toFixed(2)
            : "0.00";

        el("avg" + i).textContent = average;
    }

    for (let i = 0; i < 3; i++) {
        el("dart" + i).textContent = darts[i]?.label || "–";
    }

    el("roundScore").textContent = bust ? 0 :
        darts.reduce((sum, dart) => sum + dart.value, 0);

    if (gameOver) {
        el("status").textContent =
            "🏆 Zmagovalec: " + names[currentPlayer];
    } else if (bust) {
        el("status").textContent = "BUST – preveč točk!";
    } else {
        el("status").textContent =
            names[currentPlayer] + " je na potezi";
    }
}

function undo() {
    if (history.length === 0) return;

    clearTimeout(timer);

    const state = JSON.parse(history.pop());

    scores = state.scores;
    names = state.names;
    currentPlayer = state.currentPlayer;
    multiplier = state.multiplier;
    darts = state.darts;
    turnStart = state.turnStart;
    points = state.points;
    dartCounts = state.dartCounts;
    gameOver = state.gameOver;
    bust = state.bust;

    setMultiplier(multiplier);
    updateDisplay();
}

function newGame() {
    clearTimeout(timer);

    const mode = Number(el("gameMode").value);

    names = [
        el("name1").value.trim() || "Igralec 1",
        el("name2").value.trim() || "Igralec 2"
    ];

    scores = [mode, mode];
    currentPlayer = 0;
    turnStart = mode;
    darts = [];
    points = [0, 0];
    dartCounts = [0, 0];
    history = [];
    gameOver = false;
    bust = false;

    setMultiplier(1);
    updateDisplay();
}

createButtons();
newGame();
