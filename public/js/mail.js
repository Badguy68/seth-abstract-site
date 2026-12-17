(() => {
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

  // Add the two verified Square links here when checkout is ready.
  const checkout = {
    membership: {
      url: "",
      message: "The monthly membership is $17.99, with U.S. shipping included."
    },
    gift: {
      url: "",
      message: "The three-issue gift is $49.99 paid once, with U.S. shipping included."
    }
  };

  const dialog = document.querySelector(".mail-dialog");
  const message = dialog.querySelector("[data-mail-checkout-message]");

  document.querySelectorAll("[data-mail-plan]").forEach((button) => {
    button.addEventListener("click", () => {
      const plan = checkout[button.dataset.mailPlan];
      if (plan.url) {
        window.location.assign(plan.url);
        return;
      }

      message.textContent = plan.message;
      dialog.showModal();
    });
  });
})();
