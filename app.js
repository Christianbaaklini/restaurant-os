/* ==========================================
   RESTAURANTOS — APPLICATION
   Authentication + Dashboard + Menu
========================================== */

// ==========================================
// SUPABASE CONFIGURATION
// ==========================================

const SUPABASE_URL = "https://ojsmfzrgvdqrbdrgrwnm.supabase.co";
const SUPABASE_KEY = "sb_publishable_kEDovf45Qr906vOXXPzpNw_2OzUtSe6";

const { createClient } = supabase;
const db = createClient(SUPABASE_URL, SUPABASE_KEY);


// ==========================================
// DOM ELEMENTS
// ==========================================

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
let editingMenuItem = null;


// ==========================================
// NOTIFICATIONS
// ==========================================

function notify(message) {
    const toast = document.getElementById("toast");

    if (!toast) return;

    toast.textContent = message;
    toast.classList.add("show");

    clearTimeout(toastTimer);

    toastTimer = setTimeout(() => {
        toast.classList.remove("show");
    }, 2600);
}


// ==========================================
// SCREEN MANAGEMENT
// ==========================================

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


// ==========================================
// AUTH FORM SWITCHING
// ==========================================

document.getElementById("showSignup").addEventListener("click", () => {

    loginForm.hidden = true;
    signupForm.hidden = false;

    document.getElementById("authTitle").innerHTML =
        "Create your <em>account.</em>";

    document.getElementById("authSubtitle").textContent =
        "Start managing your restaurant with RestaurantOS.";

    showAuthMessage("");
});


document.getElementById("showLogin").addEventListener("click", () => {

    signupForm.hidden = true;
    loginForm.hidden = false;

    document.getElementById("authTitle").innerHTML =
        "Welcome <em>back.</em>";

    document.getElementById("authSubtitle").textContent =
        "Sign in to manage your restaurant.";

    showAuthMessage("");
});


// ==========================================
// SIGN UP
// ==========================================

signupForm.addEventListener("submit", async (event) => {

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
            email,
            password,
            options: {
                data: {
                    full_name: name
                }
            }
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


// ==========================================
// LOGIN
// ==========================================

loginForm.addEventListener("submit", async (event) => {

    event.preventDefault();

    const button = loginForm.querySelector("button[type='submit']");

    const email = document.getElementById("loginEmail").value.trim();
    const password = document.getElementById("loginPassword").value;

    button.disabled = true;
    button.textContent = "Signing in...";

    showAuthMessage("");

    try {

        const { data, error } = await db.auth.signInWithPassword({
            email,
            password
        });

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


// ==========================================
// LOAD USER WORKSPACE
// ==========================================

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

        if (!memberships || memberships.length === 0) {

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

        showAuthMessage(
            "Unable to load your restaurant workspace: " + error.message,
            true
        );
    }
}


// ==========================================
// CREATE RESTAURANT
// ==========================================

document.getElementById("restaurantName").addEventListener("input", (event) => {

    const slug = event.target.value
        .toLowerCase()
        .trim()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "");

    document.getElementById("restaurantSlug").value = slug;
});


restaurantForm.addEventListener("submit", async (event) => {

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

        if (!data) {
            throw new Error("Restaurant creation returned no ID.");
        }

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


// ==========================================
// OPEN DASHBOARD
// ==========================================

function openDashboard() {

    if (!currentRestaurant || !currentUser) return;

    showScreen("dashboard");

    const restaurantName = currentRestaurant.name;

    const userName =
        currentUser.user_metadata?.full_name ||
        currentUser.email?.split("@")[0] ||
        "Restaurant Owner";

    const initials = userName
        .split(" ")
        .filter(Boolean)
        .map(word => word[0])
        .join("")
        .substring(0, 2)
        .toUpperCase();

    document.getElementById("restaurantNameDisplay").textContent =
        restaurantName;

    document.getElementById("restaurantAvatar").textContent =
        restaurantName.charAt(0).toUpperCase();

    document.getElementById("profileName").textContent =
        userName;

    document.getElementById("profileRole").textContent =
        currentRole || "Workspace member";

    document.getElementById("profileInitials").textContent =
        initials;

    document.getElementById("topAvatar").textContent =
        initials;

    document.getElementById("pageTitle").innerHTML =
        `Welcome to <em>${escapeHTML(restaurantName)}.</em>`;

    document.getElementById("breadcrumbPage").textContent =
        "Overview";

    document.getElementById("todayLabel").textContent =
        new Intl.DateTimeFormat("en", {
            weekday: "long",
            month: "long",
            day: "numeric",
            year: "numeric",
            timeZone: currentRestaurant.timezone || "Asia/Beirut"
        }).format(new Date()).toUpperCase();

    showOverview();

    notify(`Welcome to ${restaurantName}.`);
}


// ==========================================
// HTML ESCAPING
// ==========================================

function escapeHTML(value) {

    return String(value ?? "").replace(/[&<>"']/g, character => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#039;"
    })[character]);
}


// ==========================================
// LOGOUT
// ==========================================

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

    loginForm.reset();
    signupForm.reset();

    showScreen("auth");

    notify("You have signed out.");
});


// ==========================================
// DASHBOARD PAGE CONTENT
// ==========================================

const pageCopy = {

    "Overview": [
        "Your <em>command center.</em>",
        "Here's what's happening across your restaurant today."
    ],

    "Orders": [
        "Order <em>management.</em>",
        "Review incoming orders and keep service moving."
    ],

    "Menu": [
        "Your <em>digital menu.</em>",
        "Manage dishes, categories, prices and availability."
    ],

    "AI Waiter": [
        "Meet your <em>AI Waiter.</em>",
        "Configure the assistant that helps guests discover your menu."
    ],

    "Tables": [
        "Table <em>management.</em>",
        "Manage your restaurant tables and QR experience."
    ],

    "Kitchen": [
        "Kitchen <em>display.</em>",
        "Keep every order moving from confirmed to ready."
    ],

    "Customers": [
        "Know your <em>guests.</em>",
        "Understand customer activity and returning visitors."
    ],

    "Analytics": [
        "Business <em>insights.</em>",
        "Explore revenue, order trends and menu performance."
    ],

    "Settings": [
        "Workspace <em>settings.</em>",
        "Manage your restaurant profile and preferences."
    ]
};


// Overview sections already present in your HTML
const overviewSections = [
    ".demo-notice",
    ".section-heading",
    ".stats-grid",
    ".content-grid",
    ".bottom-grid"
];


// Create dynamic module container
const moduleContainer = document.createElement("div");
moduleContainer.id = "moduleContainer";
moduleContainer.hidden = true;

const footer = document.querySelector(".footer");

if (footer) {
    pageContent.insertBefore(moduleContainer, footer);
} else {
    pageContent.appendChild(moduleContainer);
}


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


// ==========================================
// NAVIGATION
// ==========================================

document.querySelectorAll(".nav-item[data-page]").forEach(button => {

    button.addEventListener("click", async () => {

        const page = button.dataset.page;

        document.querySelectorAll(".nav-item[data-page]").forEach(item => {
            item.classList.toggle("active", item === button);
        });

        document.getElementById("breadcrumbPage").textContent = page;

        document.getElementById("pageTitle").innerHTML =
            pageCopy[page][0];

        document.getElementById("pageSubtitle").textContent =
            pageCopy[page][1];

        document.getElementById("sidebar").classList.remove("open");

        if (page === "Overview") {

            showOverview();

        } else if (page === "Menu") {

            showModule();
            await loadMenu();

        } else {

            showModule();

            moduleContainer.innerHTML = `
                <div class="menu-empty-state">
                    <div style="font-size:36px;margin-bottom:15px;">✦</div>
                    <h2>${escapeHTML(page)} is coming next.</h2>
                    <p>This module will be connected to your restaurant workspace soon.</p>
                </div>
            `;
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


// ==========================================
// MENU — CURRENCY FORMAT
// ==========================================

function formatPrice(price) {

    const currency = currentRestaurant?.currency || "USD";

    try {

        return new Intl.NumberFormat("en", {
            style: "currency",
            currency: currency,
            maximumFractionDigits: 2
        }).format(Number(price));

    } catch {

        return `${Number(price).toFixed(2)} ${currency}`;
    }
}


// ==========================================
// MENU — LOAD DATA
// ==========================================

async function loadMenu() {

    if (!currentRestaurant) return;

    moduleContainer.innerHTML = `
        <div class="menu-loading">
            <div class="menu-spinner"></div>
            <p>Loading your menu...</p>
        </div>
    `;

    try {

        const [categoriesResult, itemsResult] = await Promise.all([

            db
                .from("menu_categories")
                .select("*")
                .eq("restaurant_id", currentRestaurant.id)
                .order("sort_order", { ascending: true }),

            db
                .from("menu_items")
                .select("*")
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
            <div class="menu-error">
                <h2>Unable to load your menu.</h2>
                <p>${escapeHTML(error.message)}</p>
                <button class="button button-primary" onclick="loadMenu()">
                    Try again
                </button>
            </div>
        `;
    }
}


// ==========================================
// MENU — RENDER INTERFACE
// ==========================================

function renderMenu() {

    const availableItems = menuItems.filter(item => item.is_available !== false);

    const featuredItems = menuItems.filter(item => item.is_featured === true);

    const categoryOptions = menuCategories.map(category => `
        <option value="${escapeHTML(category.id)}">
            ${escapeHTML(category.name)}
        </option>
    `).join("");

    moduleContainer.innerHTML = `

        <div class="menu-dashboard">

            <div class="menu-overview-cards">

                <div class="menu-overview-card">
                    <span>Total dishes</span>
                    <strong>${menuItems.length}</strong>
                    <small>Across your menu</small>
                </div>

                <div class="menu-overview-card">
                    <span>Categories</span>
                    <strong>${menuCategories.length}</strong>
                    <small>Menu sections</small>
                </div>

                <div class="menu-overview-card">
                    <span>Available</span>
                    <strong>${availableItems.length}</strong>
                    <small>Ready to order</small>
                </div>

                <div class="menu-overview-card">
                    <span>Featured</span>
                    <strong>${featuredItems.length}</strong>
                    <small>Highlighted dishes</small>
                </div>

            </div>


            <div class="menu-management-grid">

                <section class="menu-panel">

                    <div class="menu-panel-heading">
                        <div>
                            <span class="menu-eyebrow">MENU ORGANIZATION</span>
                            <h2>Categories</h2>
                            <p>Organize your dishes into sections.</p>
                        </div>
                    </div>

                    <form id="categoryForm" class="menu-category-form">

                        <input
                            type="text"
                            id="categoryName"
                            placeholder="New category name"
                            maxlength="60"
                            required
                        >

                        <button type="submit" class="button button-primary">
                            + Add
                        </button>

                    </form>

                    <div class="menu-category-list">

                        ${menuCategories.length ? menuCategories.map(category => {

                            const count = menuItems.filter(
                                item => item.category_id === category.id
                            ).length;

                            return `
                                <div class="menu-category-row">

                                    <div>
                                        <strong>${escapeHTML(category.name)}</strong>
                                        <small>${count} ${count === 1 ? "dish" : "dishes"}</small>
                                    </div>

                                    <div class="menu-category-actions">

                                        <button
                                            type="button"
                                            data-edit-category="${escapeHTML(category.id)}"
                                            title="Rename category"
                                        >✎</button>

                                        <button
                                            type="button"
                                            data-delete-category="${escapeHTML(category.id)}"
                                            title="Delete category"
                                        >×</button>

                                    </div>

                                </div>
                            `;

                        }).join("") : `
                            <div class="menu-small-empty">
                                No categories yet. Create your first category above.
                            </div>
                        `}

                    </div>

                </section>


                <section class="menu-panel menu-add-panel">

                    <div class="menu-panel-heading">
                        <div>
                            <span class="menu-eyebrow">MENU BUILDER</span>
                            <h2>Add a dish</h2>
                            <p>Create a new item for your restaurant.</p>
                        </div>
                    </div>

                    <button type="button" class="button button-primary menu-add-button" id="addMenuItemBtn">
                        + Create new dish
                    </button>

                    <p class="menu-form-note">
                        Add the dish name, description, price and category.
                    </p>

                </section>

            </div>


            <section class="menu-panel menu-items-panel">

                <div class="menu-items-heading">

                    <div>
                        <span class="menu-eyebrow">YOUR RESTAURANT</span>
                        <h2>All menu items</h2>
                        <p>Manage every dish on your menu.</p>
                    </div>

                    <span class="menu-items-count">
                        ${menuItems.length} ITEMS
                    </span>

                </div>


                <div class="menu-toolbar">

                    <input
                        type="search"
                        id="menuSearch"
                        placeholder="Search dishes..."
                        value="${escapeHTML(menuSearch)}"
                    >

                    <select id="menuCategoryFilter">

                        <option value="all">All categories</option>

                        ${categoryOptions}

                    </select>

                </div>


                <div id="menuItemsList" class="menu-items-list"></div>

            </section>


            <div class="menu-modal" id="menuItemModal" hidden>

                <div class="menu-modal-backdrop" data-close-modal></div>

                <div class="menu-modal-content">

                    <div class="menu-modal-heading">

                        <div>
                            <span class="menu-eyebrow">MENU BUILDER</span>
                            <h2 id="menuModalTitle">Create a dish</h2>
                        </div>

                        <button type="button" class="menu-modal-close" data-close-modal>
                            ×
                        </button>

                    </div>


                    <form id="menuItemForm">

                        <label for="itemName">Dish name *</label>

                        <input
                            type="text"
                            id="itemName"
                            maxlength="100"
                            placeholder="e.g. Truffle Mushroom Pasta"
                            required
                        >


                        <label for="itemDescription">Description</label>

                        <textarea
                            id="itemDescription"
                            rows="3"
                            maxlength="500"
                            placeholder="Describe your dish..."
                        ></textarea>


                        <div class="menu-form-row">

                            <div>
                                <label for="itemPrice">Price *</label>

                                <input
                                    type="number"
                                    id="itemPrice"
                                    min="0"
                                    step="0.01"
                                    placeholder="0.00"
                                    required
                                >
                            </div>

                            <div>
                                <label for="itemCategory">Category</label>

                                <select id="itemCategory">

                                    <option value="">Uncategorized</option>

                                    ${categoryOptions}

                                </select>
                            </div>

                        </div>


                        <label for="itemIngredients">Ingredients</label>

                        <input
                            type="text"
                            id="itemIngredients"
                            placeholder="Tomato, basil, mozzarella"
                        >

                        <small>Separate ingredients with commas.</small>


                        <label for="itemAllergens">Allergens</label>

                        <input
                            type="text"
                            id="itemAllergens"
                            placeholder="Milk, gluten, nuts"
                        >

                        <small>Separate allergens with commas.</small>


                        <div class="menu-checkbox-row">

                            <label>
                                <input type="checkbox" id="itemAvailable" checked>
                                Available for ordering
                            </label>

                            <label>
                                <input type="checkbox" id="itemFeatured">
                                Featured dish
                            </label>

                        </div>


                        <div class="menu-modal-buttons">

                            <button type="button" class="button button-secondary" data-close-modal>
                                Cancel
                            </button>

                            <button type="submit" class="button button-primary" id="saveMenuItemBtn">
                                Save dish →
                            </button>

                        </div>

                    </form>

                </div>

            </div>

        </div>
    `;

    renderMenuItems();

    attachMenuEvents();
}


// ==========================================
// MENU — RENDER DISHES
// ==========================================

function renderMenuItems() {

    const list = document.getElementById("menuItemsList");

    if (!list) return;

    let filteredItems = [...menuItems];

    if (menuSearch) {

        filteredItems = filteredItems.filter(item =>
            item.name.toLowerCase().includes(menuSearch.toLowerCase())
        );
    }

    if (menuCategoryFilter !== "all") {

        filteredItems = filteredItems.filter(item =>
            item.category_id === menuCategoryFilter
        );
    }

    if (filteredItems.length === 0) {

        list.innerHTML = `
            <div class="menu-empty-state">
                <div style="font-size:35px;margin-bottom:12px;">▦</div>
                <h3>No dishes found</h3>
                <p>Add a new dish or change your search filters.</p>
            </div>
        `;

        return;
    }

    list.innerHTML = filteredItems.map(item => {

        const category = menuCategories.find(
            category => category.id === item.category_id
        );

        const ingredients = Array.isArray(item.ingredients)
            ? item.ingredients.join(", ")
            : "";

        const allergens = Array.isArray(item.allergens)
            ? item.allergens.join(", ")
            : "";

        return `

            <article class="menu-item-card">

                <div class="menu-item-image">

                    ${
                        item.image_url
                            ? `<img src="${escapeHTML(item.image_url)}" alt="${escapeHTML(item.name)}">`
                            : `<span>✦</span>`
                    }

                </div>


                <div class="menu-item-information">

                    <div class="menu-item-title-row">

                        <h3>${escapeHTML(item.name)}</h3>

                        ${item.is_featured ? `
                            <span class="menu-featured-tag">✦ FEATURED</span>
                        ` : ""}

                    </div>

                    <span class="menu-item-category">
                        ${escapeHTML(category?.name || "Uncategorized")}
                    </span>

                    <p>${escapeHTML(item.description || "No description added.")}</p>

                    ${ingredients ? `
                        <small><strong>Ingredients:</strong> ${escapeHTML(ingredients)}</small>
                    ` : ""}

                    ${allergens ? `
                        <small><strong>Allergens:</strong> ${escapeHTML(allergens)}</small>
                    ` : ""}

                </div>


                <div class="menu-item-side">

                    <strong class="menu-item-price">
                        ${formatPrice(item.price)}
                    </strong>

                    <span class="menu-availability ${item.is_available ? "available" : "unavailable"}">
                        ${item.is_available ? "● Available" : "● Unavailable"}
                    </span>

                    <div class="menu-item-actions">

                        <button
                            type="button"
                            data-edit-item="${escapeHTML(item.id)}"
                        >Edit</button>

                        <button
                            type="button"
                            data-toggle-item="${escapeHTML(item.id)}"
                        >${item.is_available ? "Disable" : "Enable"}</button>

                        <button
                            type="button"
                            data-delete-item="${escapeHTML(item.id)}"
                        >Delete</button>

                    </div>

                </div>

            </article>

        `;

    }).join("");
}


// ==========================================
// MENU — EVENT LISTENERS
// ==========================================

function attachMenuEvents() {

    const categoryForm = document.getElementById("categoryForm");

    const itemForm = document.getElementById("menuItemForm");

    const searchInput = document.getElementById("menuSearch");

    const categoryFilter = document.getElementById("menuCategoryFilter");


    categoryForm.addEventListener("submit", createCategory);

    itemForm.addEventListener("submit", saveMenuItem);


    document.getElementById("addMenuItemBtn").addEventListener("click", () => {
        openMenuItemModal();
    });


    searchInput.addEventListener("input", event => {

        menuSearch = event.target.value;

        renderMenuItems();
    });


    categoryFilter.value = menuCategoryFilter;

    categoryFilter.addEventListener("change", event => {

        menuCategoryFilter = event.target.value;

        renderMenuItems();
    });


    moduleContainer.querySelectorAll("[data-close-modal]").forEach(button => {

        button.addEventListener("click", closeMenuItemModal);

    });


    moduleContainer.querySelectorAll("[data-edit-category]").forEach(button => {

        button.addEventListener("click", () => {
            renameCategory(button.dataset.editCategory);
        });

    });


    moduleContainer.querySelectorAll("[data-delete-category]").forEach(button => {

        button.addEventListener("click", () => {
            deleteCategory(button.dataset.deleteCategory);
        });

    });


    moduleContainer.querySelectorAll("[data-edit-item]").forEach(button => {

        button.addEventListener("click", () => {
            editMenuItem(button.dataset.editItem);
        });

    });


    moduleContainer.querySelectorAll("[data-delete-item]").forEach(button => {

        button.addEventListener("click", () => {
            deleteMenuItem(button.dataset.deleteItem);
        });

    });


    moduleContainer.querySelectorAll("[data-toggle-item]").forEach(button => {

        button.addEventListener("click", () => {
            toggleMenuItem(button.dataset.toggleItem);
        });

    });

}


// ==========================================
// MENU — CREATE CATEGORY
// ==========================================

async function createCategory(event) {

    event.preventDefault();

    const input = document.getElementById("categoryName");

    const name = input.value.trim();

    if (!name) return;

    try {

        const { error } = await db
            .from("menu_categories")
            .insert({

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


// ==========================================
// MENU — RENAME CATEGORY
// ==========================================

async function renameCategory(categoryId) {

    const category = menuCategories.find(
        item => item.id === categoryId
    );

    if (!category) return;

    const newName = prompt("Enter the new category name:", category.name);

    if (newName === null) return;

    if (!newName.trim()) {
        notify("Category name cannot be empty.");
        return;
    }

    try {

        const { error } = await db
            .from("menu_categories")
            .update({
                name: newName.trim()
            })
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


// ==========================================
// MENU — DELETE CATEGORY
// ==========================================

async function deleteCategory(categoryId) {

    const category = menuCategories.find(
        item => item.id === categoryId
    );

    if (!category) return;

    const linkedItems = menuItems.filter(
        item => item.category_id === categoryId
    );

    if (linkedItems.length > 0) {

        notify("Move or delete this category's dishes first.");

        return;
    }

    const confirmed = confirm(
        `Delete the category "${category.name}"?`
    );

    if (!confirmed) return;

    try {

        const { error } = await db
            .from("menu_categories")
            .delete()
            .eq("id", categoryId)
            .eq("restaurant_id", currentRestaurant.id);

        if (error) throw error;

        notify("Category deleted.");

        await loadMenu();

    } catch (error) {

        console.error("Category deletion error:", error);

        notify("Unable to delete category: " + error.message);
    }
}


// ==========================================
// MENU — OPEN ITEM MODAL
// ==========================================

function openMenuItemModal(item = null) {

    editingMenuItem = item;

    const modal = document.getElementById("menuItemModal");

    const form = document.getElementById("menuItemForm");

    form.reset();

    document.getElementById("menuModalTitle").textContent =
        item ? "Edit dish" : "Create a dish";

    document.getElementById("saveMenuItemBtn").textContent =
        item ? "Save changes →" : "Save dish →";

    if (item) {

        document.getElementById("itemName").value = item.name || "";

        document.getElementById("itemDescription").value =
            item.description || "";

        document.getElementById("itemPrice").value =
            item.price ?? "";

        document.getElementById("itemCategory").value =
            item.category_id || "";

        document.getElementById("itemIngredients").value =
            Array.isArray(item.ingredients)
                ? item.ingredients.join(", ")
                : "";

        document.getElementById("itemAllergens").value =
            Array.isArray(item.allergens)
                ? item.allergens.join(", ")
                : "";

        document.getElementById("itemAvailable").checked =
            item.is_available !== false;

        document.getElementById("itemFeatured").checked =
            item.is_featured === true;

    } else {

        document.getElementById("itemAvailable").checked = true;
        document.getElementById("itemFeatured").checked = false;
    }

    modal.hidden = false;
}


// ==========================================
// MENU — CLOSE ITEM MODAL
// ==========================================

function closeMenuItemModal() {

    const modal = document.getElementById("menuItemModal");

    if (modal) modal.hidden = true;

    editingMenuItem = null;
}


// ==========================================
// MENU — EDIT ITEM
// ==========================================

function editMenuItem(itemId) {

    const item = menuItems.find(
        item => item.id === itemId
    );

    if (!item) return;

    openMenuItemModal(item);
}


// ==========================================
// MENU — CREATE OR UPDATE ITEM
// ==========================================

async function saveMenuItem(event) {

    event.preventDefault();

    const button = document.getElementById("saveMenuItemBtn");

    const name = document.getElementById("itemName").value.trim();

    const description = document.getElementById("itemDescription").value.trim();

    const price = Number(document.getElementById("itemPrice").value);

    const categoryId = document.getElementById("itemCategory").value || null;

    const ingredients = document.getElementById("itemIngredients").value
        .split(",")
        .map(value => value.trim())
        .filter(Boolean);

    const allergens = document.getElementById("itemAllergens").value
        .split(",")
        .map(value => value.trim())
        .filter(Boolean);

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

        if (editingMenuItem) {

            result = await db
                .from("menu_items")
                .update(itemData)
                .eq("id", editingMenuItem.id)
                .eq("restaurant_id", currentRestaurant.id);

        } else {

            result = await db
                .from("menu_items")
                .insert(itemData);

        }

        if (result.error) throw result.error;

        notify(
            editingMenuItem
                ? "Dish updated successfully."
                : "Dish added successfully."
        );

        closeMenuItemModal();

        await loadMenu();

    } catch (error) {

        console.error("Menu item save error:", error);

        notify("Unable to save dish: " + error.message);

    } finally {

        button.disabled = false;

        button.textContent = editingMenuItem
            ? "Save changes →"
            : "Save dish →";
    }
}


// ==========================================
// MENU — DELETE ITEM
// ==========================================

async function deleteMenuItem(itemId) {

    const item = menuItems.find(
        item => item.id === itemId
    );

    if (!item) return;

    const confirmed = confirm(
        `Are you sure you want to delete "${item.name}"?`
    );

    if (!confirmed) return;

    try {

        const { error } = await db
            .from("menu_items")
            .delete()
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


// ==========================================
// MENU — TOGGLE AVAILABILITY
// ==========================================

async function toggleMenuItem(itemId) {

    const item = menuItems.find(
        item => item.id === itemId
    );

    if (!item) return;

    try {

        const { error } = await db
            .from("menu_items")
            .update({
                is_available: !item.is_available
            })
            .eq("id", itemId)
            .eq("restaurant_id", currentRestaurant.id);

        if (error) throw error;

        notify(
            item.is_available
                ? "Dish marked unavailable."
                : "Dish is now available."
        );

        await loadMenu();

    } catch (error) {

        console.error("Availability update error:", error);

        notify("Unable to update availability: " + error.message);
    }
}


// ==========================================
// DASHBOARD BUTTONS
// ==========================================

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


document.getElementById("revenueRange").addEventListener("change", event => {

    notify(`Selected range: ${event.target.value}`);

});


document.querySelector(".restaurant-switcher").addEventListener("click", () => {

    notify("Multiple restaurant switching is coming soon.");

});


// ==========================================
// INITIAL SESSION CHECK
// ==========================================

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


// ==========================================
// START APPLICATION
// ==========================================

initializeApp();
