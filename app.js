const toast = document.getElementById("toast");
let toastTimer;
function notify(message) {
  toast.textContent = message;
  toast.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("show"), 2600);
}

const pageCopy = {
  "Overview": ["Good evening, <em>Maison Beirut.</em>", "Here's what's happening across your restaurant today."],
  "Orders": ["Order <em>management.</em>", "Review incoming orders and keep service moving."],
  "Menu": ["Your <em>digital menu.</em>", "Manage dishes, categories, prices and availability."],
  "AI Waiter": ["Meet your <em>AI Waiter.</em>", "Configure the assistant that helps guests discover your menu."],
  "Tables": ["Table <em>management.</em>", "See table availability and manage your QR table experience."],
  "Kitchen": ["Kitchen <em>display.</em>", "Keep every order moving from confirmed to ready."],
  "Customers": ["Know your <em>guests.</em>", "Understand customer activity and returning visitors."],
  "Analytics": ["Business <em>insights.</em>", "Explore revenue, order trends and menu performance."],
  "Settings": ["Workspace <em>settings.</em>", "Manage your restaurant profile and preferences."]
};

document.querySelectorAll(".nav-item[data-page]").forEach(button => {
  button.addEventListener("click", () => {
    const page = button.dataset.page;
    document.querySelectorAll(".nav-item[data-page]").forEach(item => item.classList.toggle("active", item === button));
    document.getElementById("breadcrumbPage").textContent = page;
    document.getElementById("pageTitle").innerHTML = pageCopy[page][0];
    document.getElementById("pageSubtitle").textContent = pageCopy[page][1];
    document.getElementById("sidebar").classList.remove("open");
    if (page !== "Overview") notify(`${page} section selected — we're building this module next.`);
    else notify("Back to your overview.");
  });
});

document.querySelectorAll("[data-goto]").forEach(button => {
  button.addEventListener("click", () => {
    const target = document.querySelector(`.nav-item[data-page="${button.dataset.goto}"]`);
    if (target) target.click();
  });
});

document.getElementById("mobileMenu").addEventListener("click", () => {
  document.getElementById("sidebar").classList.toggle("open");
});
document.getElementById("newOrderBtn").addEventListener("click", () => notify("Order creation will be connected to the live order system in the next phase."));
document.getElementById("dateButton").addEventListener("click", () => notify("You're viewing today's sample activity."));
document.getElementById("exploreBtn").addEventListener("click", () => {
  document.querySelector('.nav-item[data-page="AI Waiter"]').click();
});
document.getElementById("revenueRange").addEventListener("change", event => {
  notify(`Chart range changed to ${event.target.value}. Live reporting is coming soon.`);
});
document.querySelector(".restaurant-switcher").addEventListener("click", () => notify("Restaurant switching will be available when multi-restaurant accounts are connected."));
