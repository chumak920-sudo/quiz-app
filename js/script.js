console.log("script.js підключено (SPA-версія)");

// ============================================================================
// КАРТИНКИ ПРОЄКТУ (папка assets/img/)
// ============================================================================
const HOME_BANNER_IMAGE = "assets/img/main.png";

const CATEGORY_IMAGES = {
  "": "assets/img/random.png",   // <--- "Будь-яка категорія"
  "9": "assets/img/general.png",  // <--- "Загальні знання"
  "18": "assets/img/cs.png", // <--- "Комп'ютерні науки"
  "22": "assets/img/geography.png", // <--- "Географія"
  "23": "assets/img/history.png", // <--- "Історія"
};

// ============================================================================
// ДОПОМІЖНІ ФУНКЦІЇ
// ============================================================================
const calcScorePercent = (correctCount, total) =>
  Math.round((correctCount / total) * 100);

function decodeHtmlEntities(text) {
  const textArea = document.createElement("textarea");
  textArea.innerHTML = text;
  return textArea.value;
}

function escapeHtml(str) {
  const map = {
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  };
  return String(str).replace(/[&<>"']/g, (ch) => map[ch]);
}

// ============================================================================
// РОБОТА З INDEXEDDB (Сховище результатів "results")
// ============================================================================
const DB_NAME = "QuizDB";
const DB_VERSION = 1;
const STORE_NAME = "results";

function openDB() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = (event) => {
      const db = event.target.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: "id", autoIncrement: true });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function addItem(resultItem) {
  try {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).put(resultItem);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch (error) {
    console.error("Помилка під час додавання запису в IndexedDB:", error);
  }
}

async function getAllItems() {
  try {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readonly");
      const request = tx.objectStore(STORE_NAME).getAll();
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  } catch (error) {
    console.error("Помилка під час читання з IndexedDB:", error);
    return [];
  }
}

// Функція рендеру карток результатів (новіші спроби зверху)
// Універсальна функція рендеру карток результатів у вказаний контейнер
function renderResultsHistory(resultsList, container, sortMode = "recent") {
  if (!container) return;
  container.innerHTML = "";

  if (resultsList.length === 0) {
    container.innerHTML = "<p>Результатів поки немає. Пройдіть перший квіз!</p>";
    return;
  }

  // Сортуємо залежно від режиму: за часом (новіші зверху) або за найкращим результатом (у відсотках)
  const sortedResults = [...resultsList].sort((a, b) => {
    if (sortMode === "best") {
      const percentDiff = b.score / b.total - a.score / a.total;
      return percentDiff !== 0 ? percentDiff : b.score - a.score;
    }
    return b.id - a.id; // за замовчуванням: найновіші спроби зверху
  });

  for (const item of sortedResults) {
    const card = document.createElement("article");
    card.classList.add("card");
    card.innerHTML = `
      <h3>Спроба: ${escapeHtml(item.date)}</h3>
      <p>Результат: <strong>${item.score}/${item.total}</strong> правильних відповідей</p>
      <a href="#/results/${item.id}" data-link>Детальніше →</a>
    `;
    container.append(card);
  }
}

// ============================================================================
// АНІМОВАНИЙ ТАЙМЕР НА CANVAS (requestAnimationFrame)
// ============================================================================
let timerCanvas = null;
let timerCtx = null;
let timerAnimationId = null;
let timerStartTime = null;
let currentTotalTime = 15;

function drawTimer(remainingTime, totalTime) {
  if (!timerCtx || !timerCanvas) return;

  const centerX = timerCanvas.width / 2;
  const centerY = timerCanvas.height / 2;
  const radius = Math.min(centerX, centerY) - 10;
  const progress = Math.max(0, remainingTime / totalTime);

  timerCtx.clearRect(0, 0, timerCanvas.width, timerCanvas.height);

  // Фонове кільце
  timerCtx.beginPath();
  timerCtx.arc(centerX, centerY, radius, 0, Math.PI * 2);
  timerCtx.strokeStyle = "#e0e0e0";
  timerCtx.lineWidth = 8;
  timerCtx.stroke();

  // Активна дуга
  const startAngle = -Math.PI / 2;
  const endAngle = startAngle + Math.PI * 2 * progress;

  timerCtx.beginPath();
  timerCtx.arc(centerX, centerY, radius, startAngle, endAngle);
  timerCtx.strokeStyle = progress > 0.3 ? "#6200ea" : "#c62828";
  timerCtx.lineWidth = 8;
  timerCtx.lineCap = "round";
  timerCtx.stroke();

  // Секунди в центрі
  timerCtx.fillStyle = "#222222";
  timerCtx.font = "bold 20px Montserrat, sans-serif";
  timerCtx.textAlign = "center";
  timerCtx.textBaseline = "middle";
  timerCtx.fillText(`${Math.ceil(remainingTime)} с`, centerX, centerY);
}

function animateTimer(timestamp) {
  if (!timerStartTime) {
    timerStartTime = timestamp;
  }

  const elapsedSeconds = (timestamp - timerStartTime) / 1000;
  const remainingTime = Math.max(0, currentTotalTime - elapsedSeconds);

  drawTimer(remainingTime, currentTotalTime);

  if (remainingTime > 0) {
    timerAnimationId = requestAnimationFrame(animateTimer);
  } else {
    stopTimer();
    console.log("Час на відповідь вичерпано!");
  }
}

function startTimer(optionsCount = 4) {
  stopTimer();
  currentTotalTime = optionsCount * 4; // 4 секунди на кожен варіант (для 4 варіантів = 16 с)
  timerStartTime = null;
  drawTimer(currentTotalTime, currentTotalTime);
  timerAnimationId = requestAnimationFrame(animateTimer);
}

function stopTimer() {
  if (timerAnimationId !== null) {
    cancelAnimationFrame(timerAnimationId);
    timerAnimationId = null;
  }
}

document.addEventListener("visibilitychange", () => {
  if (document.hidden) stopTimer();
});

window.addEventListener("beforeunload", () => {
  stopTimer();
});

// ============================================================================
// SPA-РОУТЕР (hash-based маршрутизація)
// ============================================================================
const appContainer = document.querySelector("#app");
let selectedCategory = "";

// Таблиця маршрутів SPA
const routes = [
  { path: "/", view: renderHomeView },
  { path: "/quiz", view: renderQuizView },
  { path: "/results", view: renderResultsView },
  { path: "/results/:id", view: renderResultDetailView },
];

function matchRoute(path) {
  const pathParts = path.split("/").filter(Boolean);

  for (const route of routes) {
    const routeParts = route.path.split("/").filter(Boolean);
    if (routeParts.length !== pathParts.length) continue;

    const params = {};
    const isMatch = routeParts.every((part, i) => {
      if (part.startsWith(":")) {
        params[part.slice(1)] = pathParts[i];
        return true;
      }
      return part === pathParts[i];
    });

    if (isMatch) {
      return { view: route.view, params };
    }
  }

  return null;
}

// 1. Головна сторінка ("/")
function renderHomeView() {
  if (!appContainer) return;
  appContainer.innerHTML = `
    <div style="background: #ffffff; padding: 32px; border-radius: 16px; box-shadow: 0 4px 20px rgba(0, 0, 0, 0.08); max-width: 700px; margin: 0 auto; text-align: center;">
      
    <h2>Ласкаво просимо до Вікторини!</h2>

      <!-- КАРТИНКА НА ГОЛОВНІЙ СТОРІНЦІ -->
      <img src="${HOME_BANNER_IMAGE}" alt="Головна ілюстрація вікторини" style="border-radius: 12px; margin: 16px 0; max-width: 100%;">

      <p style="margin: 12px 0;">Оберіть категорію питань та натисніть «Почати»:</p>

      <div style="margin-top: 16px; display: flex; gap: 10px; justify-content: center; align-items: center; flex-wrap: wrap;">
        <select id="spa-category-select" style="padding: 8px 12px; border-radius: 8px;">
          <option value="">Будь-яка категорія</option>
          <option value="9" ${selectedCategory === "9" ? "selected" : ""}>Загальні знання</option>
          <option value="18" ${selectedCategory === "18" ? "selected" : ""}>Комп'ютерні науки</option>
          <option value="22" ${selectedCategory === "22" ? "selected" : ""}>Географія</option>
          <option value="23" ${selectedCategory === "23" ? "selected" : ""}>Історія</option>
        </select>
        <button type="button" id="spa-start-btn" style="padding: 8px 20px; cursor: pointer;">Почати</button>
      </div>
    </div>
  `;

  const categorySelect = appContainer.querySelector("#spa-category-select");
  const startBtn = appContainer.querySelector("#spa-start-btn");

  startBtn.addEventListener("click", () => {
    selectedCategory = categorySelect.value;
    navigate("/quiz");
  });
}

// 2. Сторінка проходження квізу ("/quiz")
async function renderQuizView() {
  if (!appContainer) return;
  stopTimer();
  appContainer.innerHTML = `
    <div style="text-align: center; padding: 32px;">
      <h2>Проходження квізу</h2>
      <p>Завантаження питань із Open Trivia DB...</p>
    </div>
  `;

  const url = selectedCategory
  ? `/api/questions?category=${selectedCategory}`
  : "/api/questions";

  try {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const data = await response.json();

    const questions = data.results.map((item) => {
      const correct = decodeHtmlEntities(item.correct_answer);
      const options = [
        correct,
        ...item.incorrect_answers.map((ans) => decodeHtmlEntities(ans)),
      ].sort(() => Math.random() - 0.5);

      return {
        question: decodeHtmlEntities(item.question),
        correct,
        options,
      };
    });

    const categoryImage = CATEGORY_IMAGES[selectedCategory] || HOME_BANNER_IMAGE;
    let currentIndex = 0;
    let score = 0;

    function showQuestion() {
      const q = questions[currentIndex];
      const progressPercent = Math.round(((currentIndex + 1) / questions.length) * 100);

      const optionsHtml = q.options
        .map(
          (opt, idx) => `
            <label class="answer-option" for="spa-opt-${idx}">
            <input type="radio" id="spa-opt-${idx}" name="spa-answer" value="${escapeHtml(opt)}" required>
            <span class="answer-text">${escapeHtml(opt)}</span>
            <span class="status-indicator"></span>
            </label>
          `
        )
      .join("");

      appContainer.innerHTML = `
        <div style="background: #ffffff; padding: 32px; border-radius: 16px; box-shadow: 0 4px 20px rgba(0, 0, 0, 0.08); max-width: 700px; margin: 0 auto; text-align: center;">
          <div class="quiz-header" style="text-align: left;">
            <span class="question-number">Питання ${currentIndex + 1}/${questions.length} | Бали: ${score}</span>
            <div class="progress-bar-container">
              <div class="progress-bar-fill" style="width: ${progressPercent}%;"></div>
            </div>
          </div>

          <h2 style="text-align: center;">Поточне питання</h2>
          <div style="display: flex; justify-content: center; margin: 12px 0;">
            <canvas id="spa-quiz-timer" width="120" height="120"></canvas>
          </div>

          <!-- КАРТИНКА КАТЕГОРІЇ  -->
          <img src="${categoryImage}" alt="Ілюстрація до питання" style="border-radius: 12px;">

          <form id="spa-quiz-form">
            <p class="question-text" style="text-align: center;">${escapeHtml(q.question)}</p>
            <div class="answers-group" style="text-align: left;">${optionsHtml}</div>

            <div style="display: flex; justify-content: center; gap: 10px; margin-top: 16px;">
              <button type="submit" id="spa-check-btn" style="padding: 8px 16px;">Перевірити відповідь</button>
              <button type="button" id="spa-next-btn" style="padding: 8px 16px;" disabled>
                ${currentIndex + 1 < questions.length ? "Наступне питання" : "Завершити квіз"}
              </button>
            </div>
          </form>
        </div>
      `;

      timerCanvas = appContainer.querySelector("#spa-quiz-timer");
      timerCtx = timerCanvas ? timerCanvas.getContext("2d") : null;
      startTimer(q.options.length);

      const spaForm = appContainer.querySelector("#spa-quiz-form");
      const checkBtn = appContainer.querySelector("#spa-check-btn");
      const nextBtn = appContainer.querySelector("#spa-next-btn");

      spaForm.addEventListener("submit", (event) => {
        event.preventDefault();
        stopTimer();

        const checkedRadio = spaForm.querySelector('input[name="spa-answer"]:checked');
        if (!checkedRadio) return;

        const chosenLabel = checkedRadio.closest(".answer-option");
        const indicator = chosenLabel.querySelector(".status-indicator");
        const isCorrect = checkedRadio.value === q.correct;

        if (isCorrect) {
          score++;
          chosenLabel.classList.add("is-correct");
          indicator.textContent = "✓ Правильно";
        } else {
          chosenLabel.classList.add("is-incorrect");
          indicator.textContent = `✗ Неправильно (${q.correct})`;
        }

        spaForm.querySelectorAll('input[name="spa-answer"]').forEach((r) => (r.disabled = true));
        checkBtn.disabled = true;
        nextBtn.disabled = false;
      });

      nextBtn.addEventListener("click", async () => {
        stopTimer();
        currentIndex++;
        if (currentIndex < questions.length) {
          showQuestion();
        } else {
          const newResult = {
            date: new Date().toLocaleDateString("uk-UA", {
              day: "numeric",
              month: "long",
              hour: "2-digit",
              minute: "2-digit",
            }),
            score,
            total: questions.length,
          };
          await addItem(newResult);

          appContainer.innerHTML = `
            <div class="card" style="max-width: 500px; margin: 0 auto; text-align: center;">
              <h2>Квіз завершено!</h2>
              <p style="font-size: 1.2rem; margin: 12px 0;">Твій результат: <strong>${score} / ${questions.length}</strong></p>
              <p style="color: #2e7d32;">Результат збережено в історію.</p>
              <div style="margin-top: 16px; display: flex; gap: 12px; justify-content: center;">
                <a href="#/results" data-link style="padding: 8px 16px;">Переглянути результати →</a>
                <a href="#/" data-link style="padding: 8px 16px;">На головну</a>
              </div>
            </div>
          `;
        }
      });
    }

    showQuestion();
  } catch (error) {
    appContainer.innerHTML = `
      <div style="text-align: center; padding: 32px;">
        <h2>Проходження квізу</h2>
        <p style="color: #c62828;">Не вдалося завантажити питання з API. Перевірте інтернет-з'єднання.</p>
        <a href="#/" data-link>← Повернутися на головну</a>
      </div>
    `;
  }
}

// 3. Сторінка історії результатів ("/results")
async function renderResultsView() {
  if (!appContainer) return;
  appContainer.innerHTML = `
    <section style="margin-bottom: 40px;">
      <h2>Останні спроби (за часом)</h2>
      <div class="cards" id="spa-recent-results"><p>Завантаження...</p></div>
    </section>

    <section>
      <h2>Найкращі результати</h2>
      <div class="cards" id="spa-best-results"><p>Завантаження...</p></div>
    </section>
  `;

  const items = await getAllItems();
  const recentContainer = appContainer.querySelector("#spa-recent-results");
  const bestContainer = appContainer.querySelector("#spa-best-results");

  renderResultsHistory(items, recentContainer, "recent");
  renderResultsHistory(items, bestContainer, "best");
}

// 4. Сторінка деталей результату ("/results/:id")
async function renderResultDetailView(params) {
  if (!appContainer) return;
  const items = await getAllItems();
  const record = items.find((item) => String(item.id) === String(params.id));

  if (!record) {
    renderNotFoundView(`/results/${params.id}`);
    return;
  }

  const percent = calcScorePercent(record.score, record.total);
  appContainer.innerHTML = `
    <h2>Деталі спроби #${record.id}</h2>
    <article class="card" style="max-width: 420px;">
      <h3>Дата: ${escapeHtml(record.date)}</h3>
      <p>Правильних відповідей: <strong>${record.score} з ${record.total}</strong></p>
      <p>Успішність: <strong>${percent}%</strong></p>
    </article>
    <a href="#/results" data-link style="display: inline-block; margin-top: 12px;">← Назад до списку результатів</a>
  `;
}

// 5. Сторінка 404
function renderNotFoundView(path) {
  if (!appContainer) return;
  appContainer.innerHTML = `
    <h2>404 — Сторінку не знайдено</h2>
    <p>Маршрут <code>${escapeHtml(path)}</code> не існує.</p>
    <a href="#/" data-link>← Повернутися на головну</a>
  `;
}

// Навігація та обробка hashchange
function navigate(path) {
  const targetHash = `#${path}`;
  if (location.hash === targetHash) {
    renderRoute();
  } else {
    location.hash = targetHash;
  }
}

function renderRoute() {
  stopTimer();
  const path = location.hash.slice(1) || "/";
  const match = matchRoute(path);

  if (match) {
    match.view(match.params);
  } else {
    renderNotFoundView(path);
  }
}

document.addEventListener("click", (event) => {
  const link = event.target.closest("a[data-link]");
  if (!link) return;

  event.preventDefault();
  const href = link.getAttribute("href");
  const path = href.startsWith("#") ? href.slice(1) : href;
  navigate(path);
});

window.addEventListener("hashchange", renderRoute);

// Первинний рендер при завантаженні сторінки
renderRoute();