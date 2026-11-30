
async function api(url, options = {}) {
    const response = await fetch(url, {
        ...options,
        headers: {
            "Content-Type": "application/json",
            ...(options.headers || {})
        }
    });

    let data;

    try {
        data = await response.json();
    } catch {
        throw new Error("Invalid server response");
    }

    if (response.status === 401) {
        window.location.href = "/";
        throw new Error("You must log in");
    }

    if (!response.ok) {
        throw new Error(data.error || "Request failed");
    }

    return data;
}

function showFeedback(message, error = false) {
    const element = document.getElementById("feedback");

    if (!element) return;

    element.textContent = message;
    element.className = error
        ? "feedback error"
        : "feedback success";
}

function createTaskRow(task, onComplete) {
    const row = document.createElement("div");
    row.className = "task-row";

    const button = document.createElement("button");
    button.className = "task-check";
    button.type = "button";
    button.setAttribute(
        "aria-label",
        "Complete " + task.name
    );

    const name = document.createElement("span");
    name.className = "task-name";
    name.textContent = task.name;

    button.addEventListener("click", async () => {
        button.disabled = true;

        try {
            await api("/api/completed-tasks", {
                method: "POST",
                body: JSON.stringify({
                    taskId: task.id
                })
            });

            showFeedback(task.name + " completed!");
            await onComplete();
        } catch (error) {
            showFeedback(error.message, true);
        } finally {
            button.disabled = false;
        }
    });

    row.append(button, name);
    return row;
}

async function loadCurrentUser() {
    const user = await api("/api/me");

    document.querySelectorAll("[data-username]")
        .forEach(element => {
            element.textContent = user.username;
        });

    return user;
}

async function loadDashboard() {
    const user = await loadCurrentUser();

    const [tasks, history, statistics] = await Promise.all([
        api("/api/tasks"),
        api("/api/completed-tasks"),
        api("/api/statistics")
    ]);

    const myTotal = statistics.find(
        member => member.id === user.id
    )?.completed || 0;

    const familyTotal = statistics.reduce(
        (total, member) => total + member.completed,
        0
    );

    document.getElementById("my-count").textContent = myTotal;
    document.getElementById("family-count").textContent = familyTotal;

    const today = new Date().toDateString();

    const todayCount = history.filter(item => {
        return parseSQLiteDate(item.completed_at)
            .toDateString() === today;
    }).length;

    document.getElementById("today-count").textContent = todayCount;

    const heading = document.getElementById("today-heading");
    heading.textContent = new Intl.DateTimeFormat("en-GB", {
        weekday: "long",
        month: "long",
        day: "numeric"
    }).format(new Date());

    const list = document.getElementById("dashboard-task-list");
    list.replaceChildren();

    tasks.slice(0, 5).forEach(task => {
        list.appendChild(
            createTaskRow(task, loadDashboard)
        );
    });
}

function parseSQLiteDate(value) {
    // SQLite CURRENT_TIMESTAMP uses UTC.
    return new Date(value.replace(" ", "T") + "Z");
}

async function loadTasks() {
    await loadCurrentUser();

    const [tasks, history] = await Promise.all([
        api("/api/tasks"),
        api("/api/completed-tasks")
    ]);

    const list = document.getElementById("tasks-list");
    list.replaceChildren();

    tasks.forEach(task => {
        list.appendChild(
            createTaskRow(task, loadTasks)
        );
    });

    const completed = document.getElementById("completed-list");
    completed.replaceChildren();

    // Show the three most recent completed tasks.
    history.slice(0, 3).forEach(item => {
        const p = document.createElement("p");
        p.className = "completed-item";
        p.textContent = item.task + " — " + item.username;
        completed.appendChild(p);
    });

    document.getElementById("completed-count").textContent =
        history.length;
}

async function loadHistory() {
    await loadCurrentUser();

    const history = await api("/api/completed-tasks");
    const container = document.getElementById("history-list");

    container.replaceChildren();

    if (history.length === 0) {
        container.textContent = "No completed tasks yet.";
        return;
    }

    history.forEach(item => {
        const card = document.createElement("article");
        card.className = "history-card";

        const title = document.createElement("h3");
        title.textContent = item.task;

        const detail = document.createElement("p");
        detail.textContent =
            item.username + " · " +
            parseSQLiteDate(item.completed_at).toLocaleString("en-GB");

        card.append(title, detail);
        container.appendChild(card);
    });
}

async function loadStatistics() {
    await loadCurrentUser();

    const members = await api("/api/statistics");
    const container = document.getElementById("statistics-list");

    container.replaceChildren();

    const maximum = Math.max(
        1,
        ...members.map(member => member.completed)
    );

    members.forEach(member => {
        const card = document.createElement("div");
        card.className = "stat-row";

        const heading = document.createElement("div");
        heading.className = "stat-row-header";

        const name = document.createElement("span");
        name.textContent = member.username;

        const count = document.createElement("strong");
        count.textContent = member.completed + " tasks";

        heading.append(name, count);

        const bar = document.createElement("div");
        bar.className = "stat-bar";

        const fill = document.createElement("div");
        fill.className = "stat-bar-fill";
        fill.style.width =
            (member.completed / maximum * 100) + "%";

        bar.appendChild(fill);
        card.append(heading, bar);
        container.appendChild(card);
    });
}

async function logout() {
    try {
        await api("/api/logout", {
            method: "POST"
        });

        sessionStorage.removeItem("username");
        window.location.href = "/";
    } catch (error) {
        showFeedback(error.message, true);
    }
}

document.addEventListener("DOMContentLoaded", async () => {
    const page = document.body.dataset.page;

    document.querySelectorAll("[data-logout]")
        .forEach(button => {
            button.addEventListener("click", logout);
        });

    const loaders = {
        dashboard: loadDashboard,
        tasks: loadTasks,
        history: loadHistory,
        statistics: loadStatistics
    };

    if (loaders[page]) {
        try {
            await loaders[page]();
        } catch (error) {
            showFeedback(error.message, true);
        }
    }
});
