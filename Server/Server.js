
const express = require("express");
const session = require("express-session");
const bcrypt = require("bcrypt");
const path = require("path");
const db = require("./database");

require("dotenv").config({
    path: path.join(__dirname, "../.env")
});

const app = express();
const client = path.join(__dirname, "../Client");

app.use(express.json());

if (!process.env.SESSION_SECRET) {
    throw new Error("SESSION_SECRET is missing");
}

app.use(session({
    secret: process.env.SESSION_SECRET,
    resave: false,
    saveUninitialized: false,
    cookie: {
        httpOnly: true,
        sameSite: "lax",
        secure: false
    }
}));

// Check whether a user is authenticated
function requireLogin(req, res, next) {
    if (!req.session.userId) {
        return res.status(401).json({
            error: "You must be logged in"
        });
    }

    next();
}

// Protect HTML pages before static file serving
const privatePages = [
    "dashboard.html",
    "tasks.html",
    "history.html",
    "statistics.html"
];

for (const page of privatePages) {
    app.get("/" + page, (req, res) => {
        if (!req.session.userId) {
            return res.redirect("/");
        }

        res.sendFile(path.join(client, page));
    });
}

app.use(express.static(client, {
    index: "index.html",
    setHeaders(res, filePath) {
        if (filePath.endsWith(".html")) {
            res.setHeader("Cache-Control", "no-store");
        }
    }
}));

// LOGIN
app.post("/api/login", async (req, res) => {
    try {
        const { username, password } = req.body || {};

        if (
            typeof username !== "string" ||
            typeof password !== "string" ||
            !username.trim() ||
            !password
        ) {
            return res.status(400).json({
                error: "Username and password required"
            });
        }

        const user = db.prepare(`
            SELECT id, username, password_hash
            FROM users
            WHERE username = ?
        `).get(username.trim());

        if (!user || !await bcrypt.compare(
            password,
            user.password_hash
        )) {
            return res.status(401).json({
                error: "Invalid username or password"
            });
        }

        req.session.regenerate((error) => {
            if (error) {
                return res.status(500).json({
                    error: "Session error"
                });
            }

            req.session.userId = user.id;

            req.session.save((error) => {
                if (error) {
                    return res.status(500).json({
                        error: "Could not save session"
                    });
                }

                res.json({
                    success: true,
                    username: user.username
                });
            });
        });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: "Login failed" });
    }
});

// CURRENT USER
app.get("/api/me", requireLogin, (req, res) => {
    const user = db.prepare(`
        SELECT id, username
        FROM users
        WHERE id = ?
    `).get(req.session.userId);

    if (!user) {
        return res.status(401).json({
            error: "User not found"
        });
    }

    res.json(user);
});

// LOGOUT
app.post("/api/logout", requireLogin, (req, res) => {
    req.session.destroy((error) => {
        if (error) {
            return res.status(500).json({
                error: "Logout failed"
            });
        }

        res.clearCookie("connect.sid");
        res.json({ success: true });
    });
});

// AVAILABLE TASKS
app.get("/api/tasks", requireLogin, (req, res) => {
    const tasks = db.prepare(`
        SELECT id, name
        FROM tasks
        ORDER BY name
    `).all();

    res.json(tasks);
});

// REGISTER COMPLETED TASK
app.post("/api/completed-tasks", requireLogin, (req, res) => {
    const { taskId } = req.body || {};

    if (!Number.isSafeInteger(taskId) || taskId <= 0) {
        return res.status(400).json({
            error: "Invalid task ID"
        });
    }

    const task = db.prepare(`
        SELECT id FROM tasks WHERE id = ?
    `).get(taskId);

    if (!task) {
        return res.status(404).json({
            error: "Task not found"
        });
    }

    const result = db.prepare(`
        INSERT INTO completed_tasks
        (user_id, task_id)
        VALUES (?, ?)
    `).run(req.session.userId, taskId);

    res.status(201).json({
        success: true,
        id: result.lastInsertRowid.toString()
    });
});

// TASK HISTORY
app.get("/api/completed-tasks", requireLogin, (req, res) => {
    const history = db.prepare(`
        SELECT
            completed_tasks.id,
            completed_tasks.completed_at,
            users.username,
            tasks.name AS task
        FROM completed_tasks
        JOIN users
            ON completed_tasks.user_id = users.id
        JOIN tasks
            ON completed_tasks.task_id = tasks.id
        ORDER BY completed_tasks.completed_at DESC,
                 completed_tasks.id DESC
    `).all();

    res.json(history);
});

// STATISTICS
app.get("/api/statistics", requireLogin, (req, res) => {
    const members = db.prepare(`
        SELECT
            users.id,
            users.username,
            COUNT(completed_tasks.id) AS completed
        FROM users
        LEFT JOIN completed_tasks
            ON users.id = completed_tasks.user_id
        GROUP BY users.id, users.username
        ORDER BY completed DESC
    `).all();

    res.json(members);
});

app.listen(3000, () => {
    console.log("Server running at http://localhost:3000");
});
