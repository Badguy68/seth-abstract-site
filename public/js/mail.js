(() => {
  // Paste the four public checkout links copied from Square Dashboard.
  // Each link should open the matching offer and shipping item.
  const squareCheckout = {
    membership: {
      us: "https://square.link/u/jJwnYE9A", // Monthly subscription, U.S. shipping included
      international: "https://square.link/u/nynbYxJO" // Monthly subscription, international shipping
    },
    gift: {
      us: "https://square.link/u/8PlSpe03", // Three-month gift, U.S. shipping included
      international: "https://square.link/u/tCUNIVmZ" // Three-month gift, international shipping
    }
  };

  const carousel = document.querySelector(".mail-carousel");
  const slides = [...carousel.querySelectorAll(".mail-slide")];
  const controls = carousel.querySelector(".mail-controls");
  const status = carousel.querySelector(".mail-carousel-status");
  let current = 0;

  function showSlide(index) {
    current = (index + slides.length) % slides.length;
    slides.forEach((slide, position) => {
      slide.setAttribute("aria-hidden", String(position !== current));
    });
    status.textContent = `${current + 1} of ${slides.length}`;
  }

  if (slides.length > 1) {
    showSlide(0);
    carousel.classList.add("is-ready");
    controls.hidden = false;

    controls.querySelectorAll("[data-mail-step]").forEach((button) => {
      button.addEventListener("click", () => {
        showSlide(current + Number(button.dataset.mailStep));
      });
    });

    controls.addEventListener("keydown", (event) => {
      if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
      event.preventDefault();
      showSlide(current + (event.key === "ArrowLeft" ? -1 : 1));
    });
  }

  const dialog = document.querySelector(".mail-dialog");
  const checkoutOffer = dialog.querySelector("[data-mail-checkout-offer]");
  const membershipNote = dialog.querySelector("#mail-membership-note");
  const giftNote = dialog.querySelector("#mail-gift-note");
  const checkoutStatus = dialog.querySelector("[data-mail-checkout-status]");

  document.querySelectorAll("[data-mail-plan]").forEach((button) => {
    button.addEventListener("click", () => {
      const { mailPlan } = button.dataset;
      const isMembership = mailPlan === "membership";

      dialog.dataset.mailPlan = mailPlan;
      checkoutOffer.textContent = isMembership ? "Monthly mail club" : "Three-month gift";
      membershipNote.hidden = !isMembership;
      giftNote.hidden = isMembership;
      dialog.setAttribute("aria-describedby", isMembership ? membershipNote.id : giftNote.id);
      checkoutStatus.textContent = "";
      dialog.showModal();
    });
  });

  dialog.querySelectorAll("[data-mail-destination]").forEach((button) => {
    button.addEventListener("click", () => {
      const { mailDestination } = button.dataset;
      const checkoutUrl = squareCheckout[dialog.dataset.mailPlan][mailDestination].trim();

      if (!checkoutUrl) {
        const destination = mailDestination === "us" ? "U.S." : "International";
        checkoutStatus.textContent = `${destination} checkout is coming soon.`;
        return;
      }

      window.open(checkoutUrl, "_blank", "noopener");
    });
  });
})();
