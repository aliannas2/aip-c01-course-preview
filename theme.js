(() => {
  const key = "aip-c01-course-theme";
  const root = document.documentElement;
  try {
    if (localStorage.getItem(key) === "light") root.dataset.theme = "light";
  } catch { /* Dark is the default even with storage disabled. */ }
  document.addEventListener("DOMContentLoaded", () => {
    const button = document.createElement("button");
    button.type = "button";
    button.id = "theme-switch";
    function update() {
      const light = root.dataset.theme === "light";
      button.textContent = light ? "☾" : "☀";
      button.title = light ? "Switch to dark mode" : "Switch to light mode";
      button.setAttribute("aria-label", button.title);
    }
    button.addEventListener("click", () => {
      root.dataset.theme = root.dataset.theme === "light" ? "dark" : "light";
      try { localStorage.setItem(key, root.dataset.theme); } catch { /* Session only. */ }
      update();
    });
    update();
    document.querySelector(".header-inner").append(button);
  });
})();
