const header = document.querySelector(".site-header");
const menuButton = header?.querySelector(".menu-toggle");
const menu = header?.querySelector("#primary-navigation");
const menuLabel = menuButton?.querySelector(".sr-only");
const currentYear = document.querySelector("[data-current-year]");
if (currentYear) currentYear.textContent = String(new Date().getFullYear());

function setMenuOpen(open, { returnFocus = false } = {}) {
  if (!header || !menuButton || !menu) return;
  header.dataset.menuOpen = String(open);
  menuButton.setAttribute("aria-expanded", String(open));
  if (menuLabel) menuLabel.textContent = open ? "Fermer le menu" : "Ouvrir le menu";
  if (open) menu.querySelector("a")?.focus({ preventScroll: true });
  else if (returnFocus) menuButton.focus({ preventScroll: true });
}

menuButton?.addEventListener("click", () => {
  setMenuOpen(menuButton.getAttribute("aria-expanded") !== "true");
});

menu?.addEventListener("click", (event) => {
  if (event.target.closest("a")) setMenuOpen(false);
});

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && header?.dataset.menuOpen === "true") {
    setMenuOpen(false, { returnFocus: true });
  }
});

document.addEventListener("click", (event) => {
  if (header?.dataset.menuOpen === "true" && !header.contains(event.target)) setMenuOpen(false);
});

const revealTargets = document.querySelectorAll(
  ".trust-item, .section-heading, .service-card, .service-row-media, .journey-intro, .journey-list li, .faq-visual, .faq-content, .faq-list details, .tracking-copy, .tracking-panel, .cta-card, .auth-card, .account-title, .account-section, .admin-readiness, .operations-toolbar, .operations-list, .legal-content, .capability-item, .guide-card, .public-hero-copy, .public-hero-media, .public-intro-grid > *, .public-feature-copy, .public-feature-media, .public-step-grid li, .public-faq-grid > *, .public-cta-inner > *, .about-hero > *, .values-grid article, .pricing-hero > *, .pricing-factor-grid article, .pricing-notice, .contact-hero > *, .contact-grid > *, .contact-note p, .guides-hero > *, .guide-article > *, .article-heading > *, .article-cover, .article-layout > *, .article-related > *"
);

const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
if (revealTargets.length && !reduceMotion && "IntersectionObserver" in window) {
  document.documentElement.classList.add("motion-ready");
  revealTargets.forEach((element, index) => {
    element.dataset.reveal = element.matches(".faq-visual, .service-row-media, .public-hero-media, .public-feature-media, .about-hero-media, .contact-visual") ? "image" : "text";
    element.style.transitionDelay = `${180 + Math.min(index % 4, 3) * 75}ms`;
  });

  const observer = new IntersectionObserver((entries, currentObserver) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) {
        entry.target.classList.add("is-visible");
        currentObserver.unobserve(entry.target);
      }
    });
  }, { threshold: 0.12, rootMargin: "0px 0px -5% 0px" });
  revealTargets.forEach((element) => observer.observe(element));
}
