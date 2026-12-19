export function initializeAdminDrawer({
  menuButton,
  closeButton,
  sidebar,
  backdrop,
}) {
  if (!menuButton || !closeButton || !sidebar || !backdrop) {
    return null;
  }

  const desktopQuery = window.matchMedia("(min-width: 48rem)");
  const menuLabel = menuButton.querySelector(".sr-only");
  let isOpen = false;

  function updateVisibility() {
    const visible = desktopQuery.matches || isOpen;
    sidebar.setAttribute("aria-hidden", String(!visible));
    sidebar.inert = !visible;
    sidebar.classList.toggle("is-open", isOpen);
    backdrop.classList.toggle("is-visible", isOpen && !desktopQuery.matches);
    backdrop.hidden = !isOpen || desktopQuery.matches;
    menuButton.setAttribute("aria-expanded", String(isOpen));
    menuButton.setAttribute("aria-label", isOpen ? "Close navigation" : "Open navigation");
    menuLabel.textContent = isOpen ? "Close navigation" : "Open navigation";
    document.body.style.overflow = isOpen ? "hidden" : "";
  }

  function setOpen(nextOpen) {
    isOpen = Boolean(nextOpen && !desktopQuery.matches);
    updateVisibility();
    if (isOpen) {
      closeButton.focus();
    } else if (!desktopQuery.matches) {
      menuButton.focus();
    }
  }

  function handleBreakpointChange() {
    if (desktopQuery.matches) isOpen = false;
    updateVisibility();
  }

  menuButton.addEventListener("click", () => setOpen(!isOpen));
  closeButton.addEventListener("click", () => setOpen(false));
  backdrop.addEventListener("click", () => setOpen(false));
  sidebar.addEventListener("click", (event) => {
    if (event.target.closest("a[href]")) setOpen(false);
  });

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && isOpen) {
      setOpen(false);
      return;
    }

    if (event.key === "Tab" && isOpen) {
      const focusable = [...sidebar.querySelectorAll(
        'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])',
      )].filter((element) => !element.hidden);
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (!first || !last) return;

      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }
  });

  if (typeof desktopQuery.addEventListener === "function") {
    desktopQuery.addEventListener("change", handleBreakpointChange);
  } else {
    desktopQuery.addListener(handleBreakpointChange);
  }
  updateVisibility();

  return {
    open: () => setOpen(true),
    close: () => setOpen(false),
  };
}
