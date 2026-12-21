/**
 * Changes the host's TiMag password and signs every device out.
 * Run from the backend root:  node scripts/changeHostPassword.mjs
 * then restart the server, which reads the new keys from .env at start.
 *
 * Written 2026-12-20, when the public TiBook page turned out to carry the
 * host's own login. A new password alone is not enough: anyone who had signed
 * in keeps a session that renews itself for 60 days, so the keys sessions are
 * signed with change too. Everyone signs in again once.
 *
 * The password is typed at a prompt, not on the command line, where it would
 * stay in the shell's history.
 */

import mongoose from "mongoose";
import bcrypt from "bcrypt";
import crypto from "crypto";
import dotenv from "dotenv";
import fs from "fs";
import readline from "readline";
import { fileURLToPath } from "url";
import { dirname, join } from "path";

const ENV_FILE = process.env.ENV_FILE || join(dirname(fileURLToPath(import.meta.url)), "../.env");
dotenv.config({ path: ENV_FILE });
if (!process.env.MONGO_URI) { console.error("MONGO_URI not set"); process.exit(1); }

const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: !!process.stdin.isTTY });
const lines = rl[Symbol.asyncIterator]();
const ask = async (question, hidden = false) => {
  process.stdout.write(question);
  const write = rl._writeToOutput;
  if (hidden) rl._writeToOutput = () => {};
  const { value } = await lines.next();
  rl._writeToOutput = write;
  if (hidden) process.stdout.write("\n");
  return value ?? "";
};
const stop = async (message) => {
  console.error(`${message} Nothing was changed.`);
  rl.close();
  await mongoose.disconnect();
  process.exit(1);
};

await mongoose.connect(process.env.MONGO_URI);
const hosts = mongoose.connection.collection("hosts");

const email = (await ask("Your TiMag email: ")).trim().toLowerCase();
const host = await hosts.findOne({ email });
if (!host) await stop("No host account has that email.");

const password = await ask("New password (it will not show): ", true);
if (password.length < 12) await stop("Please use at least 12 characters.");
if (await bcrypt.compare(password, host.password)) await stop("That is the old password.");
if ((await ask("Type it again: ", true)) !== password) await stop("The two did not match.");

// The .env first: if it cannot be written, the password has not moved either.
const setLine = (text, name, value) => {
  const line = new RegExp(`^${name}=.*$`, "m");
  return line.test(text) ? text.replace(line, `${name}=${value}`) : `${text.replace(/\n*$/, "\n")}${name}=${value}\n`;
};
let env = fs.readFileSync(ENV_FILE, "utf8");
for (const name of ["SECRET_TOKEN", "REFRESH_SECRET_TOKEN"]) env = setLine(env, name, crypto.randomBytes(48).toString("hex"));
fs.writeFileSync(`${ENV_FILE}.new`, env, { mode: 0o600 });
fs.renameSync(`${ENV_FILE}.new`, ENV_FILE);

await hosts.updateOne({ _id: host._id }, { $set: { password: await bcrypt.hash(password, 10) } });

console.log("Password changed. Now restart the server; every device signs in again after that.");
rl.close();
await mongoose.disconnect();
