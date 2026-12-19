/* Sarmalix release configuration.
 * WORKER_URL: your Cloudflare Worker address (see README, "Set up the AI backend"). If left empty, the AI Coach
 * will not work until the user enters their own address in Settings. Do not set APP_TOKEN on the Worker: a secret
 * cannot stay secret in a public app; protection comes from the daily quota and the rate limit. */
window.SarmalixConfig = { WORKER_URL: "" };
