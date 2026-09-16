/**
 * The public demo deployment seeds a shared account (see the backend's
 * `seed_demo` command) and advertises its credentials on the login page so
 * anyone can look around. A self-hosted instance leaves VITE_DEMO_MODE unset
 * and shows none of this.
 */

// Compared against the literal string: Vite injects env vars as strings, so
// VITE_DEMO_MODE=false would otherwise be truthy.
export const DEMO_MODE = import.meta.env.VITE_DEMO_MODE === "true";

export const DEMO_USERNAME = "demo";
export const DEMO_PASSWORD = "logator-demo-2026";
