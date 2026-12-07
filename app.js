/* ==========================================
   RESTAURANTOS — APPLICATION
========================================== */

// SUPABASE CONFIGURATION

const SUPABASE_URL = "https://ojsmfzrgvdqrbdrgrwnm.supabase.co";

const SUPABASE_KEY = "sb_publishable_kEDovf45Qr906vOXXPzpNw_2OzUtSe6";

const { createClient } = supabase;

const db = createClient(
    SUPABASE_URL,
    SUPABASE_KEY
);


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

let currentUser = null;
let currentRestaurant = null;
let currentRole = null;
let toastTimer;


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

        // Find restaurants this user belongs to

        const { data: memberships, error: membershipError } = await db
            .from("restaurant_members")
            .select("restaurant_id, role")
            .eq("user_id", currentUser.id);

        if (membershipError) throw membershipError;

        // No restaurant yet: show onboarding

        if (!memberships || memberships.length === 0) {

            showScreen("onboarding");

            return;

        }

        // Load the first restaurant membership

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

    notify(`Welcome to ${restaurantName}.`);

}


// ==========================================
// HTML ESCAPING
// ==========================================

function escapeHTML(value) {

    return String(value).replace(/[&<>"']/g, character => ({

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

    loginForm.reset();

    signupForm.reset();

    showScreen("auth");

    notify("You have signed out.");

});


// ==========================================
// DASHBOARD NAVIGATION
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


document.querySelectorAll(".nav-item[data-page]").forEach(button => {

    button.addEventListener("click", () => {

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

        if (page !== "Overview") {

            notify(`${page} module will be connected next.`);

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
