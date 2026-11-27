# CODE 3 (auth) — read this before building the auth pages

The user sent the Watermelon UI Auth12 component AFTER the build started.
The full exact source is at `code3-auth12.tsx` in this project root. Read it.

## What it is
Split screen. Left image panel (rounded 24px) with a pixel-mosaic art image.
Right form panel with staggered spring entrance (staggerChildren 0.1, spring
stiffness 300, damping 24). Title "Welcome back". Subtitle "You need to be
signed in to access the project dashboard." Email field. Password field with
show/hide eye (Hugeicons ViewIcon / ViewOffIcon). "Keep me signed in"
checkbox. "Forgot password?" link. Sign in button (green #87B027 in the
original). "Sign in with Google" button with the Google SVG. Footer
"Haven't joined yet? Sign up".

## Deps
`npm install react-icons clsx tailwind-merge` (clsx and tailwind-merge are
already installed; install react-icons).

## How to adapt it to SignupSleuth
- Keep the layout, the stagger/spring animations, and every element.
- Dark theme: #101010 background, dark glass form panel. Our lime #A3FF12 as
  the primary button and accent color instead of #87B027.
- Replace the white logo overlay on the art panel with our SignupSleuth logo
  (`public/logo-s-trail.svg`).
- Use the LOCAL pixel-mosaic image for the art panel:
  `public/auth-mosaic.png` (already in the project, the exact mosaic from
  the user's screenshot). Do NOT hotlink the watermelon avif URL.
- Build BOTH pages from this one component:
  - `/login` is Auth12 as-is: "Welcome back", Sign in button, footer links
    to /signup.
  - `/signup` is the same split-screen component as a signup variant: title
    "Create your free account", subtitle "Free for 5 links. No card
    required.", fields Name / Email / Password, button "Create account",
    Google button "Sign up with Google", footer "Already have an account?
    Log in" linking to /login.
- Keep the honest "auth not connected yet" notice on submit. No real Clerk
  keys exist yet: validate the form, then show a clear notice that accounts
  and logins go live when Clerk is connected. Never fake a success.
