const express = require("express");
const path = require("path");
const questions = require("./questions.json");

const app = express();
const PORT = 3000;

// Роздача статичних файлів клієнтського застосунку (index.html, css, js, assets)
// Оскільки server.js лежить у папці server/, піднімаємося на рівень вище ("..")
app.use(express.static(path.join(__dirname, "..")));

// Ендпоінт списку питань GET /api/questions (підтримує фільтр ?category=...)
app.get("/api/questions", (req, res) => {
  const { category } = req.query;

  const filtered = category
    ? questions.filter((q) => q.category === String(category))
    : questions;

  // Повертаємо об'єкт { results: [...] } у форматі Open Trivia DB
  res.json({ results: filtered });
});

// Ендпоінт деталей одного питання GET /api/questions/:id або 404
app.get("/api/questions/:id", (req, res) => {
  const question = questions.find((q) => String(q.id) === req.params.id);

  if (!question) {
    return res.status(404).json({ error: "Питання не знайдено" });
  }

  res.json(question);
});

// Обробка неіснуючих API-маршрутів (код 404 з JSON)
app.use("/api", (req, res) => {
  res.status(404).json({ error: "API-ендпоінт не знайдено" });
});

app.listen(PORT, () => {
  console.log(`Сервер запущено на http://localhost:${PORT}`);
});