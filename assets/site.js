(() => {
  const storageKey = "petroni-lab-theme";
  let theme = "light";

  try {
    const savedTheme = window.localStorage.getItem(storageKey);
    if (savedTheme === "light" || savedTheme === "dark") {
      theme = savedTheme;
    } else if (window.matchMedia("(prefers-color-scheme: dark)").matches) {
      theme = "dark";
    }
  } catch (error) {
    if (window.matchMedia("(prefers-color-scheme: dark)").matches) {
      theme = "dark";
    }
  }

  document.documentElement.dataset.theme = theme;
})();

document.addEventListener("DOMContentLoaded", () => {
  const root = document.documentElement;
  const toggle = document.querySelector("[data-theme-toggle]");
  const label = toggle?.querySelector(".theme-toggle-label");
  const storageKey = "petroni-lab-theme";

  if (!toggle || !label) {
    return;
  }

  const applyTheme = (theme) => {
    root.dataset.theme = theme;
    toggle.setAttribute("aria-pressed", theme === "dark" ? "true" : "false");
    toggle.setAttribute(
      "aria-label",
      theme === "dark" ? "Switch to light mode" : "Switch to dark mode"
    );
    label.textContent = theme === "dark" ? "Light mode" : "Dark mode";
  };

  applyTheme(root.dataset.theme || "light");

  toggle.addEventListener("click", () => {
    const nextTheme = root.dataset.theme === "dark" ? "light" : "dark";
    applyTheme(nextTheme);

    try {
      window.localStorage.setItem(storageKey, nextTheme);
    } catch (error) {
      // Ignore storage failures and keep the in-memory theme.
    }
  });
});

// Lists marked data-latest="N" show their first N items; the rest go behind a "Show older" toggle.
// publications.js calls this again once the list is rendered.
function collapseList(list) {
  const older = [...list.children].slice(Number(list.dataset.latest));
  if (!older.length) return;
  const rest = list.cloneNode(false);
  rest.removeAttribute("id");
  rest.removeAttribute("data-latest");
  rest.append(...older);
  const details = document.createElement("details");
  details.className = "older";
  const label = `Show ${older.length} older ▾`;
  details.innerHTML = `<summary>${label}</summary>`;
  details.addEventListener("toggle", () => {
    details.firstChild.textContent = details.open ? "Hide older ▴" : label;
  });
  details.append(rest);
  list.after(details);
}

document.addEventListener("DOMContentLoaded", () => {
  document.querySelectorAll("[data-latest]").forEach(collapseList);
});
