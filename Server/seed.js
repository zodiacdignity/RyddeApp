const db = require("./database");
const bcrypt = require("bcrypt");

async function seedDatabase() {

    const insertUser = db.prepare(`
        INSERT OR IGNORE INTO users (username, password_hash)
        VALUES (?, ?)
    `);

    for (const user of users) {
        const hash = await bcrypt.hash(user.password, 12);
        insertUser.run(user.username, hash);
    }

    const tasks = [
        "Clean kitchen",
        "Vacuum living room",
        "Take out trash",
        "Wash bathroom",
        "Do laundry"
    ];

    const insertTask = db.prepare(`
        INSERT OR IGNORE INTO tasks (name)
        VALUES (?)
    `);

    for (const task of tasks) {
        insertTask.run(task);
    }

    const getUser = db.prepare(
        "SELECT id FROM users WHERE username = ?"
    );

    const getTask = db.prepare(
        "SELECT id FROM tasks WHERE name = ?"
    );

    const insertCompleted = db.prepare(`
        INSERT INTO completed_tasks
        (user_id, task_id, completed_at)
        VALUES (?, ?, ?)
    `);
        for (const [username, taskName, date] of completedTasks) {
            const user = getUser.get(username);
            const task = getTask.get(taskName);

            if (!user || !task) {
                throw new Error(`Missing user or task: ${username}, ${taskName}`)
            }

            insertCompleted.run(user.id, task.id, date);
        }

    console.log("Test users and tasks created!");
}

seedDatabase().catch(console.error);
