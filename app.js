/* ==========================================
   RESTAURANTOS — APPLICATION
   Authentication + Dashboard + Menu
========================================== */

// SUPABASE
const SUPABASE_URL = "https://ojsmfzrgvdqrbdrgrwnm.supabase.co";
const SUPABASE_KEY = "sb_publishable_kEDovf45Qr906vOXXPzpNw_2OzUtSe6";
const { createClient } = supabase;
const db = createClient(SUPABASE_URL, SUPABASE_KEY);

// DOM + STATE
const authScreen = document.getElementById("authScreen");
const onboardingScreen = document.getElementById("onboardingScreen");
const appShell = document.getElementById("appShell");
const loginForm = document.getElementById("loginForm");
const signupForm = document.getElementById("signupForm");
const restaurantForm = document.getElementById("restaurantForm");
const authMessage = document.getElementById("authMessage");
const onboardingMessage = document.getElementById("onboardingMessage");
const pageContent = document.querySelector(".page-content");

let currentUser = null;
let currentRestaurant = null;
let currentRole = null;
let toastTimer;
let menuItems = [];
let menuCategories = [];
let menuSearch = "";
let menuCategoryFilter = "all";
let menuAvailabilityFilter = "all";
let editingMenuItem = null;

// HELPERS
function notify(message) {
    const toast = document.getElementById("toast");
    if (!toast) return;
    toast.textContent = message;
    toast.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove("show"), 2600);
}

function showScreen(screen) {
    authScreen.hidden = screen !== "auth";
    onboardingScreen.hidden = screen !== "onboarding";
    appShell.hidden = screen !== "dashboard";
}

function showAuthMessage(message, isError = false) {
    authMessage.textContent = message;
    authMessage.style.color = isError ? "#ff7777" : "#d6ad70";
}

function showOnboardingMessage(message, isError = false) {
    onboardingMessage.textContent = message;
    onboardingMessage.style.color = isError ? "#ff7777" : "#d6ad70";
}

function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, character => ({
        "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;"
    })[character]);
}

function formatPrice(price) {
    const currency = currentRestaurant?.currency || "USD";
    try {
        return new Intl.NumberFormat("en", {
            style: "currency", currency, maximumFractionDigits: 2
        }).format(Number(price || 0));
    } catch {
        return `${Number(price || 0).toFixed(2)} ${currency}`;
    }
}

function asTextList(value) {
    if (Array.isArray(value)) return value.join(", ");
    if (typeof value === "string") return value;
    return "";
}

// ==========================================
// LIVE DASHBOARD ANALYTICS
// ==========================================
let dashboardOrders = [];

function isRevenueOrder(order) {
    const status = String(order?.status || "").trim().toLowerCase();
    return !["cancelled", "canceled", "refunded"].includes(status);
}

function getRevenueDays() {
    const range = document.getElementById("revenueRange")?.value || "Last 7 days";
    return String(range).includes("30") ? 30 : 7;
}

function startOfLocalDay(date = new Date()) {
    return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function localDayKey(date) {
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function compactMoney(value) {
    const currency = currentRestaurant?.currency || "USD";
    const amount = Number(value || 0);
    if (Math.abs(amount) >= 1000000) return `${currency} ${(amount / 1000000).toFixed(1)}m`;
    if (Math.abs(amount) >= 1000) return `${currency} ${(amount / 1000).toFixed(1)}k`;
    return formatPrice(amount);
}

async function loadDashboardAnalytics() {
    if (!currentRestaurant?.id) return;

    try {
        const today = startOfLocalDay();
        const from = new Date(today);
        from.setDate(from.getDate() - 29);

        const { data, error } = await db.from("orders")
            .select("id, order_number, customer_name, status, total_amount, created_at")
            .eq("restaurant_id", currentRestaurant.id)
            .gte("created_at", from.toISOString())
            .order("created_at", { ascending: false })
            .limit(1000);

        if (error) throw error;
        dashboardOrders = data || [];
        renderDashboardStats();
        await renderRecentOrders();
    } catch (error) {
        console.error("Dashboard analytics error:", error);
        notify("Unable to load dashboard orders: " + error.message);
    }
}

function renderDashboardStats() {
    const cards = document.querySelectorAll(".stats-grid .stat-card");
    if (cards.length < 3) return;

    const todayKey = localDayKey(new Date());
    const todayOrders = dashboardOrders.filter(order =>
        order.created_at && localDayKey(new Date(order.created_at)) === todayKey
    );
    const revenueOrders = todayOrders.filter(isRevenueOrder);
    const revenue = revenueOrders.reduce((sum, order) => sum + Number(order.total_amount || 0), 0);
    const average = revenueOrders.length ? revenue / revenueOrders.length : 0;

    const revenueValue = cards[0].querySelector(".stat-value");
    const revenueFoot = cards[0].querySelector(".stat-foot");
    const ordersValue = cards[1].querySelector(".stat-value");
    const ordersFoot = cards[1].querySelector(".stat-foot");
    const averageValue = cards[2].querySelector(".stat-value");
    const averageFoot = cards[2].querySelector(".stat-foot");

    if (revenueValue) revenueValue.textContent = formatPrice(revenue);
    if (revenueFoot) revenueFoot.innerHTML = `<span class="trend neutral">Today</span><span>Revenue today</span>`;
    if (ordersValue) ordersValue.textContent = String(todayOrders.length);
    if (ordersFoot) ordersFoot.innerHTML = `<span class="trend neutral">Today</span><span>Orders received today</span>`;
    if (averageValue) averageValue.textContent = formatPrice(average);
    if (averageFoot) averageFoot.innerHTML = `<span class="trend neutral">Today</span><span>Average order value</span>`;
}

async function renderRecentOrders() {
    const body = document.getElementById("ordersBody");
    if (!body) return;

    const recent = dashboardOrders.slice(0, 6);
    if (!recent.length) {
        body.innerHTML = `<tr><td colspan="5" class="empty-table">No orders yet. New orders will appear here.</td></tr>`;
        return;
    }

    let itemsByOrder = {};
    const ids = recent.map(order => order.id).filter(Boolean);
    if (ids.length) {
        const { data, error } = await db.from("order_items")
            .select("order_id, item_name, quantity")
            .in("order_id", ids);
        if (error) throw error;
        (data || []).forEach(item => {
            if (!itemsByOrder[item.order_id]) itemsByOrder[item.order_id] = [];
            const quantity = Number(item.quantity || 1);
            itemsByOrder[item.order_id].push(`${quantity}× ${item.item_name || "Item"}`);
        });
    }

    body.innerHTML = recent.map(order => {
        const number = order.order_number ?? String(order.id || "").slice(0, 8);
        const itemText = (itemsByOrder[order.id] || []).join(", ") || "—";
        const status = String(order.status || "Pending");
        const statusClass = status.toLowerCase().replace(/[^a-z0-9_-]/g, "-");
        return `<tr>
            <td>#${escapeHTML(number)}</td>
            <td>${escapeHTML(order.customer_name || "Guest")}<small>${escapeHTML(itemText)}</small></td>
            <td>—</td>
            <td>${escapeHTML(formatPrice(order.total_amount))}</td>
            <td><span class="order-status ${escapeHTML(statusClass)}">${escapeHTML(status)}</span></td>
        </tr>`;
    }).join("");
}

async function loadRevenueAnalytics() {
    if (!currentRestaurant?.id) return;

    const days = getRevenueDays();
    const today = startOfLocalDay();
    const start = new Date(today);
    start.setDate(start.getDate() - (days - 1));

    try {
        const { data, error } = await db.from("orders")
            .select("id, status, total_amount, created_at")
            .eq("restaurant_id", currentRestaurant.id)
            .gte("created_at", start.toISOString())
            .order("created_at", { ascending: true })
            .limit(1000);
        if (error) throw error;
        renderRevenueChart(days, (data || []).filter(isRevenueOrder));
    } catch (error) {
        console.error("Revenue chart error:", error);
        notify("Unable to load revenue chart: " + error.message);
    }
}

function renderRevenueChart(days, orders) {
    const svg = document.querySelector(".revenue-chart");
    if (!svg) return;

    const buckets = [];
    const totals = new Map();
    const start = startOfLocalDay();
    start.setDate(start.getDate() - (days - 1));

    for (let index = 0; index < days; index++) {
        const date = new Date(start);
        date.setDate(start.getDate() + index);
        const key = localDayKey(date);
        buckets.push({ date, key });
        totals.set(key, 0);
    }

    orders.forEach(order => {
        if (!order.created_at) return;
        const key = localDayKey(new Date(order.created_at));
        if (totals.has(key)) totals.set(key, totals.get(key) + Number(order.total_amount || 0));
    });

    const values = buckets.map(bucket => totals.get(bucket.key) || 0);
    const totalRevenue = values.reduce((sum, value) => sum + value, 0);
    const maxValue = Math.max(...values, 1);
    const chartTop = 20;
    const baseline = 185;
    const chartHeight = baseline - chartTop;
    const points = values.map((value, index) => {
        const x = days === 1 ? 325 : (index / (days - 1)) * 650;
        const y = baseline - (value / maxValue) * chartHeight;
        return [x, y];
    });
   const linePath = points.map((point, index) =>
    `${index ? "L" : "M"}${point[0].toFixed(1)} ${point[1].toFixed(1)}`
).join(" ");

const line = svg.querySelector(".chart-line");
const area = svg.querySelector(".chart-area");

if (line) {
    line.setAttribute("d", linePath || `M0 ${baseline} L650 ${baseline}`);
    line.style.display = "block";
    line.style.fill = "none";
}

if (area) {
    area.style.display = "none";
}

    const summary = document.querySelector(".chart-summary");
    if (summary) {
        const strong = summary.querySelector("strong");
        const small = summary.querySelector("small");
        if (strong) strong.textContent = formatPrice(totalRevenue);
        if (small) small.textContent = `Revenue across ${orders.length} ${orders.length === 1 ? "order" : "orders"}`;
    }

    const yLabels = document.querySelector(".y-labels");
    if (yLabels) {
        yLabels.innerHTML = [3, 2, 1, 0].map(step =>
            `<span>${escapeHTML(compactMoney(maxValue * step / 3))}</span>`
        ).join("");
    }

    const xLabels = document.querySelector(".x-labels");
    if (xLabels) {
        const indexes = days === 7 ? [0, 1, 2, 3, 4, 5, 6] : [0, 5, 10, 15, 20, 25, 29];
        xLabels.innerHTML = indexes.map(index => {
            const date = buckets[index]?.date;
            const label = date ? new Intl.DateTimeFormat("en", {
                weekday: days === 7 ? "short" : undefined,
                month: days === 7 ? undefined : "short",
                day: days === 7 ? undefined : "numeric"
            }).format(date) : "";
            return `<span>${escapeHTML(label)}</span>`;
        }).join("");
    }
}


// AUTH FORM SWITCHING
document.getElementById("showSignup").addEventListener("click", () => {
    loginForm.hidden = true;
    signupForm.hidden = false;
    document.getElementById("authTitle").innerHTML = "Create your <em>account.</em>";
    document.getElementById("authSubtitle").textContent =
        "Start managing your restaurant with RestaurantOS.";
    showAuthMessage("");
});

document.getElementById("showLogin").addEventListener("click", () => {
    signupForm.hidden = true;
    loginForm.hidden = false;
    document.getElementById("authTitle").innerHTML = "Welcome <em>back.</em>";
    document.getElementById("authSubtitle").textContent =
        "Sign in to manage your restaurant.";
    showAuthMessage("");
});

// SIGN UP
signupForm.addEventListener("submit", async event => {
    event.preventDefault();
    const button = signupForm.querySelector("button[type='submit']");
    const name = document.getElementById("signupName").value.trim();
    const email = document.getElementById("signupEmail").value.trim();
    const password = document.getElementById("signupPassword").value;

    if (password.length < 8) {
        showAuthMessage("Your password must contain at least 8 characters.", true);
        return;
    }

    button.disabled = true;
    button.textContent = "Creating account...";
    showAuthMessage("");

    try {
        const { data, error } = await db.auth.signUp({
            email, password, options: { data: { full_name: name } }
        });
        if (error) throw error;

        if (data.session) {
            currentUser = data.user;
            await loadWorkspace();
        } else {
            showAuthMessage(
                "Account created! Check your email to confirm your account, then sign in."
            );
            signupForm.reset();
        }
    } catch (error) {
        showAuthMessage(error.message, true);
    } finally {
        button.disabled = false;
        button.innerHTML = 'Create account <span>→</span>';
    }
});

// LOGIN
loginForm.addEventListener("submit", async event => {
    event.preventDefault();
    const button = loginForm.querySelector("button[type='submit']");
    const email = document.getElementById("loginEmail").value.trim();
    const password = document.getElementById("loginPassword").value;

    button.disabled = true;
    button.textContent = "Signing in...";
    showAuthMessage("");

    try {
        const { data, error } = await db.auth.signInWithPassword({ email, password });
        if (error) throw error;
        currentUser = data.user;
        await loadWorkspace();
    } catch (error) {
        showAuthMessage(error.message, true);
    } finally {
        button.disabled = false;
        button.innerHTML = 'Sign in <span>→</span>';
    }
});

// LOAD WORKSPACE
async function loadWorkspace() {
    showScreen("auth");

    if (!currentUser) {
        const { data, error } = await db.auth.getUser();
        if (error || !data.user) {
            showAuthMessage("Please sign in again.", true);
            return;
        }
        currentUser = data.user;
    }

    try {
        const { data: memberships, error: membershipError } = await db
            .from("restaurant_members")
            .select("restaurant_id, role")
            .eq("user_id", currentUser.id);
        if (membershipError) throw membershipError;

        if (!memberships?.length) {
            showScreen("onboarding");
            return;
        }

        const membership = memberships[0];
        const { data: restaurant, error: restaurantError } = await db
            .from("restaurants")
            .select("*")
            .eq("id", membership.restaurant_id)
            .single();
        if (restaurantError) throw restaurantError;

        currentRestaurant = restaurant;
        currentRole = membership.role;
        openDashboard();
    } catch (error) {
        console.error("Workspace loading error:", error);
        showScreen("auth");
        showAuthMessage("Unable to load your restaurant workspace: " + error.message, true);
    }
}

// CREATE RESTAURANT
document.getElementById("restaurantName").addEventListener("input", event => {
    const slug = event.target.value.toLowerCase().trim()
        .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
    document.getElementById("restaurantSlug").value = slug;
});

restaurantForm.addEventListener("submit", async event => {
    event.preventDefault();
    const button = restaurantForm.querySelector("button[type='submit']");
    const name = document.getElementById("restaurantName").value.trim();
    const slug = document.getElementById("restaurantSlug").value.trim();
    const description = document.getElementById("restaurantDescription").value.trim();
    const currency = document.getElementById("restaurantCurrency").value;
    const timezone = document.getElementById("restaurantTimezone").value;

    button.disabled = true;
    button.textContent = "Creating workspace...";
    showOnboardingMessage("");

    try {
        const { data, error } = await db.rpc("create_restaurant", {
            p_name: name,
            p_slug: slug,
            p_description: description || null,
            p_currency: currency,
            p_timezone: timezone
        });
        if (error) throw error;
        if (!data) throw new Error("Restaurant creation returned no ID.");
        notify("Restaurant workspace created successfully.");
        await loadWorkspace();
    } catch (error) {
        console.error("Restaurant creation error:", error);
        showOnboardingMessage(error.message, true);
    } finally {
        button.disabled = false;
        button.innerHTML = 'Create restaurant workspace <span>→</span>';
    }
});

// DASHBOARD
function openDashboard() {
    if (!currentRestaurant || !currentUser) return;
    showScreen("dashboard");

    const restaurantName = currentRestaurant.name;
    const userName = currentUser.user_metadata?.full_name ||
        currentUser.email?.split("@")[0] || "Restaurant Owner";
    const initials = userName.split(" ").filter(Boolean)
        .map(word => word[0]).join("").substring(0, 2).toUpperCase();

    document.getElementById("restaurantNameDisplay").textContent = restaurantName;
    document.getElementById("restaurantAvatar").textContent =
        restaurantName.charAt(0).toUpperCase();
    document.getElementById("profileName").textContent = userName;
    document.getElementById("profileRole").textContent = currentRole || "Workspace member";
    document.getElementById("profileInitials").textContent = initials;
    document.getElementById("topAvatar").textContent = initials;
    document.getElementById("pageTitle").innerHTML =
        `Welcome to <em>${escapeHTML(restaurantName)}.</em>`;
    document.getElementById("breadcrumbPage").textContent = "Overview";
    document.getElementById("todayLabel").textContent =
        new Intl.DateTimeFormat("en", {
            weekday: "long", month: "long", day: "numeric", year: "numeric",
            timeZone: currentRestaurant.timezone || "Asia/Beirut"
        }).format(new Date()).toUpperCase();

    showOverview();
    // Load live Supabase data without delaying the dashboard from opening.
    loadDashboardAnalytics();
    loadRevenueAnalytics();
    notify(`Welcome to ${restaurantName}.`);
}

// LOGOUT
document.getElementById("logoutBtn").addEventListener("click", async () => {
    const { error } = await db.auth.signOut();
    if (error) {
        notify("Unable to sign out: " + error.message);
        return;
    }

    currentUser = null;
    currentRestaurant = null;
    currentRole = null;
    menuItems = [];
    menuCategories = [];
    menuSearch = "";
    menuCategoryFilter = "all";
    menuAvailabilityFilter = "all";
    loginForm.reset();
    signupForm.reset();
    showScreen("auth");
    notify("You have signed out.");
});

// PAGE COPY + MODULE CONTAINER
const pageCopy = {
    "Overview": ["Your <em>command center.</em>",
        "Here's what's happening across your restaurant today."],
    "Orders": ["Order <em>management.</em>",
        "Review incoming orders and keep service moving."],
    "Menu": ["Your <em>digital menu.</em>",
        "Manage dishes, categories, prices and availability."],
    "AI Waiter": ["Meet your <em>AI Waiter.</em>",
        "Configure the assistant that helps guests discover your menu."],
    "Tables": ["Table <em>management.</em>",
        "Manage your restaurant tables and QR experience."],
    "Kitchen": ["Kitchen <em>display.</em>",
        "Keep every order moving from confirmed to ready."],
    "Customers": ["Know your <em>guests.</em>",
        "Understand customer activity and returning visitors."],
    "Analytics": ["Business <em>insights.</em>",
        "Explore revenue, order trends and menu performance."],
    "Settings": ["Workspace <em>settings.</em>",
        "Manage your restaurant profile and preferences."]
};

const overviewSections = [
    ".demo-notice", ".section-heading", ".stats-grid", ".content-grid", ".bottom-grid"
];

const moduleContainer = document.createElement("div");
moduleContainer.id = "moduleContainer";
moduleContainer.hidden = true;
const footer = document.querySelector(".footer");
if (footer) pageContent.insertBefore(moduleContainer, footer);
else pageContent.appendChild(moduleContainer);

function showOverview() {
    overviewSections.forEach(selector => {
        const element = document.querySelector(selector);
        if (element) element.hidden = false;
    });
    moduleContainer.hidden = true;
    document.getElementById("dateButton").hidden = false;
    document.getElementById("newOrderBtn").hidden = false;
}

function showModule() {
    overviewSections.forEach(selector => {
        const element = document.querySelector(selector);
        if (element) element.hidden = true;
    });
    moduleContainer.hidden = false;
    document.getElementById("dateButton").hidden = true;
    document.getElementById("newOrderBtn").hidden = true;
}

// NAVIGATION
document.querySelectorAll(".nav-item[data-page]").forEach(button => {
    button.addEventListener("click", async () => {
        const page = button.dataset.page;

        document.querySelectorAll(".nav-item[data-page]").forEach(item => {
            item.classList.toggle("active", item === button);
        });

        document.getElementById("breadcrumbPage").textContent = page;
        document.getElementById("pageTitle").innerHTML = pageCopy[page][0];
        document.getElementById("pageSubtitle").textContent = pageCopy[page][1];
        document.getElementById("sidebar").classList.remove("open");

        if (page === "Overview") {
            showOverview();

        } else if (page === "Menu") {
            showModule();
            await loadMenu();

        } else if (page === "Orders") {
            showModule();
            await loadOrdersPage();

        } else {
            showModule();
            moduleContainer.innerHTML = `
                <div class="menu-empty-state">
                    <div class="menu-empty-icon">✦</div>
                    <h2>${escapeHTML(page)} is coming next.</h2>
                    <p>This module will be connected to your restaurant workspace soon.</p>
                </div>`;
        }
    });
});

document.querySelectorAll("[data-goto]").forEach(button => {
    button.addEventListener("click", () => {
        const target = document.querySelector(
            `.nav-item[data-page="${button.dataset.goto}"]`
        );
        if (target) target.click();
    });
});
await loadOrdersPage();
// MENU DATA
async function loadMenu() {
    if (!currentRestaurant) return;

    moduleContainer.innerHTML = `
        <div class="menu-loading-state">
            <div class="menu-spinner"></div>
            <p>Loading your menu...</p>
        </div>`;

    try {
        const [categoriesResult, itemsResult] = await Promise.all([
            db.from("menu_categories").select("*")
                .eq("restaurant_id", currentRestaurant.id)
                .order("sort_order", { ascending: true }),
            db.from("menu_items").select("*")
                .eq("restaurant_id", currentRestaurant.id)
                .order("created_at", { ascending: false })
        ]);

        if (categoriesResult.error) throw categoriesResult.error;
        if (itemsResult.error) throw itemsResult.error;

        menuCategories = categoriesResult.data || [];
        menuItems = itemsResult.data || [];
        renderMenu();
    } catch (error) {
        console.error("Menu loading error:", error);
        moduleContainer.innerHTML = `
            <div class="menu-error-state">
                <h2>Unable to load your menu</h2>
                <p>${escapeHTML(error.message)}</p>
                <button class="menu-button menu-button-primary" id="retryMenuBtn">Try again</button>
            </div>`;
        document.getElementById("retryMenuBtn")?.addEventListener("click", loadMenu);
    }
}

function renderMenu() {
    const availableCount = menuItems.filter(item => item.is_available !== false).length;
    const featuredCount = menuItems.filter(item => item.is_featured === true).length;
    const selectedCategory = menuCategoryFilter;

    moduleContainer.innerHTML = `
        <div class="ros-menu">
            <div class="ros-menu-top">
                <div>
                    <span class="ros-eyebrow">MENU MANAGEMENT</span>
                    <h2>Your menu</h2>
                    <p>Keep your dishes, prices and availability up to date.</p>
                </div>
                <button class="menu-button menu-button-primary" id="addMenuItemBtn">
                    <span>＋</span> Add a dish
                </button>
            </div>

            <div class="ros-menu-stats">
                <article class="ros-stat">
                    <span class="ros-stat-label">Total dishes</span>
                    <strong>${menuItems.length}</strong>
                    <small>Items on your menu</small>
                </article>
                <article class="ros-stat">
                    <span class="ros-stat-label">Categories</span>
                    <strong>${menuCategories.length}</strong>
                    <small>Menu sections</small>
                </article>
                <article class="ros-stat">
                    <span class="ros-stat-label">Available</span>
                    <strong>${availableCount}</strong>
                    <small>Ready to be ordered</small>
                </article>
                <article class="ros-stat">
                    <span class="ros-stat-label">Featured</span>
                    <strong>${featuredCount}</strong>
                    <small>Highlighted dishes</small>
                </article>
            </div>

            <section class="ros-menu-section">
                <div class="ros-section-heading">
                    <div>
                        <span class="ros-eyebrow">YOUR CATALOG</span>
                        <h3>Menu items</h3>
                        <p>Search, filter and update your restaurant's dishes.</p>
                    </div>
                    <span class="ros-count-pill">${menuItems.length} ${menuItems.length === 1 ? "DISH" : "DISHES"}</span>
                </div>

                <div class="ros-menu-controls">
                    <label class="ros-search">
                        <span>⌕</span>
                        <input type="search" id="menuSearch"
                            placeholder="Search by dish name..." value="${escapeHTML(menuSearch)}">
                    </label>
                    <select id="menuCategoryFilter" aria-label="Filter by category">
                        <option value="all">All categories</option>
                        ${menuCategories.map(category => `
                            <option value="${escapeHTML(category.id)}"
                                ${selectedCategory === category.id ? "selected" : ""}>
                                ${escapeHTML(category.name)}
                            </option>`).join("")}
                    </select>
                    <select id="menuAvailabilityFilter" aria-label="Filter by availability">
                        <option value="all">All availability</option>
                        <option value="available" ${menuAvailabilityFilter === "available" ? "selected" : ""}>Available</option>
                        <option value="unavailable" ${menuAvailabilityFilter === "unavailable" ? "selected" : ""}>Unavailable</option>
                    </select>
                </div>

                <div id="menuItemsList" class="ros-dish-list"></div>
            </section>

            <section class="ros-menu-section ros-categories-section">
                <div class="ros-section-heading">
                    <div>
                        <span class="ros-eyebrow">ORGANIZATION</span>
                        <h3>Categories</h3>
                        <p>Group dishes into clear sections guests can browse.</p>
                    </div>
                </div>
                <form id="categoryForm" class="ros-category-create">
                    <input type="text" id="categoryName" maxlength="60"
                        placeholder="e.g. Main courses" required>
                    <button type="submit" class="menu-button menu-button-dark">＋ Add category</button>
                </form>
                <div class="ros-category-grid">
                    ${menuCategories.length ? menuCategories.map(category => {
                        const count = menuItems.filter(item => item.category_id === category.id).length;
                        return `
                            <article class="ros-category-card">
                                <div class="ros-category-mark">▦</div>
                                <div class="ros-category-copy">
                                    <strong>${escapeHTML(category.name)}</strong>
                                    <span>${count} ${count === 1 ? "dish" : "dishes"}</span>
                                </div>
                                <div class="ros-category-actions">
                                    <button type="button" data-edit-category="${escapeHTML(category.id)}" aria-label="Rename ${escapeHTML(category.name)}">Rename</button>
                                    <button type="button" data-delete-category="${escapeHTML(category.id)}" aria-label="Delete ${escapeHTML(category.name)}">Delete</button>
                                </div>
                            </article>`;
                    }).join("") : `
                        <div class="ros-category-empty">
                            <strong>No categories yet</strong>
                            <span>Create categories such as Starters, Main courses and Desserts.</span>
                        </div>`}
                </div>
            </section>

            <div class="ros-menu-modal" id="menuItemModal" hidden>
                <button class="ros-modal-backdrop" type="button" data-close-modal aria-label="Close form"></button>
                <section class="ros-modal-card" role="dialog" aria-modal="true" aria-labelledby="menuModalTitle">
                    <div class="ros-modal-header">
                        <div>
                            <span class="ros-eyebrow">MENU BUILDER</span>
                            <h2 id="menuModalTitle">Add a dish</h2>
                            <p>Enter the details guests need to know.</p>
                        </div>
                        <button type="button" class="ros-modal-close" data-close-modal aria-label="Close">×</button>
                    </div>
                    <form id="menuItemForm" class="ros-dish-form">
                        <div class="ros-field">
                            <label for="itemName">Dish name <i>*</i></label>
                            <input id="itemName" type="text" maxlength="100"
                                placeholder="e.g. Truffle mushroom pasta" required>
                        </div>
                        <div class="ros-field">
                            <label for="itemDescription">Description</label>
                            <textarea id="itemDescription" rows="3" maxlength="500"
                                placeholder="A short description of the dish..."></textarea>
                        </div>
                        <div class="ros-form-two">
                            <div class="ros-field">
                                <label for="itemPrice">Price <i>*</i></label>
                                <input id="itemPrice" type="number" min="0" step="0.01"
                                    placeholder="0.00" required>
                            </div>
                            <div class="ros-field">
                                <label for="itemCategory">Category</label>
                                <select id="itemCategory">
                                    <option value="">Uncategorized</option>
                                    ${menuCategories.map(category => `
                                        <option value="${escapeHTML(category.id)}">${escapeHTML(category.name)}</option>
                                    `).join("")}
                                </select>
                            </div>
                        </div>
                        <div class="ros-field">
                            <label for="itemIngredients">Ingredients <span>Optional</span></label>
                            <input id="itemIngredients" type="text"
                                placeholder="Tomato, basil, mozzarella">
                            <small>Separate ingredients with commas.</small>
                        </div>
                        <div class="ros-field">
                            <label for="itemAllergens">Allergens <span>Optional</span></label>
                            <input id="itemAllergens" type="text"
                                placeholder="Milk, gluten, nuts">
                            <small>Separate allergens with commas.</small>
                        </div>
                        <div class="ros-form-options">
                            <label class="ros-switch-row">
                                <input type="checkbox" id="itemAvailable" checked>
                                <span class="ros-switch"></span>
                                <span><strong>Available for ordering</strong><small>Guests can order this dish.</small></span>
                            </label>
                            <label class="ros-switch-row">
                                <input type="checkbox" id="itemFeatured">
                                <span class="ros-switch"></span>
                                <span><strong>Featured dish</strong><small>Highlight this item on your menu.</small></span>
                            </label>
                        </div>
                        <div class="ros-modal-actions">
                            <button type="button" class="menu-button menu-button-light" data-close-modal>Cancel</button>
                            <button type="submit" class="menu-button menu-button-primary" id="saveMenuItemBtn">Save dish</button>
                        </div>
                    </form>
                </section>
            </div>
        </div>`;

    renderMenuItems();
    attachMenuEvents();
}

function renderMenuItems() {
    const list = document.getElementById("menuItemsList");
    if (!list) return;

    let filtered = [...menuItems];
    const query = menuSearch.trim().toLowerCase();

    if (query) {
        filtered = filtered.filter(item =>
            String(item.name || "").toLowerCase().includes(query) ||
            String(item.description || "").toLowerCase().includes(query)
        );
    }
    if (menuCategoryFilter !== "all") {
        filtered = filtered.filter(item => item.category_id === menuCategoryFilter);
    }
    if (menuAvailabilityFilter === "available") {
        filtered = filtered.filter(item => item.is_available !== false);
    } else if (menuAvailabilityFilter === "unavailable") {
        filtered = filtered.filter(item => item.is_available === false);
    }

    if (!filtered.length) {
        list.innerHTML = `
            <div class="ros-no-dishes">
                <div>⌕</div>
                <h4>${menuItems.length ? "No matching dishes" : "Your menu is ready for its first dish"}</h4>
                <p>${menuItems.length ? "Try changing your search or filters." : "Add your first dish to start building your restaurant menu."}</p>
                ${menuItems.length ? "" : '<button class="menu-button menu-button-primary" id="emptyAddDish">＋ Add your first dish</button>'}
            </div>`;
        document.getElementById("emptyAddDish")?.addEventListener("click", () => openMenuItemModal());
        return;
    }

    list.innerHTML = filtered.map(item => {
        const category = menuCategories.find(cat => cat.id === item.category_id);
        const available = item.is_available !== false;
        const ingredients = asTextList(item.ingredients);
        const allergens = asTextList(item.allergens);
        return `
            <article class="ros-dish-card">
                <div class="ros-dish-visual">
                    ${item.image_url
                        ? `<img src="${escapeHTML(item.image_url)}" alt="${escapeHTML(item.name)}" loading="lazy">`
                        : `<span>✦</span>`}
                </div>
                <div class="ros-dish-main">
                    <div class="ros-dish-title-line">
                        <h4>${escapeHTML(item.name)}</h4>
                        ${item.is_featured ? '<span class="ros-featured-label">✦ Featured</span>' : ""}
                    </div>
                    <span class="ros-dish-category">${escapeHTML(category?.name || "Uncategorized")}</span>
                    <p>${escapeHTML(item.description || "No description added yet.")}</p>
                    ${(ingredients || allergens) ? `
                        <div class="ros-dish-meta">
                            ${ingredients ? `<span><b>Ingredients</b> ${escapeHTML(ingredients)}</span>` : ""}
                            ${allergens ? `<span><b>Allergens</b> ${escapeHTML(allergens)}</span>` : ""}
                        </div>` : ""}
                </div>
                <div class="ros-dish-end">
                    <strong class="ros-dish-price">${formatPrice(item.price)}</strong>
                    <span class="ros-status ${available ? "is-available" : "is-unavailable"}">
                        <i></i>${available ? "Available" : "Unavailable"}
                    </span>
                    <div class="ros-dish-actions">
                        <button type="button" data-edit-item="${escapeHTML(item.id)}">Edit</button>
                        <button type="button" data-toggle-item="${escapeHTML(item.id)}">${available ? "Disable" : "Enable"}</button>
                        <button type="button" class="ros-delete-action" data-delete-item="${escapeHTML(item.id)}">Delete</button>
                    </div>
                </div>
            </article>`;
    }).join("");
}

// MENU EVENTS
function attachMenuEvents() {
    document.getElementById("categoryForm")?.addEventListener("submit", createCategory);
    document.getElementById("menuItemForm")?.addEventListener("submit", saveMenuItem);
    document.getElementById("addMenuItemBtn")?.addEventListener("click", () => openMenuItemModal());

    document.getElementById("menuSearch")?.addEventListener("input", event => {
        menuSearch = event.target.value;
        renderMenuItems();
    });
    document.getElementById("menuCategoryFilter")?.addEventListener("change", event => {
        menuCategoryFilter = event.target.value;
        renderMenuItems();
    });
    document.getElementById("menuAvailabilityFilter")?.addEventListener("change", event => {
        menuAvailabilityFilter = event.target.value;
        renderMenuItems();
    });

    moduleContainer.querySelectorAll("[data-close-modal]").forEach(button =>
        button.addEventListener("click", closeMenuItemModal));
    moduleContainer.querySelectorAll("[data-edit-category]").forEach(button =>
        button.addEventListener("click", () => renameCategory(button.dataset.editCategory)));
    moduleContainer.querySelectorAll("[data-delete-category]").forEach(button =>
        button.addEventListener("click", () => deleteCategory(button.dataset.deleteCategory)));
    moduleContainer.querySelectorAll("[data-edit-item]").forEach(button =>
        button.addEventListener("click", () => editMenuItem(button.dataset.editItem)));
    moduleContainer.querySelectorAll("[data-delete-item]").forEach(button =>
        button.addEventListener("click", () => deleteMenuItem(button.dataset.deleteItem)));
    moduleContainer.querySelectorAll("[data-toggle-item]").forEach(button =>
        button.addEventListener("click", () => toggleMenuItem(button.dataset.toggleItem)));

    // Close modal with Escape.
    document.addEventListener("keydown", handleMenuEscape);
}

function handleMenuEscape(event) {
    if (event.key === "Escape") closeMenuItemModal();
}

// CATEGORY CRUD
async function createCategory(event) {
    event.preventDefault();
    const input = document.getElementById("categoryName");
    const name = input.value.trim();
    if (!name) return;

    try {
        const { error } = await db.from("menu_categories").insert({
            restaurant_id: currentRestaurant.id,
            name,
            sort_order: menuCategories.length
        });
        if (error) throw error;
        notify("Category created successfully.");
        await loadMenu();
    } catch (error) {
        console.error("Category creation error:", error);
        notify("Unable to create category: " + error.message);
    }
}

async function renameCategory(categoryId) {
    const category = menuCategories.find(item => item.id === categoryId);
    if (!category) return;
    const newName = prompt("Enter the new category name:", category.name);
    if (newName === null) return;
    if (!newName.trim()) {
        notify("Category name cannot be empty.");
        return;
    }

    try {
        const { error } = await db.from("menu_categories")
            .update({ name: newName.trim() })
            .eq("id", categoryId)
            .eq("restaurant_id", currentRestaurant.id);
        if (error) throw error;
        notify("Category updated.");
        await loadMenu();
    } catch (error) {
        console.error("Category update error:", error);
        notify("Unable to update category: " + error.message);
    }
}

async function deleteCategory(categoryId) {
    const category = menuCategories.find(item => item.id === categoryId);
    if (!category) return;
    const linkedItems = menuItems.filter(item => item.category_id === categoryId);
    if (linkedItems.length) {
        notify("Move or delete this category's dishes first.");
        return;
    }
    if (!confirm(`Delete the category "${category.name}"?`)) return;

    try {
        const { error } = await db.from("menu_categories").delete()
            .eq("id", categoryId)
            .eq("restaurant_id", currentRestaurant.id);
        if (error) throw error;
        if (menuCategoryFilter === categoryId) menuCategoryFilter = "all";
        notify("Category deleted.");
        await loadMenu();
    } catch (error) {
        console.error("Category deletion error:", error);
        notify("Unable to delete category: " + error.message);
    }
}

// DISH MODAL + CRUD
function openMenuItemModal(item = null) {
    editingMenuItem = item;
    const modal = document.getElementById("menuItemModal");
    const form = document.getElementById("menuItemForm");
    form.reset();

    document.getElementById("menuModalTitle").textContent = item ? "Edit dish" : "Add a dish";
    document.getElementById("saveMenuItemBtn").textContent = item ? "Save changes" : "Save dish";

    if (item) {
        document.getElementById("itemName").value = item.name || "";
        document.getElementById("itemDescription").value = item.description || "";
        document.getElementById("itemPrice").value = item.price ?? "";
        document.getElementById("itemCategory").value = item.category_id || "";
        document.getElementById("itemIngredients").value = asTextList(item.ingredients);
        document.getElementById("itemAllergens").value = asTextList(item.allergens);
        document.getElementById("itemAvailable").checked = item.is_available !== false;
        document.getElementById("itemFeatured").checked = item.is_featured === true;
    } else {
        document.getElementById("itemAvailable").checked = true;
        document.getElementById("itemFeatured").checked = false;
    }

    modal.hidden = false;
    document.getElementById("itemName").focus();
}

function closeMenuItemModal() {
    const modal = document.getElementById("menuItemModal");
    if (modal) modal.hidden = true;
    editingMenuItem = null;
}

function editMenuItem(itemId) {
    const item = menuItems.find(item => item.id === itemId);
    if (item) openMenuItemModal(item);
}

async function saveMenuItem(event) {
    event.preventDefault();
    const button = document.getElementById("saveMenuItemBtn");
    const itemBeingEdited = editingMenuItem;
    const name = document.getElementById("itemName").value.trim();
    const description = document.getElementById("itemDescription").value.trim();
    const price = Number(document.getElementById("itemPrice").value);
    const categoryId = document.getElementById("itemCategory").value || null;
    const ingredients = document.getElementById("itemIngredients").value
        .split(",").map(value => value.trim()).filter(Boolean);
    const allergens = document.getElementById("itemAllergens").value
        .split(",").map(value => value.trim()).filter(Boolean);
    const isAvailable = document.getElementById("itemAvailable").checked;
    const isFeatured = document.getElementById("itemFeatured").checked;

    if (!name) {
        notify("Please enter a dish name.");
        return;
    }
    if (!Number.isFinite(price) || price < 0) {
        notify("Please enter a valid price.");
        return;
    }

    const itemData = {
        restaurant_id: currentRestaurant.id,
        category_id: categoryId,
        name,
        description: description || null,
        price,
        ingredients,
        allergens,
        is_available: isAvailable,
        is_featured: isFeatured
    };

    button.disabled = true;
    button.textContent = "Saving...";

    try {
        let result;
        if (itemBeingEdited) {
            result = await db.from("menu_items").update(itemData)
                .eq("id", itemBeingEdited.id)
                .eq("restaurant_id", currentRestaurant.id);
        } else {
            result = await db.from("menu_items").insert(itemData);
        }
        if (result.error) throw result.error;

        closeMenuItemModal();
        notify(itemBeingEdited ? "Dish updated successfully." : "Dish added successfully.");
        await loadMenu();
    } catch (error) {
        console.error("Menu item save error:", error);
        notify("Unable to save dish: " + error.message);
    } finally {
        button.disabled = false;
        button.textContent = itemBeingEdited ? "Save changes" : "Save dish";
    }
}

async function deleteMenuItem(itemId) {
    const item = menuItems.find(item => item.id === itemId);
    if (!item || !confirm(`Are you sure you want to delete "${item.name}"?`)) return;

    try {
        const { error } = await db.from("menu_items").delete()
            .eq("id", itemId)
            .eq("restaurant_id", currentRestaurant.id);
        if (error) throw error;
        notify("Dish deleted.");
        await loadMenu();
    } catch (error) {
        console.error("Menu item deletion error:", error);
        notify("Unable to delete dish: " + error.message);
    }
}

async function toggleMenuItem(itemId) {
    const item = menuItems.find(item => item.id === itemId);
    if (!item) return;
    const wasAvailable = item.is_available !== false;

    try {
        const { error } = await db.from("menu_items")
            .update({ is_available: !wasAvailable })
            .eq("id", itemId)
            .eq("restaurant_id", currentRestaurant.id);
        if (error) throw error;
        notify(wasAvailable ? "Dish marked unavailable." : "Dish is now available.");
        await loadMenu();
    } catch (error) {
        console.error("Availability update error:", error);
        notify("Unable to update availability: " + error.message);
    }
}

// DASHBOARD BUTTONS
document.getElementById("mobileMenu").addEventListener("click", () => {
    document.getElementById("sidebar").classList.toggle("open");
});
document.getElementById("newOrderBtn").addEventListener("click", () => {
    notify("Order management will be connected next.");
});
document.getElementById("dateButton").addEventListener("click", () => {
    notify("You're viewing today's dashboard.");
});
document.getElementById("exploreBtn").addEventListener("click", () => {
    document.querySelector('.nav-item[data-page="AI Waiter"]').click();
});
document.getElementById("revenueRange").addEventListener("change", () => {
    loadRevenueAnalytics();
});
document.querySelector(".restaurant-switcher").addEventListener("click", () => {
    notify("Multiple restaurant switching is coming soon.");
});

// INITIAL SESSION
async function initializeApp() {
    showScreen("auth");
    const { data, error } = await db.auth.getSession();
    if (error) {
        showAuthMessage("Unable to check your session. Please sign in.", true);
        return;
    }
    if (data.session) {
        currentUser = data.session.user;
        await loadWorkspace();
    } else {
        showScreen("auth");
    }
}

initializeApp();
