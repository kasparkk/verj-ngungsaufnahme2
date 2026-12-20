import React from "react";
import { createRoot } from "react-dom/client";
import App from "./App.jsx";

// Kein Installier-Hinweis; auch Chromes eigene "Zum Startbildschirm"-Leiste unterdruecken.
window.addEventListener("beforeinstallprompt", (e) => e.preventDefault());

createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
