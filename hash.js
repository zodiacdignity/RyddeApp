const Database = require("better-sqlite3");
const bcrypt = require("bcrypt")

async function tryBcrypt(){
    const password = "Hemmelig123";

    const hash1 = await bcrypt.hash(password, 12);
    const hash2 = await bcrypt.hash(password, 12);
    console.log("hash1", hash1)
    console.log("hash2", hash2)

    console.log(
        await bcrypt.compare(password, hash1)
    )

        console.log(
        await bcrypt.compare(password, hash2)
    )
};

tryBcrypt()

