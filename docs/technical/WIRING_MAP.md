# Wiring map: corporate-console, per feature (12 Dec 2026)

## Sign-in (organizer)
frontend signin.html / screens/signin.js > input e-mail, code > validation core/forms.js > authorization e-mail code (server) > API /api/auth/* (server) > processing session in core/session.js > rules limited tries (server) > database account > output signed-in home > notifications code e-mail > reports n/a > audit n/a.

## Create a game
frontend screens/create.js > input occasion, size, start time > validation core/forms.js and prices.js > authorization signed in > API /api/z (create, server) > processing game-pack/confirm.js > rules pack size and free up to 10 > database engagement > output My games list > notifications n/a > audit n/a.

## Control (pause, resume)
frontend screens/control.js > input pause or resume > validation n/a > authorization organizer key signs the pause (control messages signed) > API signed control route (server) > processing bridge > rules control key > database control state > output status > notifications n/a > audit log.

## Billing and credits (OFF)
frontend screens/billing.js > input buy credits > validation prices.js > authorization signed in > API checkout (server) > processing Razorpay order (payments OFF per owner) > database payment > output invoice > notifications invoice mail > audit ledger.
