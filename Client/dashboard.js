
const username = sessionStorage.getItem("username");

const usernameDisplay = document.getElementById("username-display");

if (username) {
    usernameDisplay.textContent = username;
} else {
    usernameDisplay.textContent = "Guest";
}
